"""Pytest configuration."""
import sys
from pathlib import Path

import pytest

# Add project root to Python path
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))


@pytest.fixture(autouse=True)
def fast_websocket_heartbeat():
    """Keep WebSocket integration tests from waiting on the production heartbeat interval."""
    from config import settings

    original_interval = settings.ws_heartbeat_interval
    original_ytdlp_video_codec = settings.ytdlp_video_codec
    original_ffmpeg_audio_codec = settings.ffmpeg_audio_codec
    original_separation_backend = settings.separation_backend
    original_sherpa_spleeter_model = settings.sherpa_spleeter_model
    original_queue_party_mode = settings.queue_party_mode
    original_lyrics_auto_transcribe = settings.lyrics_auto_transcribe
    original_download_prefetch_enabled = settings.download_prefetch_enabled
    original_reject_unreadable_scripts = settings.lyrics_reject_unreadable_scripts
    original_netease_enabled = settings.lyrics_provider_netease_enabled
    original_youtube_api_key = settings.youtube_api_key
    # Most tests cover per-owner permissions; party-mode tests opt in explicitly.
    settings.queue_party_mode = False
    # Auto lyrics calls the Demucs host; its tests opt in explicitly.
    settings.lyrics_auto_transcribe = False
    # Prefetch runs real yt-dlp downloads in background threads; its tests opt in.
    settings.download_prefetch_enabled = False
    # Upstream provider tests use Chinese lyrics and NetEase defaults.
    settings.lyrics_reject_unreadable_scripts = False
    settings.lyrics_provider_netease_enabled = True
    # Library view counts call the YouTube Data API; its tests opt in.
    settings.youtube_api_key = ""
    settings.ws_heartbeat_interval = 1
    settings.ytdlp_video_codec = ""
    settings.ffmpeg_audio_codec = ""
    try:
        yield
    finally:
        settings.ws_heartbeat_interval = original_interval
        settings.ytdlp_video_codec = original_ytdlp_video_codec
        settings.ffmpeg_audio_codec = original_ffmpeg_audio_codec
        settings.separation_backend = original_separation_backend
        settings.sherpa_spleeter_model = original_sherpa_spleeter_model
        settings.queue_party_mode = original_queue_party_mode
        settings.lyrics_auto_transcribe = original_lyrics_auto_transcribe
        settings.download_prefetch_enabled = original_download_prefetch_enabled
        settings.lyrics_reject_unreadable_scripts = original_reject_unreadable_scripts
        settings.lyrics_provider_netease_enabled = original_netease_enabled
        settings.youtube_api_key = original_youtube_api_key


@pytest.fixture(autouse=True)
def reset_youtube_block():
    """A simulated YouTube block must not pause yt-dlp callers in later tests."""
    from adapters.ytdlp import youtube_block

    yield
    youtube_block._until = 0.0
    youtube_block._strikes = 0


@pytest.fixture(autouse=True)
def offline_metadata_inference(monkeypatch):
    """Never call real metadata providers from tests; opt in with fake providers.

    Also resets the process-wide LRCLIB cache and provider cooldowns so tests
    cannot leak cached responses or rate-limit state into each other.
    """
    from config import settings
    from services.lyrics_provider_loader import clear_custom_provider_cache
    from services.lyrics_resolver import reset_lyrics_provider_health
    from services.metadata_providers import reset_metadata_provider_state

    monkeypatch.setattr(settings, "metadata_inference_online", False)
    # Provider order/primary may be persisted in a developer DB; tests start from defaults.
    monkeypatch.setattr(settings, "lyrics_provider_order", "")
    monkeypatch.setattr(settings, "lyrics_provider_primary", "musixmatch")
    # A developer .env may hold real LRCLIB credentials or enable ytmusic; tests start from defaults.
    monkeypatch.setattr(settings, "lrclib_app_id", "")
    monkeypatch.setattr(settings, "lrclib_api_key", "")
    monkeypatch.setattr(settings, "metadata_provider_ytmusic_enabled", False)
    reset_metadata_provider_state()
    reset_lyrics_provider_health()
    clear_custom_provider_cache()
    yield
    reset_metadata_provider_state()
    reset_lyrics_provider_health()
    clear_custom_provider_cache()
