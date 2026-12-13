"""Romanize Devanagari (Hindi) lyrics into the informal "Hinglish" spelling people type.

Only Devanagari runs are rewritten; timestamps, tags and YAML/JSON/TTML structure are left untouched,
so the transform works on any lyrics format and preserves word-level timing.
"""
from __future__ import annotations

import re
import unicodedata

_DEVANAGARI_RUN_RE = re.compile(r"[\u0900-\u097F\u200C\u200D]+")
_LINE_START_PREFIX_RE = re.compile(r"^\s*(?:\[[^\]]*\]\s*|<\d[^>]*>\s*)*$")

_VIRAMA = "\u094D"
_NUKTA = "\u093C"
_NASALS = {"\u0901", "\u0902"}  # chandrabindu, anusvara
_VISARGA = "\u0903"
_LABIALS = ("p", "b", "m")

_CONSONANTS = {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
    "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
    "ष": "sh", "स": "s", "ह": "h", "ळ": "l",
}
_NUKTA_CONSONANTS = {
    "क": "q", "ख": "kh", "ग": "g", "ज": "z", "ड": "d", "ढ": "rh", "फ": "f", "य": "y",
}
_PRECOMPOSED_NUKTA = {
    "\u0958": "q", "\u0959": "kh", "\u095A": "g", "\u095B": "z",
    "\u095C": "d", "\u095D": "rh", "\u095E": "f", "\u095F": "y",
}
# (medial, final) spellings for vowel signs and independent vowels.
_MATRAS = {
    "\u093E": ("aa", "a"), "\u093F": ("i", "i"), "\u0940": ("ee", "i"),
    "\u0941": ("u", "u"), "\u0942": ("oo", "u"), "\u0943": ("ri", "ri"),
    "\u0945": ("e", "e"), "\u0946": ("e", "e"), "\u0947": ("e", "e"),
    "\u0948": ("ai", "ai"), "\u0949": ("o", "o"), "\u094A": ("o", "o"),
    "\u094B": ("o", "o"), "\u094C": ("au", "au"),
}
_VOWELS = {
    "अ": ("a", "a"), "आ": ("aa", "aa"), "इ": ("i", "i"), "ई": ("ee", "i"),
    "उ": ("u", "u"), "ऊ": ("oo", "u"), "ऋ": ("ri", "ri"), "ऍ": ("e", "e"),
    "ऎ": ("e", "e"), "ए": ("e", "e"), "ऐ": ("ai", "ai"), "ऑ": ("o", "o"),
    "ऒ": ("o", "o"), "ओ": ("o", "o"), "औ": ("au", "au"),
}
# Independent vowels following another vowel glide in common Hinglish spelling (बताए -> bataaye).
_AFTER_VOWEL = {"ए": "ye", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u"}
_OTHER = {"\u0964": ".", "\u0965": ".", "\u0950": "om", "\u093D": "", "\u200C": "", "\u200D": ""}
_DIGITS = {chr(0x0966 + i): str(i) for i in range(10)}

# Very common words whose everyday spelling doesn't follow the rules.
_EXCEPTIONS = {
    "में": "mein", "मैं": "main", "हैं": "hain", "हूँ": "hoon", "हूं": "hoon",
    "क्यों": "kyun", "क्यूँ": "kyun", "क्यूं": "kyun", "यूँ": "yun", "यूं": "yun",
    "वो": "wo", "वह": "woh", "नहीं": "nahi", "ज्ञान": "gyaan",
}
_EXCEPTIONS = {unicodedata.normalize("NFC", k): v for k, v in _EXCEPTIONS.items()}


class _Segment:
    __slots__ = ("consonant", "vowel", "schwa", "nasal", "suffix")

    def __init__(self, consonant: str = "", vowel: tuple[str, str] | None = None, schwa: bool = False):
        self.consonant = consonant
        self.vowel = vowel  # (medial, final) spelling, None when the consonant carries a virama
        self.schwa = schwa
        self.nasal = False
        self.suffix = ""


def contains_devanagari(text: str | None) -> bool:
    return bool(text) and _DEVANAGARI_RUN_RE.search(text) is not None


def _parse(word: str) -> list[_Segment]:
    segments: list[_Segment] = []
    i = 0
    while i < len(word):
        ch = word[i]
        if ch in _CONSONANTS or ch in _PRECOMPOSED_NUKTA:
            roman = _PRECOMPOSED_NUKTA.get(ch) or _CONSONANTS[ch]
            if i + 1 < len(word) and word[i + 1] == _NUKTA:
                roman = _NUKTA_CONSONANTS.get(ch, roman)
                i += 1
            if roman == "v" and segments and segments[-1].consonant and segments[-1].vowel is None:
                roman = "w"
            nxt = word[i + 1] if i + 1 < len(word) else ""
            if nxt == _VIRAMA:
                segments.append(_Segment(roman, None))
                i += 1
            elif nxt in _MATRAS:
                segments.append(_Segment(roman, _MATRAS[nxt]))
                i += 1
            else:
                segments.append(_Segment(roman, ("a", "a"), schwa=True))
        elif ch in _VOWELS:
            follows_vowel = bool(segments) and segments[-1].vowel is not None
            if follows_vowel and ch in _AFTER_VOWEL:
                spelled = _AFTER_VOWEL[ch]
                segments.append(_Segment("", (spelled, spelled)))
            else:
                segments.append(_Segment("", _VOWELS[ch]))
        elif ch in _NASALS:
            if segments:
                segments[-1].nasal = True
        elif ch == _VISARGA:
            if segments:
                segments[-1].suffix += "h"
        elif segments:
            segments[-1].suffix += _DIGITS.get(ch, _OTHER.get(ch, ""))
        else:
            segments.append(_Segment("", ("", ""), schwa=False))
            segments[-1].suffix = _DIGITS.get(ch, _OTHER.get(ch, ""))
        i += 1
    return segments


def _delete_schwas(segments: list[_Segment]) -> None:
    def has_vowel(seg: _Segment) -> bool:
        return seg.vowel is not None and seg.vowel != ("", "")

    last = segments[-1]
    if len(segments) > 1 and last.schwa and last.consonant:
        last.vowel = None
    # Medial deletion right-to-left (V C ə C V -> V C C V), never creating a 3-consonant cluster.
    for i in range(len(segments) - 2, 0, -1):
        seg = segments[i]
        if not (seg.schwa and seg.consonant and seg.vowel is not None) or seg.nasal:
            continue
        prev, nxt = segments[i - 1], segments[i + 1]
        if has_vowel(prev) and not prev.nasal and nxt.consonant and has_vowel(nxt):
            seg.vowel = None


def _render(segments: list[_Segment]) -> str:
    out: list[str] = []
    for idx, seg in enumerate(segments):
        out.append(seg.consonant)
        if seg.vowel is not None:
            out.append(seg.vowel[1] if idx == len(segments) - 1 else seg.vowel[0])
        if seg.nasal:
            nxt = segments[idx + 1].consonant if idx + 1 < len(segments) else ""
            out.append("m" if nxt.startswith(_LABIALS) else "n")
        out.append(seg.suffix)
    return "".join(out)


def romanize_word(word: str) -> str:
    word = unicodedata.normalize("NFC", word)
    if word in _EXCEPTIONS:
        return _EXCEPTIONS[word]
    word = word.replace("ज्ञ", "ग्य")
    segments = _parse(word)
    if not segments:
        return ""
    _delete_schwas(segments)
    return _render(segments)


def romanize_devanagari(text: str) -> str:
    """Replace every Devanagari run in ``text`` with Hinglish; capitalize runs that start a lyric line."""
    if not contains_devanagari(text):
        return text

    def replace(match: re.Match[str]) -> str:
        roman = romanize_word(match.group(0))
        line_start = text.rfind("\n", 0, match.start()) + 1
        if roman and _LINE_START_PREFIX_RE.match(text[line_start:match.start()]):
            roman = roman[0].upper() + roman[1:]
        return roman

    return _DEVANAGARI_RUN_RE.sub(replace, text)
