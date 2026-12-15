"""Library browsing metadata: duration, language, Christmas tag and YouTube views."""
from __future__ import annotations

import json
import logging
import re
import time
from pathlib import Path

import httpx
from sqlalchemy import or_
from sqlalchemy.orm import Session

from adapters.ffmpeg import FFmpegAdapter
from config import settings
from models import MediaItem, utc_now
from services.queue_service import QueueService

logger = logging.getLogger(__name__)

LANGUAGE_LABELS = {
    "hindi": "Hindi",
    "english": "English",
    "punjabi": "Punjabi",
    "telugu": "Telugu",
    "tamil": "Tamil",
    "malayalam": "Malayalam",
    "kannada": "Kannada",
}
SOUTH_LANGUAGES = frozenset({"telugu", "tamil", "malayalam", "kannada"})

_SCRIPT_LANGUAGES = (
    (re.compile(r"[\u0A00-\u0A7F]"), "punjabi"),
    (re.compile(r"[\u0C00-\u0C7F]"), "telugu"),
    (re.compile(r"[\u0C80-\u0CFF]"), "kannada"),
    (re.compile(r"[\u0B80-\u0BFF]"), "tamil"),
    (re.compile(r"[\u0D00-\u0D7F]"), "malayalam"),
    (re.compile(r"[\u0900-\u097F]"), "hindi"),
)
_HINDI_WORDS = frozenset(
    "hai hain main mein tum tujhe mujhe mera meri mere tera teri tere dil nahi nahin "
    "kya kyun hum jo bhi yeh woh pyaar pyar jaan sajna saath kabhi aur kaise hoon "
    "raha rahi gaya gayi karo ishq aankhon aankhein yaara humko tumko".split()
)
_PUNJABI_WORDS = frozenset(
    "tenu mainu menu tainu sanu nu kudi kudiye vich tusi kithe jatt sohneya "
    "mundeya nahiyo kardi karda mitran tera'an".split()
)
_ENGLISH_WORDS = frozenset(
    "the you and my that love your of we all don't for with what just when this "
    "like know baby i'm you're it's can never feel want she he they been".split()
)
_CHRISTMAS_RE = re.compile(
    r"christmas|xmas|santa|jingle|mistletoe|navidad|sleigh|rudolph|reindeer|"
    r"let it snow|silent night|holly jolly|winter wonderland|snowman",
    re.IGNORECASE,
)
_WORD_RE = re.compile(r"[a-z']+")
_VIEWS_RETRY_SECONDS = 600


def language_label(language: str | None) -> str:
    return LANGUAGE_LABELS.get(language or "", "")


def language_group(language: str | None) -> str:
    """Filter chip a language belongs to (south languages share one chip)."""
    if language in SOUTH_LANGUAGES:
        return "south"
    return language or ""


# Hindi songs have far fewer YouTube views than global English hits, so the
# Popular sort boosts them enough to mix in without simply ranking them first.
HINDI_POPULARITY_BOOST = 3


def popularity_score(view_count: int | None, language: str | None) -> int:
    """Sort key for the Songs page "Popular" order."""
    views = view_count or 0
    return views * HINDI_POPULARITY_BOOST if language == "hindi" else views


def is_christmas_song(title: str | None, artist: str | None = None) -> bool:
    return bool(_CHRISTMAS_RE.search(f"{title or ''} {artist or ''}"))


def guess_language(*, title: str | None, artist: str | None, file_stem: str | None, lyrics_text: str) -> str | None:
    """Best-effort language from native script, else common romanized words."""
    for text in (f"{title or ''} {artist or ''} {file_stem or ''}", lyrics_text):
        for pattern, language in _SCRIPT_LANGUAGES:
            if pattern.search(text or ""):
                return language

    tokens = _WORD_RE.findall((lyrics_text or "").lower())
    if len(tokens) < 20:
        return None
    total = len(tokens)
    english = sum(token in _ENGLISH_WORDS for token in tokens) / total
    hindi = sum(token in _HINDI_WORDS for token in tokens) / total
    punjabi = sum(token in _PUNJABI_WORDS for token in tokens) / total
    if english >= 0.12 and english > 2 * (hindi + punjabi):
        return "english"
    if punjabi >= 0.015 and punjabi >= 0.3 * hindi:
        return "punjabi"
    if hindi >= 0.05:
        return "hindi"
    return None


def read_lyrics_text(item: MediaItem) -> str:
    """Plain lyric text from the item's sidecar (json segments, lrc or txt)."""
    path = QueueService._media_url_to_file(item.lyrics_path)
    if path is None or not path.is_file():
        return ""
    try:
        raw = path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return ""
    if path.suffix.lower() == ".json":
        try:
            payload = json.loads(raw)
        except ValueError:
            return ""
        segments = payload.get("segments") if isinstance(payload, dict) else payload
        if not isinstance(segments, list):
            return ""
        return "\n".join(str(seg.get("text") or "") for seg in segments if isinstance(seg, dict))
    return re.sub(r"\[[^\]]*\]", " ", raw)


class MediaMetadataService:
    def __init__(self, ffmpeg: FFmpegAdapter | None = None):
        self.ffmpeg = ffmpeg or FFmpegAdapter()
        self._views_blocked_until = 0.0

    def fill_missing(self, db: Session, *, fetch_views: bool = True) -> int:
        """Fill metadata for items that lack it; returns the number of items touched."""
        rows = (
            db.query(MediaItem)
            .filter(
                MediaItem.missing.is_(False),
                or_(
                    MediaItem.duration_seconds.is_(None),
                    MediaItem.metadata_checked_at.is_(None),
                    MediaItem.view_count.is_(None) & MediaItem.youtube_id.isnot(None),
                ),
            )
            .all()
        )
        if not rows:
            return 0
        for item in rows:
            if item.duration_seconds is None:
                item.duration_seconds = self._probe_duration(item)
            if item.metadata_checked_at is None:
                if not item.language:
                    item.language = guess_language(
                        title=item.title,
                        artist=item.artist,
                        file_stem=item.file_stem,
                        lyrics_text=read_lyrics_text(item),
                    )
                if not item.is_christmas:
                    item.is_christmas = is_christmas_song(item.title, item.artist)
                item.metadata_checked_at = utc_now()
        if fetch_views:
            self._fill_view_counts([row for row in rows if row.view_count is None and row.youtube_id])
        db.commit()
        return len(rows)

    @staticmethod
    def set_tags(db: Session, item_id: int, *, language: str | None, is_christmas: bool) -> MediaItem | None:
        """Admin override for language and Christmas tag; returns None when the item is gone."""
        if language is not None and language not in LANGUAGE_LABELS:
            raise ValueError(f"Unknown language: {language}")
        item = db.query(MediaItem).filter(MediaItem.id == item_id).first()
        if item is None:
            return None
        item.language = language
        item.is_christmas = bool(is_christmas)
        item.metadata_checked_at = item.metadata_checked_at or utc_now()
        db.commit()
        return item

    def _probe_duration(self, item: MediaItem) -> int | None:
        path = QueueService._media_url_to_file(item.media_path)
        if path is None or not Path(path).is_file():
            return None
        try:
            return int(round(float(self.ffmpeg.probe_media(Path(path))["duration"])))
        except Exception:
            logger.warning("Duration probe failed media_id=%s", item.id, exc_info=True)
            return None

    def _fill_view_counts(self, items: list[MediaItem]) -> None:
        api_key = settings.youtube_api_key.strip()
        if not items or not api_key or time.monotonic() < self._views_blocked_until:
            return
        for start in range(0, len(items), 50):
            batch = {item.youtube_id: item for item in items[start:start + 50]}
            try:
                response = httpx.get(
                    "https://www.googleapis.com/youtube/v3/videos",
                    params={"part": "statistics", "id": ",".join(batch), "key": api_key},
                    timeout=5.0,
                )
                response.raise_for_status()
                found = {
                    entry.get("id"): int(entry.get("statistics", {}).get("viewCount") or 0)
                    for entry in response.json().get("items", [])
                }
            except (httpx.HTTPError, ValueError) as exc:
                logger.warning("YouTube view count fetch failed: %s", type(exc).__name__)
                self._views_blocked_until = time.monotonic() + _VIEWS_RETRY_SECONDS
                return
            for youtube_id, item in batch.items():
                # Unknown/removed videos get 0 so they are not re-fetched on every page load.
                item.view_count = found.get(youtube_id, 0)


media_metadata_service = MediaMetadataService()
