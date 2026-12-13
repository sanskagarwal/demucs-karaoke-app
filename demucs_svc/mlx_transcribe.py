"""Lyrics transcription with MLX Whisper on Apple Silicon.

Used when no lyrics provider has a song: the vocals stem is transcribed into
line-sized segments that the main app can romanize and align with WhisperX.
"""
from __future__ import annotations

import gc
import threading
from pathlib import Path
from typing import Any

try:
    import mlx.core as mx
    import mlx_whisper
    from mlx_whisper.audio import N_FRAMES, N_SAMPLES, SAMPLE_RATE, load_audio, log_mel_spectrogram, pad_or_trim
    from mlx_whisper.transcribe import ModelHolder
except Exception:  # pragma: no cover - depends on Apple Silicon wheels
    mx = None
    mlx_whisper = None

DEFAULT_MLX_WHISPER_MODEL = "mlx-community/whisper-large-v3-turbo"
# Whisper often labels sung Hindi as Urdu or Punjabi; those scripts can't be romanized,
# so they count towards Hindi.
_HINDI_LIKE_LANGUAGES = ("hi", "ur", "pa")
_MAX_REPEATS = 2
_MAX_WORD_REPEATS = 4

_transcribe_lock = threading.Lock()


def mlx_whisper_available() -> bool:
    return mlx_whisper is not None


def _loudest_window(audio) -> Any:
    """Return the 30 s window with the most vocal energy, for language detection."""
    if len(audio) <= N_SAMPLES:
        return audio
    step = SAMPLE_RATE * 5
    best_start, best_energy = 0, -1.0
    for start in range(0, len(audio) - N_SAMPLES + 1, step):
        energy = float((audio[start:start + N_SAMPLES] ** 2).mean())
        if energy > best_energy:
            best_start, best_energy = start, energy
    return audio[best_start:best_start + N_SAMPLES]


def _detect_hindi_or_english(model, audio) -> str:
    mel = log_mel_spectrogram(_loudest_window(audio), n_mels=model.dims.n_mels)
    mel = pad_or_trim(mel, N_FRAMES, axis=-2).astype(mx.float16)
    _, probs = model.detect_language(mel)
    hindi = sum(probs.get(code, 0.0) for code in _HINDI_LIKE_LANGUAGES)
    return "en" if probs.get("en", 0.0) > hindi else "hi"


def _collapse_word_runs(text: str) -> str:
    """Trim a word repeated many times in a row ("teri teri teri ..."), another hallucination."""
    words: list[str] = []
    for word in text.split():
        if len(words) >= _MAX_WORD_REPEATS and all(w == word for w in words[-_MAX_WORD_REPEATS:]):
            continue
        words.append(word)
    return " ".join(words)


def _clean_segments(segments: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Drop empty lines and runs of the same line (a common Whisper hallucination)."""
    cleaned: list[dict[str, Any]] = []
    run = 0
    for segment in segments:
        text = _collapse_word_runs(str(segment.get("text") or ""))
        if not text:
            continue
        if cleaned and cleaned[-1]["text"] == text:
            run += 1
            if run >= _MAX_REPEATS:
                continue
        else:
            run = 0
        cleaned.append(
            {
                "start": round(float(segment["start"]), 3),
                "end": round(float(segment["end"]), 3),
                "text": text,
            }
        )
    return cleaned


def transcribe_vocals(
    audio_path: Path,
    *,
    model: str = DEFAULT_MLX_WHISPER_MODEL,
    language: str | None = None,
) -> dict[str, Any]:
    """Transcribe a vocals stem into timed lines. Only one transcription runs at a time."""
    if mlx_whisper is None:
        raise RuntimeError("mlx-whisper is not installed in this environment")
    with _transcribe_lock:
        try:
            audio = load_audio(str(audio_path))
            if not language:
                language = _detect_hindi_or_english(ModelHolder.get_model(model, mx.float16), audio)
            result = mlx_whisper.transcribe(
                audio,
                path_or_hf_repo=model,
                language=language,
                condition_on_previous_text=False,
            )
        finally:
            # Free the model so Demucs has the memory back on small Macs.
            ModelHolder.model = None
            ModelHolder.model_path = None
            gc.collect()
            mx.clear_cache()
    return {
        "language": language,
        "model": model,
        "segments": _clean_segments(list(result.get("segments") or [])),
    }
