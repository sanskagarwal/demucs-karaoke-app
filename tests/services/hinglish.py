from .common import *
from services.hinglish_service import romanize_devanagari, romanize_indic, romanize_word


def test_romanize_word_uses_everyday_hinglish_spelling():
    cases = {
        "दिल": "dil",
        "मुझको": "mujhko",
        "इतना": "itna",
        "हाथ": "haath",
        "इश्क़": "ishq",
        "ज़िंदगी": "zindagi",
        "ख़्वाब": "khwaab",
        "बताए": "bataaye",
        "कोई": "koi",
        "जाऊँ": "jaaun",
        "रंग": "rang",
        "समझना": "samajhna",
        "धड़कन": "dhadkan",
        "ना": "na",
        "ही": "hi",
        "में": "mein",
        "मैं": "main",
    }
    assert {word: romanize_word(word) for word in cases} == cases


def test_romanize_devanagari_preserves_lrc_and_word_timing_markup():
    lrc = "[00:09.40] मुझको इतना बताए कोई\n[00:19.02]<00:19.02>कैसे <00:19.50>तुझसे\nEnglish stays"
    assert romanize_devanagari(lrc) == (
        "[00:09.40] Mujhko itna bataaye koi\n[00:19.02]<00:19.02>Kaise <00:19.50>tujhse\nEnglish stays"
    )

    lyricsfile = "lines:\n- text: दिल ना लगाए\n  start_ms: 6250\n  words:\n  - text: 'दिल '\n    start_ms: 6250\n"
    assert romanize_devanagari(lyricsfile) == (
        "lines:\n- text: dil na lagaaye\n  start_ms: 6250\n  words:\n  - text: 'dil '\n    start_ms: 6250\n"
    )


def _resolve_with_custom_provider(tmp_path, lyrics: str, romanize: bool):
    provider_file = tmp_path / "hindi_provider.py"
    provider_file.write_text(
        "class LyricsProvider:\n"
        "    name = 'hindi-provider'\n\n"
        "    async def fetch(self, inferred_song, **kwargs):\n"
        f"        return {lyrics!r}\n",
        encoding="utf-8",
    )
    originals = (
        settings.musixmatch_token,
        settings.lyrics_provider_netease_enabled,
        settings.lyrics_provider_lrclib_enabled,
        settings.lyrics_provider_custom_paths,
        settings.lyrics_romanize_hindi,
    )
    try:
        settings.musixmatch_token = ""
        settings.lyrics_provider_netease_enabled = False
        settings.lyrics_provider_lrclib_enabled = False
        settings.lyrics_provider_custom_paths = str(provider_file)
        settings.lyrics_romanize_hindi = romanize
        return asyncio.run(LyricsService().resolve_lyrics(title="Song", artist="Artist", infer=False))
    finally:
        (
            settings.musixmatch_token,
            settings.lyrics_provider_netease_enabled,
            settings.lyrics_provider_lrclib_enabled,
            settings.lyrics_provider_custom_paths,
            settings.lyrics_romanize_hindi,
        ) = originals


def test_resolve_lyrics_romanizes_hindi_when_enabled(tmp_path):
    payload = _resolve_with_custom_provider(tmp_path, "[00:01.00]तुम ही हो", romanize=True)
    assert payload.lyrics == "[00:01.00]Tum hi ho"


def test_resolve_lyrics_keeps_devanagari_when_disabled(tmp_path):
    payload = _resolve_with_custom_provider(tmp_path, "[00:01.00]तुम ही हो", romanize=False)
    assert payload.lyrics == "[00:01.00]तुम ही हो"


@pytest.mark.parametrize(
    ("native", "expected"),
    [
        ("ఇటు రావే నా గాజు బొమ్మా", "Itu raave na gaaju bomma"),  # Telugu keeps final vowels
        ("ਸੱਜਣਾ ਵੇ ਸੱਜਣਾ", "Sajjana ve sajjana"),  # Gurmukhi addak doubles the consonant
        ("എന്റെ കണ്ണിൽ ഇഷ്ടമാണ്", "Ente kannil ishtamaanu"),  # Malayalam nt cluster, chillu, final u
        ("ஓடி பாட்டு", "Odi paattu"),  # Tamil soft consonants, geminates stay hard
        ("ವರಾಹ ರೂಪಂ", "Varaaha roopam"),  # Kannada final anusvara
    ],
)
def test_romanize_indic_other_scripts(native, expected):
    assert romanize_indic(native) == expected


def test_resolve_lyrics_romanizes_telugu(tmp_path):
    payload = _resolve_with_custom_provider(tmp_path, "[00:23.13]ఇటు రావే నా గాజు బొమ్మా", romanize=True)
    assert payload.lyrics == "[00:23.13]Itu raave na gaaju bomma"
