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
    # Letters only reached from Tamil/Telugu/Malayalam via the shared Brahmic layout.
    "ऴ": "zh", "ऱ": "r", "ऩ": "n",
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


def romanize_word(word: str, *, delete_schwas: bool = True) -> str:
    word = unicodedata.normalize("NFC", word)
    if delete_schwas and word in _EXCEPTIONS:
        return _EXCEPTIONS[word]
    word = word.replace("ज्ञ", "ग्य")
    segments = _parse(word)
    if not segments:
        return ""
    if delete_schwas:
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


# Other Indic scripts share Devanagari's (ISCII) code point layout, so we shift them into Devanagari and reuse
# the Hinglish rules. Dravidian scripts keep their final/medial vowels (no Hindi schwa deletion).
_INDIC_BLOCKS = {
    0x0980: True,   # Bengali
    0x0A00: True,   # Gurmukhi (Punjabi)
    0x0A80: True,   # Gujarati
    0x0B00: False,  # Oriya
    0x0B80: False,  # Tamil
    0x0C00: False,  # Telugu
    0x0C80: False,  # Kannada
    0x0D00: False,  # Malayalam
}
_INDIC_RUN_RE = re.compile(r"[\u0980-\u0D7F\u200C\u200D]+")
_INDIC_SPECIAL = {
    "\u0A70": "\u0902",  # Gurmukhi tippi -> anusvara
    "\u0A75": "\u094D\u092F",  # Gurmukhi yakash
    "\u0D7A": "ण\u094D", "\u0D7B": "न\u094D", "\u0D7C": "र\u094D",  # Malayalam chillu letters
    "\u0D7D": "ल\u094D", "\u0D7E": "ळ\u094D", "\u0D7F": "क\u094D",
    "\u0D4E": "र\u094D",  # Malayalam dot reph
}
_GURMUKHI_ADDAK = "\u0A71"
_MALAYALAM_BASE = 0x0D00
_TAMIL_BASE = 0x0B80
# Malayalam clusters whose sound differs from their letters (ന്റ "nt", റ്റ "tt").
_MALAYALAM_CLUSTERS = (("\u0D7B\u0D31", "\u0D28\u0D4D\u0D1F"), ("\u0D28\u0D4D\u0D31", "\u0D28\u0D4D\u0D1F"),
                       ("\u0D31\u0D4D\u0D31", "\u0D1F\u0D4D\u0D1F"))
# Tamil writes k/t/p/ch once; between vowels or after a nasal they are sung g/d/b/s (ஓடி "odi").
_TAMIL_SOFT = {"क": "ग", "ट": "ड", "त": "द", "प": "ब", "च": "स"}
_TAMIL_AFTER_NASAL = {"च": "ज"}
_DEVANAGARI_NASAL_LETTERS = set("ङञणनमऩ")


def _indic_block(ch: str) -> int | None:
    base = ord(ch) & ~0x7F
    return base if base in _INDIC_BLOCKS else None


def contains_indic(text: str | None) -> bool:
    """True when text has Devanagari or any other Indic script we can romanize."""
    return contains_devanagari(text) or (bool(text) and _INDIC_RUN_RE.search(text) is not None)


def _soften_tamil(word: str) -> str:
    out: list[str] = []
    for i, ch in enumerate(word):
        soft = _TAMIL_SOFT.get(ch)
        geminate = word[i + 1:i + 3] == _VIRAMA + ch
        if soft and i > 0 and not geminate:
            prev = word[i - 1]
            if prev == _VIRAMA:
                cluster = word[i - 2] if i >= 2 else ""
                if cluster in _DEVANAGARI_NASAL_LETTERS:
                    ch = _TAMIL_AFTER_NASAL.get(ch, soft)
            elif prev in _CONSONANTS or prev in _MATRAS or prev in _VOWELS:
                ch = soft
        out.append(ch)
    return "".join(out)


def _indic_word_to_devanagari(word: str, base: int) -> str:
    if base == _MALAYALAM_BASE:
        for cluster, sound in _MALAYALAM_CLUSTERS:
            word = word.replace(cluster, sound)
    out: list[str] = []
    double_next = False
    for ch in word:
        if ch == _GURMUKHI_ADDAK:
            double_next = True
            continue
        mapped = _INDIC_SPECIAL.get(ch)
        if mapped is None:
            cp = ord(ch)
            if base <= cp < base + 0x80:
                mapped = chr(0x0900 + cp - base)
                if unicodedata.category(mapped) == "Cn":
                    mapped = ""
            else:
                mapped = ch
        if double_next and mapped in _CONSONANTS:
            out.append(mapped + _VIRAMA)
        double_next = False
        out.append(mapped)
    converted = "".join(out)
    if not _INDIC_BLOCKS[base]:
        final_anusvara = converted.endswith("\u0902")
        if final_anusvara:
            converted = converted[:-1] + "म" + _VIRAMA  # final anusvara sounds "m" in Dravidian languages
        if base == _MALAYALAM_BASE and not final_anusvara and converted.endswith(_VIRAMA) and not converted.endswith("य" + _VIRAMA) \
                and not word.endswith(tuple("\u0D7A\u0D7B\u0D7C\u0D7D\u0D7E\u0D7F")):
            converted = converted[:-1] + "\u0941"  # Malayalam word-final chandrakkala is a short "u"
        if base == _TAMIL_BASE:
            converted = _soften_tamil(converted)
    return converted


def romanize_indic(text: str) -> str:
    """Hinglish-style romanization for Devanagari and the other Indic scripts (Telugu, Tamil, Punjabi, ...)."""
    text = romanize_devanagari(text)
    if not text or _INDIC_RUN_RE.search(text) is None:
        return text

    def replace(match: re.Match[str]) -> str:
        run = unicodedata.normalize("NFC", match.group(0))
        base = next((b for b in map(_indic_block, run) if b is not None), None)
        if base is None:
            return run
        roman = romanize_word(_indic_word_to_devanagari(run, base), delete_schwas=_INDIC_BLOCKS[base])
        line_start = text.rfind("\n", 0, match.start()) + 1
        if roman and _LINE_START_PREFIX_RE.match(text[line_start:match.start()]):
            roman = roman[0].upper() + roman[1:]
        return roman

    return _INDIC_RUN_RE.sub(replace, text)
