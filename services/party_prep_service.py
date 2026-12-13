"""Party prep: turn a list of song names into karaoke-ready library items ahead of time."""

from __future__ import annotations

import asyncio
import logging
from dataclasses import asdict, dataclass
from pathlib import Path

from config import settings
from database import SessionLocal
from models import MediaItem, ProcessingTaskStatus
from services.lyrics_service import LyricsService
from services.processing_task_service import processing_task_service, task_execution_coordinator
from services.queue_service import QueueService
from services.youtube_service import YouTubeService

logger = logging.getLogger(__name__)

MAX_PREP_SONGS = 50
MAX_QUERY_LENGTH = 200
TASK_POLL_SECONDS = 3.0
TERMINAL_TASK_STATUSES = {
    ProcessingTaskStatus.DONE.value,
    ProcessingTaskStatus.FAILED.value,
    ProcessingTaskStatus.CANCELED.value,
}


@dataclass
class PrepItem:
    query: str
    status: str = "pending"  # pending | searching | processing | ready | skipped | failed | canceled
    title: str | None = None
    youtube_id: str | None = None
    media_item_id: int | None = None
    task_id: int | None = None
    lyrics: str | None = None  # "found" | "auto"
    detail: str | None = None


def parse_song_lines(raw: str) -> list[str]:
    """Split pasted text into unique, non-empty song queries (order kept)."""
    seen: set[str] = set()
    queries: list[str] = []
    for line in (raw or "").splitlines():
        query = " ".join(line.split())[:MAX_QUERY_LENGTH]
        key = query.lower()
        if not query or key in seen:
            continue
        seen.add(key)
        queries.append(query)
    return queries[:MAX_PREP_SONGS]


def parse_duration_seconds(value: str | None) -> int | None:
    """Convert yt-dlp style "m:ss" / "h:mm:ss" durations to seconds."""
    if not value:
        return None
    try:
        parts = [int(part) for part in str(value).split(":")]
    except ValueError:
        return None
    seconds = 0
    for part in parts:
        seconds = seconds * 60 + part
    return seconds or None


class PartyPrepService:
    """Keeps up to `processing_max_workers` songs in flight; guests' queued songs still run first."""

    def __init__(
        self,
        *,
        youtube_service: YouTubeService | None = None,
        lyrics_service: LyricsService | None = None,
        queue_service: QueueService | None = None,
    ):
        self.youtube_service = youtube_service or YouTubeService()
        self.lyrics_service = lyrics_service or LyricsService()
        self.queue_service = queue_service or QueueService()
        self.items: list[PrepItem] = []
        self._runner: asyncio.Task | None = None

    @property
    def is_running(self) -> bool:
        return self._runner is not None and not self._runner.done()

    def snapshot(self) -> dict:
        return {"running": self.is_running, "items": [asdict(item) for item in self.items]}

    def start(self, raw_songs: str) -> dict:
        if self.is_running:
            raise RuntimeError("Party prep is already running")
        queries = parse_song_lines(raw_songs)
        if not queries:
            raise ValueError("Add at least one song name")
        self.items = [PrepItem(query=query) for query in queries]
        self._runner = asyncio.create_task(self._run())
        return self.snapshot()

    def cancel(self) -> dict:
        for item in self.items:
            if item.status == "processing" and item.task_id is not None:
                task_execution_coordinator.cancel(item.task_id)
        if self._runner is not None and not self._runner.done():
            self._runner.cancel()
        for item in self.items:
            if item.status in {"pending", "searching", "processing"}:
                item.status = "canceled"
        return self.snapshot()

    async def _run(self) -> None:
        slots = asyncio.Semaphore(max(1, int(settings.processing_max_workers)))
        running: list[asyncio.Task] = []
        try:
            for item in self.items:
                if item.status != "pending":
                    continue
                await slots.acquire()
                running.append(asyncio.create_task(self._prepare_in_slot(item, slots)))
            await asyncio.gather(*running)
        except asyncio.CancelledError:
            for task in running:
                task.cancel()
            raise

    async def _prepare_in_slot(self, item: PrepItem, slots: asyncio.Semaphore) -> None:
        try:
            await self._prepare(item)
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # one bad song must not stop the batch
            logger.exception("Party prep failed query=%r", item.query)
            item.status = "failed"
            item.detail = str(exc)[:200]
        finally:
            slots.release()

    async def _prepare(self, item: PrepItem) -> None:
        item.status = "searching"
        results = await asyncio.to_thread(
            self.youtube_service.search,
            item.query,
            max_results=1,
            source="youtube",
            concurrent=False,
        )
        top = next((result for result in results if result.video_id), None)
        if top is None:
            item.status = "failed"
            item.detail = "No YouTube result"
            return
        item.title = top.title
        item.youtube_id = top.video_id

        db = SessionLocal()
        try:
            existing = db.query(MediaItem).filter(MediaItem.youtube_id == top.video_id).first()
            if existing is not None and self._is_ready(existing):
                item.media_item_id = existing.id
                item.status = "skipped"
                item.detail = "Already in library"
                return

            payload, inferred = await self.lyrics_service.resolve_lyrics_detailed(
                title=top.title,
                youtube_title=top.title,
                infer=True,
                channel=top.channel,
                duration=parse_duration_seconds(top.duration),
            )
            title = (inferred.title or top.title).strip() or top.title
            media_item = self.queue_service.upsert_youtube_media_item(
                db, top.video_id, title=title, artist=inferred.artist
            )
            if payload is not None and payload.lyrics.strip():
                self.queue_service.store_lyrics_sidecar(
                    media_item,
                    payload.lyrics,
                    lyrics_format="lrc" if payload.is_synced else "txt",
                    storage=None,
                )
                item.lyrics = "found"
            else:
                item.lyrics = "auto"
            db.commit()
            item.media_item_id = media_item.id
            item.title = media_item.title

            task = processing_task_service.get_or_create_media_prepare_youtube_task(db, media_item.id)
            item.task_id = task.id
            item.status = "processing"
            task_execution_coordinator.start(task.id)
            status = await self._wait_for_task(db, task.id)
            if status == ProcessingTaskStatus.DONE.value:
                item.status = "ready"
            elif status == ProcessingTaskStatus.CANCELED.value:
                item.status = "canceled"
            else:
                task = processing_task_service.get_task(db, task.id)
                item.status = "failed"
                item.detail = (task.last_error_summary if task else None) or "Processing failed"
        finally:
            db.close()

    @staticmethod
    async def _wait_for_task(db, task_id: int) -> str:
        while True:
            await asyncio.sleep(TASK_POLL_SECONDS)
            db.expire_all()
            task = processing_task_service.get_task(db, task_id)
            if task is None:
                return ProcessingTaskStatus.FAILED.value
            if task.status in TERMINAL_TASK_STATUSES:
                return task.status

    @staticmethod
    def _is_ready(media_item: MediaItem) -> bool:
        for url in (media_item.media_path, media_item.vocals_path):
            path = QueueService._media_url_to_file(url)
            if path is None or not Path(path).exists():
                return False
        return True


party_prep_service = PartyPrepService()
