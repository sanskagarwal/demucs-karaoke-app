from .common import *
from types import SimpleNamespace

from models import YouTubeSearchResult

import services.party_prep_service as party_prep_module
from services.party_prep_service import PartyPrepService, parse_song_lines


def _prep_service(monkeypatch, tmp_path, *, lyrics_payload):
    media_root = tmp_path / "media"
    cache_root = tmp_path / "cache"
    media_root.mkdir()
    cache_root.mkdir()
    monkeypatch.setattr(settings, "media_path", media_root)
    monkeypatch.setattr(settings, "cache_path", cache_root)
    monkeypatch.setattr(party_prep_module, "SessionLocal", TestingSessionLocal)
    monkeypatch.setattr(party_prep_module, "TASK_POLL_SECONDS", 0)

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

    youtube = SimpleNamespace(
        search=lambda query, **kwargs: [
            YouTubeSearchResult(video_id="vid12345678", title="Kal Ho Naa Ho - Full Song", channel="T-Series", duration="5:21")
        ]
    )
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
