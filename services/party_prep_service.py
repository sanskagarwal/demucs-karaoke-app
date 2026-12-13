"""Party prep: turn a list of song names into karaoke-ready library items ahead of time."""

from __future__ import annotations

import asyncio
import logging
import math
from dataclasses import asdict, dataclass
from pathlib import Path

import httpx

from adapters.ytdlp import is_youtube_block_error, youtube_block
from config import settings
from database import SessionLocal
from models import MediaItem, ProcessingTaskStatus
from services.lrclib_client import lrclib_client
from services.lyrics_service import LyricsService
from services.processing_task_service import processing_task_service, task_execution_coordinator
from services.queue_service import QueueService
from services.song_pick import LyricsReference, find_lyrics_reference, pick_best
from services.youtube_service import YouTubeService

logger = logging.getLogger(__name__)

MAX_PREP_SONGS = 500
MAX_QUERY_LENGTH = 200
TASK_POLL_SECONDS = 3.0
SEARCH_CANDIDATES = 8
LRCLIB_WAIT_SECONDS = 5.0
# Free-text search can be slow; prep runs in the background, so wait for it.
LRCLIB_SEARCH_TIMEOUT = httpx.Timeout(10.0, connect=3.0)
LRCLIB_MAX_COOLDOWN_WAIT = 35.0
YOUTUBE_BLOCK_RETRIES = 3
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
    """Keeps one song more than `processing_max_workers` in flight, so the next song is
    already searched and its download prefetched while the GPU works; guests' queued
    songs still run first."""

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
        slots = asyncio.Semaphore(max(1, int(settings.processing_max_workers)) + 1)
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
            for attempt in range(YOUTUBE_BLOCK_RETRIES + 1):
                await self._wait_for_youtube(item)
                try:
                    await self._prepare(item)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:  # one bad song must not stop the batch
                    logger.exception("Party prep failed query=%r", item.query)
                    item.status = "failed"
                    item.detail = str(exc)[:200]
                if item.status != "failed" or not is_youtube_block_error(item.detail):
                    break
                if attempt < YOUTUBE_BLOCK_RETRIES:
                    # Not this song's fault: wait out the block and try it again.
                    item.status = "pending"
        finally:
            slots.release()

    @staticmethod
    async def _wait_for_youtube(item: PrepItem) -> None:
        while (remaining := youtube_block.remaining()) > 0:
            item.status = "pending"
            item.detail = f"YouTube asked us to slow down; resuming in {math.ceil(remaining / 60)} min"
            await asyncio.sleep(min(remaining, 30.0))
        if item.status == "pending":
            item.detail = None

    async def _lyrics_reference(self, query: str) -> LyricsReference | None:
        for attempt in range(2):
            try:
                rows = await lrclib_client.search(
                    query, wait_seconds=LRCLIB_WAIT_SECONDS, timeout=LRCLIB_SEARCH_TIMEOUT
                )
            except Exception as exc:
                retry_after = getattr(exc, "retry_after", None) or self._lrclib_cooldown()
                if attempt == 0 and retry_after and retry_after <= LRCLIB_MAX_COOLDOWN_WAIT:
                    # A recent LRCLIB timeout/429 paused it; the lyrics lookup needs it too.
                    await asyncio.sleep(retry_after)
                    continue
                logger.info("LRCLIB reference lookup skipped query=%r reason=%s", query, exc)
                return None
            return find_lyrics_reference(query, rows)
        return None

    @staticmethod
    def _lrclib_cooldown() -> float:
        health = getattr(lrclib_client, "health", None)
        return health.cooldown_remaining() if health is not None else 0.0

    async def _prepare(self, item: PrepItem) -> None:
        item.status = "searching"
        reference_lookup = asyncio.ensure_future(self._lyrics_reference(item.query))
        try:
            results = await asyncio.to_thread(
                self.youtube_service.search,
                item.query,
                max_results=SEARCH_CANDIDATES,
                source="youtube",
                concurrent=False,
            )
        except BaseException:
            reference_lookup.cancel()
            raise
        reference = await reference_lookup
        candidates = [result for result in results if result.video_id]
        top = pick_best(candidates, item.query, reference, duration_of=parse_duration_seconds)
        if top is None:
            item.status = "failed"
            item.detail = "No YouTube result"
            return
        logger.info(
            "Party prep pick query=%r video=%s title=%r channel=%r reference=%s",
            item.query,
            top.video_id,
            top.title,
            top.channel,
            reference,
        )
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

            payload, title, artist = await self._resolve_lyrics(top, reference)
            media_item = self.queue_service.upsert_youtube_media_item(
                db, top.video_id, title=title, artist=artist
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

    async def _resolve_lyrics(self, top, reference: LyricsReference | None):
        """Return (lyrics payload, title, artist), preferring LRCLIB's clean names."""
        duration = parse_duration_seconds(top.duration)
        if reference is not None and reference.artist:
            payload, _ = await self.lyrics_service.resolve_lyrics_detailed(
                title=reference.track,
                artist=reference.artist,
                infer=False,
                duration=duration,
            )
            if payload is not None and payload.lyrics.strip():
                return payload, reference.track, reference.artist
        payload, inferred = await self.lyrics_service.resolve_lyrics_detailed(
            title=top.title,
            youtube_title=top.title,
            infer=True,
            channel=top.channel,
            duration=duration,
        )
        if reference is not None:
            return payload, reference.track, reference.artist or inferred.artist
        title = (inferred.title or top.title).strip() or top.title
        return payload, title, inferred.artist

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
