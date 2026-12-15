"""Rank library songs by how badly their lyrics match the singing.

CPU only (ffmpeg + numpy, no AI). Compares each song's separated vocals stem with
its lyric timings and flags:
  - singing with no lyric line on screen (incomplete source),
  - lyric lines shown while the vocals stem is silent (wrong source / bad timing),
  - repeated-line loops and runaway lines.

Usage: uv run python scripts/lyrics_audit.py [--db data/karaoke.db] [--limit N] [--ids 11,42]
Writes data/lyrics_audit.tsv (worst first) and prints the top of the list.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import subprocess
import sys
from pathlib import Path

import numpy as np

SAMPLE_RATE = 8000
FRAME_SECONDS = 0.25
# A frame counts as singing when it is within 20 dB of the song's loud vocal level.
VOICED_RELATIVE = 0.1
# Lyric lines are usually shown a little before/after the actual singing.
COVER_PAD_BEFORE = 1.0
COVER_PAD_AFTER = 1.5
# Ignore short unlyricised bits (ad-libs, "aah", bleed) when reporting gaps.
GAP_MERGE_SECONDS = 2.0
GAP_MIN_SECONDS = 8.0


def fmt_time(seconds: float) -> str:
    seconds = int(round(seconds))
    return f"{seconds // 60}:{seconds % 60:02d}"


def load_rms(path: Path) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "-"],
        check=True,
        capture_output=True,
    ).stdout
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    frame = int(SAMPLE_RATE * FRAME_SECONDS)
    usable = len(samples) // frame * frame
    return np.sqrt(np.mean(samples[:usable].reshape(-1, frame) ** 2, axis=1))


def voiced_runs(mask: np.ndarray) -> list[tuple[float, float]]:
    """Contiguous True runs as (start, end) seconds, merging gaps shorter than GAP_MERGE_SECONDS."""
    runs: list[list[float]] = []
    index = 0
    while index < len(mask):
        if not mask[index]:
            index += 1
            continue
        start = index
        while index < len(mask) and mask[index]:
            index += 1
        begin, end = start * FRAME_SECONDS, index * FRAME_SECONDS
        if runs and begin - runs[-1][1] <= GAP_MERGE_SECONDS:
            runs[-1][1] = end
        else:
            runs.append([begin, end])
    return [(begin, end) for begin, end in runs]


def load_cues(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, dict):
        data = data.get("cues") or data.get("lines") or []
    cues = []
    for cue in data:
        start = cue.get("start", cue.get("time"))
        if start is None:
            continue
        words = cue.get("words") or []
        end = cue.get("end") or (words[-1].get("end") if words else None) or float(start) + 4.0
        cues.append({"start": float(start), "end": float(end), "text": str(cue.get("text", "")).strip()})
    return cues


def audit(media_dir: Path, row: sqlite3.Row) -> dict:
    cues = load_cues(media_dir / Path(row["lyrics_path"]).name)
    rms = load_rms(media_dir / Path(row["vocals_path"]).name)
    frames = len(rms)
    loud = float(np.percentile(rms, 95)) if frames else 0.0
    voiced = rms > max(loud * VOICED_RELATIVE, 1e-4)

    offset = (row["lyrics_offset_ms"] or 0) / 1000.0
    covered = np.zeros(frames, dtype=bool)
    shown = np.zeros(frames, dtype=bool)
    for cue in cues:
        start, end = cue["start"] + offset, cue["end"] + offset
        covered[max(0, int((start - COVER_PAD_BEFORE) / FRAME_SECONDS)):max(0, int((end + COVER_PAD_AFTER) / FRAME_SECONDS))] = True
        shown[max(0, int(start / FRAME_SECONDS)):max(0, int(end / FRAME_SECONDS))] = True

    voiced_s = voiced.sum() * FRAME_SECONDS
    gaps = [(b, e) for b, e in voiced_runs(voiced & ~covered) if e - b >= GAP_MIN_SECONDS]
    missing_s = sum(e - b for b, e in gaps)
    shown_s = shown.sum() * FRAME_SECONDS
    silent_shown_s = (shown & ~voiced).sum() * FRAME_SECONDS

    texts = [cue["text"].lower() for cue in cues if cue["text"]]
    # Real songs repeat lines back-to-back too; only Whisper (auto) loops are suspicious.
    loop_line, loop_count, run = "", 0, 0
    for index, text in enumerate(texts):
        run = run + 1 if index and text == texts[index - 1] else 1
        if row["lyrics_auto"] and run > loop_count:
            loop_line, loop_count = text, run
    long_cues = [cue for cue in cues if cue["end"] - cue["start"] > 20]

    reasons = []
    if not cues:
        reasons.append("no lyric lines")
    if gaps:
        spans = ", ".join(f"{fmt_time(b)}–{fmt_time(e)}" for b, e in sorted(gaps, key=lambda g: g[0] - g[1])[:3])
        reasons.append(f"singing without lyrics ~{missing_s:.0f}s ({spans})")
    if shown_s and silent_shown_s / shown_s > 0.4:
        reasons.append(f"lyrics while silent {silent_shown_s / shown_s:.0%}")
    if loop_count >= 5:
        reasons.append(f"same line x{loop_count} in a row: {loop_line[:40]!r}")
    if long_cues:
        reasons.append(f"{len(long_cues)} line(s) >20s")

    score = missing_s + 0.5 * silent_shown_s + (10 if long_cues else 0) + (30 if not cues else 0)
    if loop_count >= 5:
        score += 30
    return {
        "id": row["id"],
        "title": row["title"],
        "artist": row["artist"] or "",
        "auto": "auto" if row["lyrics_auto"] else "synced",
        "score": round(score),
        "lines": len(cues),
        "voiced_s": round(voiced_s),
        "missing_s": round(missing_s),
        "silent_pct": round(100 * silent_shown_s / shown_s) if shown_s else 0,
        "reasons": "; ".join(reasons),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--db", default="data/karaoke.db")
    parser.add_argument("--media-dir", default="data/media")
    parser.add_argument("--out", default="data/lyrics_audit.tsv")
    parser.add_argument("--ids", default="", help="comma-separated media ids (default: all)")
    parser.add_argument("--limit", type=int, default=30, help="rows to print")
    args = parser.parse_args()

    db = sqlite3.connect(args.db)
    db.row_factory = sqlite3.Row
    query = (
        "select id, title, artist, lyrics_path, vocals_path, lyrics_offset_ms, lyrics_auto from media_items "
        "where missing = 0 and lyrics_hidden = 0 and lyrics_path is not null and vocals_path is not null"
    )
    rows = db.execute(query).fetchall()
    if args.ids:
        wanted = {int(value) for value in args.ids.split(",") if value.strip()}
        rows = [row for row in rows if row["id"] in wanted]

    results = []
    for number, row in enumerate(rows, 1):
        try:
            results.append(audit(Path(args.media_dir), row))
        except Exception as exc:  # keep going; report the broken item
            results.append({"id": row["id"], "title": row["title"], "artist": row["artist"] or "", "auto": "",
                            "score": 999, "lines": 0, "voiced_s": 0, "missing_s": 0, "silent_pct": 0,
                            "reasons": f"audit failed: {exc}"})
        print(f"\r{number}/{len(rows)}", end="", file=sys.stderr, flush=True)
    print(file=sys.stderr)

    results.sort(key=lambda result: result["score"], reverse=True)
    columns = ["id", "score", "auto", "lines", "voiced_s", "missing_s", "silent_pct", "title", "artist", "reasons"]
    with open(args.out, "w", encoding="utf-8") as handle:
        handle.write("\t".join(columns) + "\n")
        for result in results:
            handle.write("\t".join(str(result[column]) for column in columns) + "\n")

    for result in results[: args.limit]:
        print(f"{result['id']:>4} {result['score']:>4} {result['auto']:<6} {result['title'][:32]:<32} {result['reasons']}")
    print(f"\nWrote {len(results)} rows to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
