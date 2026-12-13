"""Download the next song's video/audio while the GPU is busy with the current one.

Prep is GPU-bound (Demucs on MPS, Whisper on MLX) and runs one song at a time, so the
network sits idle during separation. The coordinator asks for the next waiting song to
be fetched here; when that song's task starts it claims the files instead of downloading.
"""

from __future__ import annotations

import logging
import shutil
import threading
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path

from adapters.ytdlp import youtube_block
from config import settings

logger = logging.getLogger(__name__)

MAX_PREFETCHED = 2
FOREGROUND_WAIT_SECONDS = 600


class DownloadPrefetcher:
    def __init__(self, *, youtube_service=None, root: Path | None = None):
        self._youtube_service = youtube_service
        self._root_override = root
        self._jobs: dict[str, Future] = {}
        self._lock = threading.Lock()
        self._foreground_idle = threading.Condition(self._lock)
        self._foreground_downloads = 0
        self._executor: ThreadPoolExecutor | None = None

    def _root(self) -> Path:
        return self._root_override or (settings.cache_path / "prefetch")

    def _youtube(self):
        if self._youtube_service is None:
            from services.youtube_service import YouTubeService

            self._youtube_service = YouTubeService()
        return self._youtube_service

    def prefetch(self, youtube_id: str) -> bool:
        """Start fetching in the background; returns False when already fetched or full."""
        if not youtube_id or not settings.download_prefetch_enabled or youtube_block.remaining() > 0:
            return False
        with self._lock:
            if youtube_id in self._jobs:
                return False
            self._evict_finished_locked()
            if len(self._jobs) >= MAX_PREFETCHED:
                return False
            if self._executor is None:
                shutil.rmtree(self._root(), ignore_errors=True)  # leftovers from a previous run
                self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="download-prefetch")
            self._jobs[youtube_id] = self._executor.submit(self._download, youtube_id)
        logger.info("Prefetching next song download youtube_id=%s", youtube_id)
        return True

    def _evict_finished_locked(self) -> None:
        # Songs that were reordered or removed never get claimed; drop finished ones to make room.
        while len(self._jobs) >= MAX_PREFETCHED:
            stale = next((key for key, job in self._jobs.items() if job.done()), None)
            if stale is None:
                return
            self._jobs.pop(stale)
            shutil.rmtree(self._root() / stale, ignore_errors=True)

    @contextmanager
    def foreground_download(self):
        """Mark a task's own download; prefetches wait for it, since YouTube answers
        several simultaneous downloads with 403s."""
        with self._lock:
            self._foreground_downloads += 1
        try:
            yield
        finally:
            with self._lock:
                self._foreground_downloads -= 1
                self._foreground_idle.notify_all()

    def claim(self, youtube_id: str) -> Future | None:
        """Hand a (possibly still running) prefetch to the task that needs it."""
        with self._lock:
            return self._jobs.pop(youtube_id, None)

    def _download(self, youtube_id: str) -> tuple[Path, Path]:
        with self._foreground_idle:
            self._foreground_idle.wait_for(
                lambda: self._foreground_downloads == 0, timeout=FOREGROUND_WAIT_SECONDS
            )
        target = self._root() / youtube_id
        shutil.rmtree(target, ignore_errors=True)
        audio_dir = target / "audio"
        audio_dir.mkdir(parents=True, exist_ok=True)
        youtube = self._youtube()
        with ThreadPoolExecutor(max_workers=2) as pool:
            video = pool.submit(youtube.download_video, youtube_id, target)
            audio = pool.submit(youtube.download_audio, youtube_id, audio_dir)
            return video.result(), audio.result()

    def adopt(self, video_path: Path, audio_path: Path, processing_dir: Path) -> tuple[Path, Path]:
        """Move prefetched files into the task's folder, mirroring a fresh download."""
        audio_dir = processing_dir / "audio"
        audio_dir.mkdir(parents=True, exist_ok=True)
        video_target = processing_dir / video_path.name
        audio_target = audio_dir / audio_path.name
        shutil.move(str(video_path), str(video_target))
        shutil.move(str(audio_path), str(audio_target))
        shutil.rmtree(video_path.parent, ignore_errors=True)
        return video_target, audio_target


download_prefetcher = DownloadPrefetcher()
