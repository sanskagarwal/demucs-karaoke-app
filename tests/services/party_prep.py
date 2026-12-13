from .common import *
from types import SimpleNamespace

from models import YouTubeSearchResult

import services.party_prep_service as party_prep_module
from services.party_prep_service import PartyPrepService, parse_song_lines
from services.song_pick import find_lyrics_reference, pick_best


def _prep_service(monkeypatch, tmp_path, *, lyrics_payload, lrclib_rows=(), search_results=None):
    media_root = tmp_path / "media"
    cache_root = tmp_path / "cache"
    media_root.mkdir()
    cache_root.mkdir()
    monkeypatch.setattr(settings, "media_path", media_root)
    monkeypatch.setattr(settings, "cache_path", cache_root)
    monkeypatch.setattr(party_prep_module, "SessionLocal", TestingSessionLocal)
    monkeypatch.setattr(party_prep_module, "TASK_POLL_SECONDS", 0)

    async def fake_lrclib_search(query, **_kwargs):
        return list(lrclib_rows)

    monkeypatch.setattr(party_prep_module, "lrclib_client", SimpleNamespace(search=fake_lrclib_search))

    started = []

    def fake_start(task_id):
        started.append(task_id)
        db = TestingSessionLocal()
        task = db.query(ProcessingTask).filter(ProcessingTask.id == task_id).first()
        task.status = ProcessingTaskStatus.DONE.value
        db.commit()
        db.close()

    monkeypatch.setattr(party_prep_module.task_execution_coordinator, "start", fake_start)
    resolve_calls = []

    async def fake_resolve(**kwargs):
        resolve_calls.append(kwargs)
        return lyrics_payload, SimpleNamespace(title="Kal Ho Naa Ho", artist="Sonu Nigam")

    results = search_results or [
        YouTubeSearchResult(video_id="vid12345678", title="Kal Ho Naa Ho - Full Song", channel="T-Series", duration="5:21")
    ]
    youtube = SimpleNamespace(search=lambda query, **kwargs: results)
    service = PartyPrepService(
        youtube_service=youtube,
        lyrics_service=SimpleNamespace(resolve_lyrics_detailed=fake_resolve),
    )
    return service, started, resolve_calls, media_root


def test_parse_song_lines_dedupes_and_trims():
    assert parse_song_lines("  Tum Hi Ho \n\ntum hi ho\nKal  Ho Naa Ho\n") == ["Tum Hi Ho", "Kal Ho Naa Ho"]


def test_party_prep_creates_library_item_and_runs_prepare_task(db_session, tmp_path, monkeypatch):
    payload = SimpleNamespace(lyrics="[00:01.00]Har ghadi badal rahi hai", is_synced=True)
    service, started, resolve_calls, _ = _prep_service(monkeypatch, tmp_path, lyrics_payload=payload)

    async def run():
        service.start("Kal Ho Naa Ho")
        await service._runner

    asyncio.run(run())

    item = service.items[0]
    assert item.status == "ready"
    assert item.lyrics == "found"
    assert resolve_calls[0]["duration"] == 321
    media = db_session.query(MediaItem).filter(MediaItem.youtube_id == "vid12345678").one()
    assert media.title == "Kal Ho Naa Ho"
    assert media.lyrics_path
    task = db_session.query(ProcessingTask).filter(ProcessingTask.id == started[0]).one()
    assert task.task_type == "media_prepare_youtube"
    assert task.target_media_item_id == media.id
    assert task.target_queue_item_id is None
    assert db_session.query(QueueItem).count() == 0


def test_party_prep_skips_songs_already_ready(db_session, tmp_path, monkeypatch):
    service, started, resolve_calls, media_root = _prep_service(monkeypatch, tmp_path, lyrics_payload=None)
    (media_root / "kal.mp4").write_bytes(b"video")
    (media_root / "kal.vocals.mp3").write_bytes(b"vocals")
    db_session.add(
        MediaItem(
            youtube_id="vid12345678",
            title="Kal Ho Naa Ho",
            file_stem="kal",
            media_path="/media/kal.mp4",
            vocals_path="/media/kal.vocals.mp3",
        )
    )
    db_session.commit()

    async def run():
        service.start("Kal Ho Naa Ho")
        await service._runner

    asyncio.run(run())

    assert service.items[0].status == "skipped"
    assert started == []
    assert resolve_calls == []


CHANNA_MEREYA_LRCLIB = [
    {"trackName": "Channa Mereya", "artistName": "RJ", "duration": 291.0, "syncedLyrics": None},
    {"trackName": "Channa Mereya", "artistName": "Ani Thapa", "duration": 149.0, "syncedLyrics": "[00:01.00]x"},
    {"trackName": "Channa Mereya", "artistName": "Arijit Singh", "duration": 287.0, "syncedLyrics": "[00:01.00]x"},
    {"trackName": "Channa Mereya  (Slowed)", "artistName": "Mirshad", "duration": 314.0, "syncedLyrics": None},
    {
        "trackName": 'Channa Mereya (From "Ae Dil Hai Mushkil")',
        "artistName": "Pritam & Arijit Singh",
        "duration": 289.0,
        "syncedLyrics": "[00:01.00]x",
    },
]


def test_lyrics_reference_uses_common_length_and_skips_variants():
    reference = find_lyrics_reference("Channa Mereya", CHANNA_MEREYA_LRCLIB)
    assert (reference.track, reference.artist, reference.duration) == ("Channa Mereya", "Arijit Singh", 287)

    rows = [
        {"trackName": "Ed Sheeran - Perfect [Official]", "artistName": "Ed Sheeran", "duration": 263.0},
        {"trackName": "Kesariya", "artistName": "Kesariya", "duration": 268.0},
    ]
    assert find_lyrics_reference("Perfect Ed Sheeran", rows).track == "Perfect"
    assert find_lyrics_reference("Kesariya", rows[1:]).artist is None
    assert find_lyrics_reference("Shape of You", CHANNA_MEREYA_LRCLIB) is None


def test_pick_prefers_full_length_over_cut_and_slowed_versions():
    reference = find_lyrics_reference("Channa Mereya", CHANNA_MEREYA_LRCLIB)
    results = [
        YouTubeSearchResult(video_id="cut", title="Channa Mereya Full Video", channel="SonyMusicIndiaVEVO", duration="3:04"),
        YouTubeSearchResult(video_id="slow", title="Channa Mereya (Slowed + Reverb)", channel="Lofi", duration="4:48"),
        YouTubeSearchResult(video_id="full", title="Channa Mereya | Arijit Singh", channel="Sony Music India", duration="4:49"),
    ]
    parse = party_prep_module.parse_duration_seconds
    assert pick_best(results, "Channa Mereya", reference, duration_of=parse).video_id == "full"
    assert pick_best(results, "Channa Mereya", None, duration_of=parse).video_id == "cut"


def test_party_prep_names_song_and_looks_up_lyrics_from_lrclib_reference(db_session, tmp_path, monkeypatch):
    payload = SimpleNamespace(lyrics="[00:01.00]Achha chalta hoon", is_synced=True)
    results = [
        YouTubeSearchResult(video_id="vidchanna01", title="Channa Mereya | Arijit Singh", channel="Sony Music India", duration="4:49"),
    ]
    service, _, resolve_calls, _ = _prep_service(
        monkeypatch,
        tmp_path,
        lyrics_payload=payload,
        lrclib_rows=CHANNA_MEREYA_LRCLIB,
        search_results=results,
    )

    async def run():
        service.start("Channa Mereya")
        await service._runner

    asyncio.run(run())

    assert resolve_calls == [
        {"title": "Channa Mereya", "artist": "Arijit Singh", "infer": False, "duration": 289}
    ]
    media = db_session.query(MediaItem).filter(MediaItem.youtube_id == "vidchanna01").one()
    assert (media.title, media.artist) == ("Channa Mereya", "Arijit Singh")


def test_lyrics_reference_waits_out_lrclib_cooldown_once(monkeypatch):
    from services.rate_limit import ProviderUnavailable

    calls = []

    async def flaky_search(query, **_kwargs):
        calls.append(query)
        if len(calls) == 1:
            raise ProviderUnavailable("cooldown", retry_after=0.01)
        return CHANNA_MEREYA_LRCLIB

    monkeypatch.setattr(party_prep_module, "lrclib_client", SimpleNamespace(search=flaky_search))
    reference = asyncio.run(PartyPrepService()._lyrics_reference("Channa Mereya"))
    assert reference.artist == "Arijit Singh"
    assert calls == ["Channa Mereya", "Channa Mereya"]


def test_party_prep_waits_out_youtube_block_and_retries_same_song(db_session, tmp_path, monkeypatch):
    from adapters.ytdlp import YouTubeBlock

    payload = SimpleNamespace(lyrics="[00:01.00]Har ghadi badal rahi hai", is_synced=True)
    service, started, _, _ = _prep_service(monkeypatch, tmp_path, lyrics_payload=payload)
    block = YouTubeBlock()
    monkeypatch.setattr(party_prep_module, "youtube_block", block)
    monkeypatch.setattr(party_prep_module.asyncio, "sleep", _no_sleep)
    blocked_error = "Download failed: ERROR: [youtube] vid12345678: Sign in to confirm you’re not a bot."

    def start_blocked_then_ok(task_id):
        started.append(task_id)
        db = TestingSessionLocal()
        task = db.query(ProcessingTask).filter(ProcessingTask.id == task_id).first()
        if len(started) == 1:
            task.status = ProcessingTaskStatus.FAILED.value
            task.last_error_summary = blocked_error
            block.note(blocked_error)
            block._until = 0.0  # cooldown "passes" instantly in the test
        else:
            task.status = ProcessingTaskStatus.DONE.value
        db.commit()
        db.close()

    monkeypatch.setattr(party_prep_module.task_execution_coordinator, "start", start_blocked_then_ok)

    async def run():
        service.start("Kal Ho Naa Ho")
        await service._runner

    asyncio.run(run())

    assert len(started) == 2
    assert service.items[0].status == "ready"


_real_sleep = asyncio.sleep


async def _no_sleep(_seconds):
    await _real_sleep(0)
