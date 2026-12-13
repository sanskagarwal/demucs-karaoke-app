"""Pick the best YouTube upload for a typed song name, using LRCLIB as the reference.

People type "Tum Hi Ho Arijit Singh" or just "Channa Mereya". YouTube's top hit is
usually right, but sometimes it is a cut "Full Video", a live/slowed version, or has a
Devanagari / "Movie - Song" title that breaks lyrics lookup. LRCLIB's free-text search
gives clean track/artist names plus the real song length, which we use to score uploads
and to name the library item.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from typing import Iterable, Optional, Sequence

BAD_VERSION_WORDS = {
    "live", "unplugged", "cover", "remix", "slowed", "reverb", "lofi", "8d", "jukebox",
    "mashup", "breakdown", "reaction", "karaoke", "instrumental", "visualiser",
    "visualizer", "reprise", "acoustic", "teaser", "trailer", "shorts", "status",
}
LYRIC_VIDEO_WORDS = {"lyrics", "lyric", "lyrical"}
DEVANAGARI_LYRIC_WORDS = ("बोल", "लिरिक्स")
OFFICIAL_CHANNEL_WORDS = (
    "t-series", "tseries", "sony music", "zee music", "yrf", "saregama", "tips official",
    "tips music", "speed records", "times music", "eros now", "vevo", "universal music",
    "atlantic records", "warner", "desi music factory", "white hill",
)
MIN_SONG_SECONDS = 90
MAX_SONG_SECONDS = 480
DURATION_CLUSTER_SECONDS = 4


@dataclass(frozen=True)
class LyricsReference:
    track: str
    artist: Optional[str]
    duration: Optional[int]
    synced: bool


def tokens(text: str | None) -> list[str]:
    """Lowercase Latin word tokens with accents folded ("Brahmāstra" -> "brahmastra")."""
    if not text:
        return []
    folded = unicodedata.normalize("NFKD", text)
    folded = "".join(ch for ch in folded if not unicodedata.combining(ch))
    return re.findall(r"[a-z0-9]+", folded.lower())


def _strip_brackets(text: str) -> str:
    return re.sub(r"[\(\[][^\)\]]*[\)\]]", " ", text or "").strip()


def _clean_track(track: str, artist: str | None) -> str:
    """Drop "(From ...)" / "[Official]" and an "Artist - " prefix from LRCLIB track names."""
    cleaned = _strip_brackets(track)
    if artist and " - " in cleaned:
        head, tail = cleaned.split(" - ", 1)
        if set(tokens(head)) <= set(tokens(artist)):
            cleaned = tail
    return " ".join(cleaned.split())


def _clean_artist(artist: str | None, track: str) -> Optional[str]:
    """Return a usable artist, or None for junk such as artist == track name."""
    if not artist:
        return None
    track_tokens = set(tokens(track))
    parts = [part.strip() for part in re.split(r"\s+-\s+", artist) if part.strip()]
    parts = [part for part in parts if not set(tokens(part)) <= track_tokens]
    if not parts:
        return None
    return parts[0]


def _row_duration(row: dict) -> Optional[int]:
    try:
        value = float(row.get("duration") or 0)
    except (TypeError, ValueError):
        return None
    return int(round(value)) or None


def find_lyrics_reference(query: str, rows: Iterable[dict]) -> Optional[LyricsReference]:
    """Choose the LRCLIB row that best matches what the person typed.

    Rows only count when every word of the (cleaned) track name was typed, the row is
    not a remix/slowed/live variant the person didn't ask for, and its words cover most
    of the query. The most common song length among those rows wins, so one odd upload
    doesn't set the reference duration.
    """
    query_tokens = set(tokens(query))
    if not query_tokens:
        return None
    candidates: list[tuple[int, LyricsReference, bool]] = []
    for rank, row in enumerate(rows):
        raw_track = str(row.get("trackName") or row.get("name") or "")
        raw_artist = str(row.get("artistName") or "") or None
        if not raw_track or row.get("instrumental"):
            continue
        variant_words = set(tokens(raw_track)) & BAD_VERSION_WORDS
        if variant_words - query_tokens:
            continue
        track = _clean_track(raw_track, raw_artist)
        track_tokens = set(tokens(track))
        if not track_tokens or not track_tokens <= query_tokens:
            continue
        artist = _clean_artist(raw_artist, track)
        artist_tokens = set(tokens(artist))
        coverage = len((track_tokens | artist_tokens) & query_tokens) / len(query_tokens)
        if coverage < 0.6:
            continue
        artist_typed = bool(artist_tokens & (query_tokens - track_tokens))
        reference = LyricsReference(
            track=track,
            artist=artist,
            duration=_row_duration(row),
            synced=bool(row.get("syncedLyrics")),
        )
        candidates.append((rank, reference, artist_typed))
    if not candidates:
        return None

    def votes(duration: Optional[int]) -> int:
        if duration is None:
            return 0
        return sum(
            1
            for _, ref, _ in candidates
            if ref.duration is not None and abs(ref.duration - duration) <= DURATION_CLUSTER_SECONDS
        )

    def preference(entry: tuple[int, LyricsReference, bool]):
        rank, ref, artist_typed = entry
        return (votes(ref.duration), artist_typed, ref.synced, ref.artist is not None, -rank)

    return max(candidates, key=preference)[1]


def _channel_is_trusted(channel: str, query_tokens: set[str]) -> bool:
    lowered = (channel or "").lower()
    if lowered.endswith("- topic") or any(word in lowered for word in OFFICIAL_CHANNEL_WORDS):
        return True
    channel_tokens = set(tokens(channel))
    return bool(channel_tokens) and channel_tokens <= query_tokens


def score_candidate(
    rank: int,
    title: str,
    channel: str,
    duration: Optional[int],
    query: str,
    reference: Optional[LyricsReference],
) -> float:
    query_tokens = set(tokens(query))
    title_tokens = set(tokens(title))
    text_tokens = title_tokens | set(tokens(channel))
    score = -float(rank)
    if query_tokens:
        score += 3.0 * len(query_tokens & text_tokens) / len(query_tokens)
    if _channel_is_trusted(channel, query_tokens):
        score += 2.0
    score -= 5.0 * len((title_tokens & BAD_VERSION_WORDS) - query_tokens)
    is_lyric_video = bool(title_tokens & LYRIC_VIDEO_WORDS) or any(
        word in (title or "") for word in DEVANAGARI_LYRIC_WORDS
    )
    if is_lyric_video and not query_tokens & LYRIC_VIDEO_WORDS:
        score -= 1.5  # burned-in lyrics clash with our own lyrics overlay
    if duration is not None and not MIN_SONG_SECONDS <= duration <= MAX_SONG_SECONDS:
        score -= 10.0
    if reference is not None and reference.duration and duration:
        gap = abs(duration - reference.duration)
        if gap <= 6:
            score += 4.0
        elif gap <= 15:
            score += 2.0
        elif gap > 40:
            score -= 3.0
    return score


def pick_best(results: Sequence, query: str, reference: Optional[LyricsReference], *, duration_of):
    """Return the highest scoring search result (ties keep YouTube's order)."""
    best = None
    best_score = float("-inf")
    for rank, result in enumerate(results):
        score = score_candidate(
            rank,
            getattr(result, "title", "") or "",
            getattr(result, "channel", "") or "",
            duration_of(getattr(result, "duration", None)),
            query,
            reference,
        )
        if score > best_score:
            best, best_score = result, score
    return best
