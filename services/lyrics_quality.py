"""Reject provider results that are not real lyrics (credits/metadata only, instrumental markers)."""
from __future__ import annotations

import json
import re

_TIMESTAMP_RE = re.compile(r"\[[^\]]*\]|<[^>]*>")
_YAML_TEXT_RE = re.compile(r"^\s*-?\s*text:\s*['\"]?(.*?)['\"]?\s*$")
_WORD_RE = re.compile(r"\w+", re.UNICODE)
_CREDIT_RE = re.compile(
    r"^\s*(作词|作曲|编曲|制作|制作人|监制|混音|母带|和声|吉他|贝斯|鼓|录音|出品|发行|词|曲"
    r"|lyricist|lyrics|composer|music|written|writer|producer|produced|arranger|arranged|mixed|mastered|"
    r"recorded|label|singer|vocals?|ti|ar|al|by|offset|length)\b[^:：]{0,20}[:：]",
    re.IGNORECASE,
)
_INSTRUMENTAL_MARKERS = ("纯音乐，请欣赏", "纯音乐, 请欣赏", "此歌曲为没有填词的纯音乐", "instrumental")


def _text_lines(lyrics: str) -> list[str]:
    stripped = lyrics.strip()
    if stripped.startswith(("[{", "{")):
        try:
            data = json.loads(stripped)
        except ValueError:
            data = None
        if data is not None:
            segments = data if isinstance(data, list) else data.get("segments") or data.get("lines") or []
            return [str(seg.get("text", "")) for seg in segments if isinstance(seg, dict)]
    if "\nlines:" in stripped or stripped.startswith("version:"):
        return [m.group(1) for line in stripped.splitlines() if (m := _YAML_TEXT_RE.match(line))]
    return [_TIMESTAMP_RE.sub(" ", line) for line in stripped.splitlines()]


def lyric_content_lines(lyrics: str | None) -> list[str]:
    """Lines that carry actual sung text, without timing markup, credits or headers."""
    if not lyrics:
        return []
    lines = []
    for line in _text_lines(lyrics):
        text = line.strip()
        if not text or _CREDIT_RE.match(text) or not _WORD_RE.search(text):
            continue
        lines.append(text)
    return lines


def is_junk_lyrics(lyrics: str | None) -> bool:
    """True when nothing but credits, metadata headers or an instrumental marker remains."""
    lines = lyric_content_lines(lyrics)
    return all(any(marker in line.lower() for marker in _INSTRUMENTAL_MARKERS) for line in lines)


def _is_unreadable_letter(ch: str) -> bool:
    cp = ord(ch)
    return (
        0x0600 <= cp <= 0x06FF or 0x0750 <= cp <= 0x077F or 0xFB50 <= cp <= 0xFEFF  # Arabic / Urdu
        or 0x3040 <= cp <= 0x30FF  # Japanese kana
        or 0x3400 <= cp <= 0x9FFF or 0xF900 <= cp <= 0xFAFF  # CJK ideographs
        or 0x1100 <= cp <= 0x11FF or 0x3130 <= cp <= 0x318F or 0xAC00 <= cp <= 0xD7AF  # Hangul
    )


def is_unreadable_script(lyrics: str | None, *, max_share: float = 0.3) -> bool:
    """True when many letters are in a script the party can't read and we can't romanize (CJK, Arabic, ...)."""
    letters = [ch for line in lyric_content_lines(lyrics) for ch in line if ch.isalpha()]
    if not letters:
        return False
    unreadable = sum(1 for ch in letters if _is_unreadable_letter(ch))
    return unreadable / len(letters) > max_share
