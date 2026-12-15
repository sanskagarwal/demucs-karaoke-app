// Queue page JavaScript
const API_BASE = window.KaraokeURLs?.basePath || "";
const appUrl = window.KaraokeURLs?.appUrl || ((path) => path);
const appWsUrl = window.KaraokeURLs?.appWsUrl || ((path) => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}${path}`;
});
const t = window.KaraokeI18n?.t?.bind(window.KaraokeI18n) || ((key, params = {}) => key);
const WS_DEBUG = window.KARAOKE_WS_DEBUG === true;

// Simple logger for frontend debugging
const logger = {
    log: (...args) => {
        if (WS_DEBUG) {
            console.log(...args);
        }
    },
    warn: (...args) => console.warn(...args),
    error: (...args) => console.error(...args),
};

// Lyrics manager instance for queue modal
let lyricsManager = null;
let lyricsUIAdapter = null;

// Search functionality
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const searchResults = document.getElementById('search-results');
const queueList = document.getElementById('queue-list');
const mainElement = document.querySelector('main[data-is-admin]');
const isAdminUser = mainElement?.dataset.isAdmin === 'true';
const canEditQueue = isAdminUser || mainElement?.dataset.canEditQueue === 'true';
const queuePresenceList = document.getElementById('queue-presence-list');
const queuePresenceCount = document.getElementById('queue-presence-count');
const stageRemoteStatus = document.getElementById('stage-remote-status');
const stageRemotePlayPauseBtn = document.getElementById('stage-remote-play-pause-btn');
const stageRemotePlayPauseIcon = document.getElementById('stage-remote-play-pause-icon');
const stageRemotePlayPauseLabel = document.getElementById('stage-remote-play-pause-label');
const stageRemoteSkipBtn = document.getElementById('stage-remote-skip-btn');
const stageRemoteResyncBtn = document.getElementById('stage-remote-resync-btn');
const stageRemoteSeekForwardBtn = document.getElementById('stage-remote-seek-forward-btn');
const stageRemoteSeekBackBtn = document.getElementById('stage-remote-seek-back-btn');
const stageRemoteLyricsSettingsBtn = document.getElementById('stage-remote-lyrics-settings-btn');
const stageRemoteLyricsToggleIcon = document.getElementById('stage-remote-lyrics-toggle-icon');
const stageRemoteLyricsToggleLabel = document.getElementById('stage-remote-lyrics-toggle-label');
const stageRemoteLyricsSettingsPanel = document.getElementById('stage-remote-lyrics-settings-panel');
const stageRemoteLyricsSettingsStatus = document.getElementById('stage-remote-lyrics-settings-status');
const stageRemoteStageRefreshBtn = document.getElementById('stage-remote-stage-refresh-btn');
const stageRemoteStageSelect = document.getElementById('stage-remote-stage-select');
const stageRemoteLyricsPresetSelect = document.getElementById('stage-remote-lyrics-preset-select');
const stageRemoteLyricsSizeSlider = document.getElementById('stage-remote-lyrics-size-slider');
const stageRemoteLyricsSizeValue = document.getElementById('stage-remote-lyrics-size-value');
const stageRemoteLyricsWidthSlider = document.getElementById('stage-remote-lyrics-width-slider');
const stageRemoteLyricsWidthValue = document.getElementById('stage-remote-lyrics-width-value');
const stageRemoteLyricsEnabledToggle = document.getElementById('stage-remote-lyrics-enabled-toggle');
const stageRemoteLyricsBackgroundEnabledToggle = document.getElementById('stage-remote-lyrics-background-enabled-toggle');
const stageRemoteLyricsApplyBtn = document.getElementById('stage-remote-lyrics-apply-btn');
const stageRemoteLyricsOverrideBtn = document.getElementById('stage-remote-lyrics-override-btn');
const stageRemoteVocalsControl = document.getElementById('stage-remote-vocals-control');
const stageRemoteVocalsToggleBtn = document.getElementById('stage-remote-vocals-toggle-btn');
const stageRemoteVocalsToggleIcon = document.getElementById('stage-remote-vocals-toggle-icon');
const stageRemoteVocalsVolumeSlider = document.getElementById('stage-remote-vocals-volume-slider');
const stageRemoteVocalsVolumeLabel = document.getElementById('stage-remote-vocals-volume-label');
const stageRemoteKeyTempoControl = document.getElementById('stage-remote-keytempo-control');
const stageRemoteKeyDownBtn = document.getElementById('stage-remote-key-down-btn');
const stageRemoteKeyUpBtn = document.getElementById('stage-remote-key-up-btn');
const stageRemoteKeyValue = document.getElementById('stage-remote-key-value');
const stageRemoteTempoDownBtn = document.getElementById('stage-remote-tempo-down-btn');
const stageRemoteTempoUpBtn = document.getElementById('stage-remote-tempo-up-btn');
const stageRemoteTempoValue = document.getElementById('stage-remote-tempo-value');
const stageRemoteLyricsOffsetDownBtn = document.getElementById('stage-remote-lyrics-offset-down-btn');
const stageRemoteLyricsPositionBtn = document.getElementById('stage-remote-lyrics-position-btn');
const stageRemoteLyricsLookBtns = Array.from(document.querySelectorAll('[data-lyrics-look]'));
const stageRemoteLyricsOffsetUpBtn = document.getElementById('stage-remote-lyrics-offset-up-btn');
const stageRemoteLyricsOffsetValue = document.getElementById('stage-remote-lyrics-offset-value');
const stageRemoteLyricsAutoBadge = document.getElementById('stage-remote-lyrics-auto-badge');
const stageRemoteLyricsFix = document.getElementById('stage-remote-lyrics-fix');
const stageRemoteLyricsFixStatus = document.getElementById('stage-remote-lyrics-fix-status');
const stageRemoteLyricsRedoBtn = document.getElementById('stage-remote-lyrics-redo-btn');
const stageRemoteLyricsHideBtn = document.getElementById('stage-remote-lyrics-hide-btn');
const stageRemoteLyricsHideIcon = document.getElementById('stage-remote-lyrics-hide-icon');
const stageRemoteLyricsHideLabel = document.getElementById('stage-remote-lyrics-hide-label');
const LYRICS_OFFSET_STEP_MS = 250;
const LYRICS_OFFSET_LIMIT_MS = 10000;
const STAGE_PITCH_SEMITONES_LIMIT = 6;
const STAGE_TEMPO_MIN = 0.75;
const STAGE_TEMPO_MAX = 1.25;
const STAGE_TEMPO_STEP = 0.05;
const queueConfigModal = document.getElementById('queue-config-modal');
const queueConfigModalBackdrop = document.getElementById('queue-config-modal-backdrop');
const queueConfigCloseBtn = document.getElementById('queue-config-close-btn');
const queueConfigCancelBtn = document.getElementById('queue-config-cancel-btn');
const queueConfigConfirmBtn = document.getElementById('queue-config-confirm-btn');
const queueConfigSongThumb = document.getElementById('queue-config-song-thumb');
const queueConfigSongTitle = document.getElementById('queue-config-song-title');
const queueConfigSongChannel = document.getElementById('queue-config-song-channel');
const queueConfigKaraokeToggle = document.getElementById('queue-config-karaoke-toggle');
const queueConfigKaraokeStatus = document.getElementById('queue-config-karaoke-status');
const queueConfigKaraokeDetail = document.getElementById('queue-config-karaoke-detail');
const queueConfigLyricsToggle = document.getElementById('queue-config-lyrics-toggle');
const queueConfigLyricsDetail = document.getElementById('queue-config-lyrics-detail');
const queueConfigAlignToggle = document.getElementById('queue-config-align-toggle');
const queueConfigAlignDetail = document.getElementById('queue-config-align-detail');
const queueConfigLineProcessingToggle = document.getElementById('queue-config-line-processing-toggle');
const queueConfigLineProcessingDetail = document.getElementById('queue-config-line-processing-detail');
const queueConfigMaxLineLengthInput = document.getElementById('queue-config-max-line-length');
const queueConfigMaxLineLengthCjkInput = document.getElementById('queue-config-max-line-length-cjk');
const queueConfigLyricsLanguageInput = document.getElementById('queue-config-lyrics-language-code');
const queueToast = document.getElementById('queue-toast');
const queueToastText = document.getElementById('queue-toast-text');
const QUEUE_LYRICS_PRESETS_API = appUrl('/api/lyrics-presets/');
const QUEUE_CONFIRM_DEFAULT_HTML = `<span class="material-symbols-outlined text-base" style="font-variation-settings: 'FILL' 1">add_circle</span>${t('common.add_to_queue')}`;
const QUEUE_CONFIRM_LOADING_HTML = `<span class="material-symbols-outlined animate-spin text-base">sync</span>${t('lyrics.searching_providers')}`;
const KARAOKE_TITLE_HINT_RE = /\b(karaoke|ktv|sing[-\s]?along|off[-\s]?vocal|no[-\s]?vocal|instrumental|noraebang)\b/i;
const LYRICS_TITLE_HINT_RE = /\b(lyrics?|lyric\s+video|with\s+lyrics)\b/i;
let stageRemotePaused = false;
let stageRemoteLyricsEnabled = true;
let stageRemoteHasPlayingItem = false;
let stageRemotePitchSemitones = 0;
let stageRemoteTempo = 1.0;
let stageRemoteMediaId = null;
let stageRemoteLyricsOffsetMs = 0;
let stageRemoteLyricsAuto = false;
let stageRemotePlayingItemId = null;
let stageRemoteLyricsHidden = false;
let stageRemoteLyricsRedoMediaId = null;
let stageRemoteLyricsFixMessage = '';
let stageRemoteLyricsBackgroundEnabled = true;
let stageRemoteLyricsAvailable = false;
let stageRemoteCanControl = isAdminUser;
let stageRemoteVocalsEnabled = true;
let stageRemoteVocalsVolume = Number(window.KARAOKE_STAGE_VOCALS_VOLUME_DEFAULT);
stageRemoteVocalsVolume = Number.isFinite(stageRemoteVocalsVolume)
    ? Math.max(0, Math.min(1, stageRemoteVocalsVolume))
    : 1.0;
let stageRemoteVocalsLastVolume = stageRemoteVocalsVolume > 0 ? stageRemoteVocalsVolume : 1.0;
let stageRemoteVocalsAvailable = false;
let stageRemoteCurrentTime = null;
// Now-playing progress: last stage clock report, extrapolated locally between reports.
const nowProgressClock = { time: 0, at: 0, paused: true, duration: null, lyricsStart: null };
// Only offer "Skip to lyrics" when the intro still has this many seconds left.
const SKIP_TO_LYRICS_MIN_GAP_SECONDS = 10;
// Land a little before the first line so the singer gets the stage countdown.
const SKIP_TO_LYRICS_LEAD_SECONDS = 3;
const NOW_PROGRESS_KEY_STEP_SECONDS = 5;
let nowProgressScrub = null;
let stageRemoteStageDisplays = [];
let stageRemoteLyricsPresets = [];
let stageRemoteLyricsSettingsOpen = false;
let stageRemoteLyricsApplyPending = false;
let stageRemoteLyricsAckTimer = null;
let stageRemoteLyricsPendingStageId = null;
let demucsHealth = { healthy: true, detail: t('settings.engine_unknown') };
let modalSelection = null;
let modalKaraokeEnabled = false;
let modalAlignLyricsEnabled = false;
let modalAlignLyricsAutoEnabled = false;
let modalProcessLyricsLinesEnabled = false;
let modalProcessLyricsLinesAutoEnabled = false;
let modalConfigInitializing = false;
let queueToastTimer = null;
let queuePresenceUsers = [];
let currentQueueState = [];
let stageRemoteXmasTheme = true;
let queueHistoryExpanded = false;
let queueDragState = null;
let queueDragPending = null;
let queueRenderPendingAfterDrag = false;
let queueSuppressNextClick = false;
let queueStateLoaded = false;
let refreshInterval = null;
let queueRecoveryTimeout = null;
let queueRefreshPromise = null;
let queueRefreshPending = false;

function getCookieValue(name) {
    const match = document.cookie
        .split('; ')
        .find((cookie) => cookie.startsWith(`${name}=`));
    return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : '';
}

function sanitizePresenceValue(value, maxLength = 80) {
    return String(value || '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function setCookieValue(name, value, maxAge = 31536000) {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
}

function ensureGuestId() {
    const current = sanitizePresenceValue(getCookieValue('karaoke_guest_id'));
    if (current) {
        return current;
    }
    const guestId = (window.crypto?.randomUUID?.() || `guest-${Date.now()}-${Math.random().toString(16).slice(2)}`).slice(0, 80);
    setCookieValue('karaoke_guest_id', guestId);
    return guestId;
}

function ensureQueueTabId() {
    const current = sanitizePresenceValue(sessionStorage.getItem('karaoke_queue_tab_id'));
    if (current) {
        setCookieValue('karaoke_queue_tab_id', current);
        return current;
    }
    const tabId = (window.crypto?.randomUUID?.() || `tab-${Date.now()}-${Math.random().toString(16).slice(2)}`).slice(0, 80);
    sessionStorage.setItem('karaoke_queue_tab_id', tabId);
    setCookieValue('karaoke_queue_tab_id', tabId);
    return tabId;
}

function getCurrentSingerName() {
    const labelName = sanitizePresenceValue(document.getElementById('queue-singer-name')?.textContent, 40);
    const cookieName = sanitizePresenceValue(getCookieValue('karaoke_singer'), 40);
    const datasetName = sanitizePresenceValue(mainElement?.dataset.singerName, 40);
    return cookieName || datasetName || labelName || t('common.guest');
}

function renderPresenceList() {
    if (!queuePresenceList || !queuePresenceCount) {
        return;
    }

    if (!queuePresenceUsers.length) {
        queuePresenceCount.textContent = t('queue.no_one_here');
        queuePresenceList.innerHTML = `<p class="text-sm text-on-surface-variant">${t('queue.presence_waiting')}</p>`;
        return;
    }

    queuePresenceCount.textContent = t('queue.people_here_count', { count: queuePresenceUsers.length });
    queuePresenceList.innerHTML = queuePresenceUsers.map((user) => `
        <span class="inline-flex items-center gap-2 rounded-full border border-outline-variant/20 bg-surface-container-highest px-3 py-2 text-sm font-semibold text-on-surface">
            <span class="h-2 w-2 rounded-full bg-primary"></span>
            <span>${escapeHtml(user.display_name || t('common.guest'))}</span>
            ${user.connection_count > 1 ? `<span class="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">x${user.connection_count}</span>` : ''}
        </span>
    `).join('');
}

function upsertPresenceUser(user) {
    if (!user || !user.guest_id) {
        return;
    }
    const nextUser = {
        guest_id: user.guest_id,
        display_name: sanitizePresenceValue(user.display_name, 40) || t('common.guest'),
        joined_at: user.joined_at || null,
        connection_count: Number.isFinite(Number(user.connection_count)) ? Number(user.connection_count) : 1,
    };
    const index = queuePresenceUsers.findIndex((entry) => entry.guest_id === nextUser.guest_id);
    if (index >= 0) {
        queuePresenceUsers[index] = { ...queuePresenceUsers[index], ...nextUser };
    } else {
        queuePresenceUsers.push(nextUser);
    }
    queuePresenceUsers.sort((a, b) => {
        const joinedA = String(a.joined_at || '');
        const joinedB = String(b.joined_at || '');
        if (joinedA !== joinedB) {
            return joinedA.localeCompare(joinedB);
        }
        return String(a.display_name || '').localeCompare(String(b.display_name || ''));
    });
    renderPresenceList();
}

function removePresenceUser(guestId) {
    queuePresenceUsers = queuePresenceUsers.filter((user) => user.guest_id !== guestId);
    renderPresenceList();
}

async function refreshPresenceFallback() {
    try {
        const response = await fetch(`${API_BASE}/api/queue/presence`);
        if (!response.ok) {
            throw new Error(`Presence refresh failed: ${response.status}`);
        }
        const payload = await response.json();
        queuePresenceUsers = Array.isArray(payload.users) ? payload.users : [];
        renderPresenceList();
    } catch (error) {
        logger.warn('Presence fallback refresh failed:', error);
    }
}

function showQueueToast(message) {
    if (!queueToast || !queueToastText) {
        return;
    }

    queueToastText.textContent = message;
    queueToast.classList.remove('opacity-0', 'translate-y-3');
    queueToast.classList.add('opacity-100', 'translate-y-0');

    if (queueToastTimer) {
        clearTimeout(queueToastTimer);
    }
    queueToastTimer = setTimeout(() => {
        queueToast.classList.remove('opacity-100', 'translate-y-0');
        queueToast.classList.add('opacity-0', 'translate-y-3');
    }, 2200);
}

function getTitleHints(title) {
    const normalizedTitle = String(title || '').trim();
    return {
        karaokeLike: KARAOKE_TITLE_HINT_RE.test(normalizedTitle),
        lyricsLike: LYRICS_TITLE_HINT_RE.test(normalizedTitle),
    };
}

function getModalTitleHints() {
    return getTitleHints(modalSelection?.title || '');
}

function getModalDefaults() {
    const karaokeAvailable = demucsHealth.healthy;
    const hints = getModalTitleHints();

    if (hints.karaokeLike) {
        return { karaokeEnabled: false, lyricsEnabled: false };
    }

    if (hints.lyricsLike) {
        return { karaokeEnabled: karaokeAvailable, lyricsEnabled: false };
    }

    return { karaokeEnabled: karaokeAvailable, lyricsEnabled: karaokeAvailable };
}

function normalizeWhisperxLanguageCode(value) {
    const normalized = String(value || '').trim().toLowerCase();
    return normalized === 'auto' || normalized === 'default' ? '' : normalized;
}

function inferQueueConfigLyricsFormat() {
    return lyricsManager?.getLyricsSubmissionPayload()?.lyrics_format || null;
}

function parseQueueConfigLineLength(input, fallback, maxValue) {
    const rawValue = String(input?.value ?? '').trim();
    const parsed = Number.parseInt(rawValue, 10);
    if (!Number.isFinite(parsed)) {
        return fallback;
    }
    return Math.max(1, Math.min(maxValue, parsed));
}

function queueConfigLyricsCanAlign() {
    const lyricsEnabled = Boolean(modalKaraokeEnabled && lyricsManager?.state.lyricsEnabled);
    if (!lyricsEnabled || !demucsHealth.healthy) {
        return false;
    }
    const format = inferQueueConfigLyricsFormat();
    return format !== 'json' && !LyricsManager.isWordSyncedFormat(format);
}

function syncQueueConfigAlignControls() {
    const lyricsEnabled = Boolean(modalKaraokeEnabled && lyricsManager?.state.lyricsEnabled);
    const lyricsText = lyricsManager?.getSubmissionText() || '';
    const lyricsFormat = inferQueueConfigLyricsFormat();
    const lyricsState = lyricsManager?.state.lyricsState || 'idle';
    const canAlign = queueConfigLyricsCanAlign();

    if (!lyricsEnabled || !demucsHealth.healthy || lyricsFormat === 'json' || LyricsManager.isWordSyncedFormat(lyricsFormat)) {
        if (!modalConfigInitializing) {
            modalAlignLyricsEnabled = false;
            modalAlignLyricsAutoEnabled = false;
            modalProcessLyricsLinesEnabled = false;
        }
    } else if (
        lyricsFormat === 'lrc' &&
        lyricsManager?.state.alignLyricsRequested &&
        !modalAlignLyricsAutoEnabled &&
        !modalConfigInitializing
    ) {
        // Restoring Musixmatch LRC explicitly re-enables the default WhisperX path.
        modalAlignLyricsEnabled = true;
        modalAlignLyricsAutoEnabled = true;
    } else if (modalAlignLyricsAutoEnabled && lyricsEnabled) {
        modalAlignLyricsEnabled = true;
    }

    if (queueConfigAlignToggle) {
        queueConfigAlignToggle.disabled = !canAlign;
        queueConfigAlignToggle.classList.toggle('opacity-50', !canAlign);
        queueConfigAlignToggle.classList.toggle('cursor-not-allowed', !canAlign);
        updateModalToggleAppearance(queueConfigAlignToggle, modalAlignLyricsEnabled, 'bg-primary');
    }

    if (queueConfigAlignDetail) {
        if (!lyricsEnabled) {
            queueConfigAlignDetail.textContent = t('lyrics.enable_first');
        } else if (!demucsHealth.healthy) {
            queueConfigAlignDetail.textContent = t('lyrics.align_demucs_unavailable');
        } else if (lyricsFormat === 'json') {
            queueConfigAlignDetail.textContent = t('lyrics.align_json_unsupported');
        } else if (LyricsManager.isWordSyncedFormat(lyricsFormat)) {
            queueConfigAlignDetail.textContent = t('lyrics.align_xml_skipped');
        } else if (!lyricsText) {
            queueConfigAlignDetail.textContent = t('lyrics.align_requires_text');
        } else {
            queueConfigAlignDetail.textContent = t('queue.whisperx_align_short');
        }
    }

    if (queueConfigLyricsLanguageInput) {
        queueConfigLyricsLanguageInput.disabled = !canAlign || !modalAlignLyricsEnabled;
        queueConfigLyricsLanguageInput.classList.toggle('opacity-60', queueConfigLyricsLanguageInput.disabled);
    }

    const canProcessLines = Boolean(canAlign && modalAlignLyricsEnabled);
    if (!canProcessLines && !modalConfigInitializing) {
        modalProcessLyricsLinesEnabled = false;
    } else if (canProcessLines && modalProcessLyricsLinesAutoEnabled) {
        modalProcessLyricsLinesEnabled = true;
    }

    if (queueConfigLineProcessingToggle) {
        queueConfigLineProcessingToggle.disabled = !canProcessLines;
        queueConfigLineProcessingToggle.classList.toggle('opacity-50', !canProcessLines);
        queueConfigLineProcessingToggle.classList.toggle('cursor-not-allowed', !canProcessLines);
        updateModalToggleAppearance(queueConfigLineProcessingToggle, modalProcessLyricsLinesEnabled, 'bg-secondary');
    }

    if (queueConfigLineProcessingDetail) {
        if (!lyricsEnabled) {
            queueConfigLineProcessingDetail.textContent = t('lyrics.enable_first');
        } else if (!demucsHealth.healthy) {
            queueConfigLineProcessingDetail.textContent = t('lyrics.align_demucs_unavailable');
        } else if (lyricsFormat === 'json') {
            queueConfigLineProcessingDetail.textContent = t('queue.process_lyrics_lines_json_unsupported');
        } else if (LyricsManager.isWordSyncedFormat(lyricsFormat)) {
            queueConfigLineProcessingDetail.textContent = t('lyrics.align_xml_skipped');
        } else if (!lyricsText) {
            queueConfigLineProcessingDetail.textContent = t('lyrics.align_requires_text');
        } else {
            queueConfigLineProcessingDetail.textContent = t('queue.rewrap_detail_short');
        }
    }

    if (queueConfigMaxLineLengthInput) {
        queueConfigMaxLineLengthInput.disabled = !canProcessLines || !modalProcessLyricsLinesEnabled;
    }
    if (queueConfigMaxLineLengthCjkInput) {
        queueConfigMaxLineLengthCjkInput.disabled = !canProcessLines || !modalProcessLyricsLinesEnabled;
    }
}

/**
 * Initialize lyrics manager for the queue modal
 */
function initializeLyricsManager() {
    if (lyricsManager) return;

    lyricsManager = new LyricsManager({ apiBase: API_BASE });
    lyricsUIAdapter = new LyricsUIAdapter(lyricsManager, {
        titleInput: '#queue-config-lyrics-title',
        artistInput: '#queue-config-lyrics-artist',
        textarea: '#queue-config-lyrics-textarea',
        stateLabel: '#queue-config-lyrics-state',
        providerLabel: '#queue-config-lyrics-provider',
        helpText: '#queue-config-lyrics-help',
        searchBtn: '#queue-config-lyrics-search-btn',
        uploadBtn: '#queue-config-lyrics-upload-btn',
        downgradeBtn: '#queue-config-lyrics-downgrade-btn',
        upgradeHint: '#queue-config-lyrics-upgrade-hint',
        fileInput: '#queue-config-lyrics-file',
        googleLink: '#queue-config-lyrics-google-link',
        panel: '#queue-config-lyrics-panel',
    });

    lyricsUIAdapter.initialize();
    lyricsManager.on(() => {
        syncQueueConfigModalUi();
        syncNoLyricsOptions();
    });
}

function syncNoLyricsOptions() {
    const options = document.getElementById('queue-config-no-lyrics-options');
    if (!options) return;
    const state = lyricsManager?.state;
    const noLyrics = Boolean(state?.lyricsEnabled)
        && ['not_found', 'error'].includes(state?.lyricsState)
        && !lyricsManager.getSubmissionText();
    options.classList.toggle('hidden', !noLyrics);
}

document.getElementById('queue-config-karaoke-search-btn')?.addEventListener('click', () => {
    const title = document.getElementById('queue-config-lyrics-title')?.value.trim() || modalSelection?.title || '';
    const artist = document.getElementById('queue-config-lyrics-artist')?.value.trim() || '';
    if (!title) return;
    searchInput.value = `${title} ${artist} karaoke`.replace(/\s+/g, ' ').trim();
    closeQueueConfigModal();
    performSearch();
    searchInput.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

searchResults.addEventListener('click', async (event) => {
    const optionsButton = event.target.closest('.add-options-btn');
    if (optionsButton) {
        const resultElement = optionsButton.closest('[data-result-source]');
        const addButton = resultElement?.querySelector('.add-to-queue-btn');
        if (resultElement && addButton && !addButton.disabled) {
            openQueueConfigModal(resultElement, addButton);
        }
        return;
    }

    const button = event.target.closest('.add-to-queue-btn');
    if (!button || button.disabled) return;

    const resultElement = button.closest('[data-result-source]');
    if (!resultElement) return;

    const selection = buildQueueSelection(resultElement, button);
    if (selection.source === 'local') {
        await submitQueueItem(selection, button, {
            isKaraoke: false,
            lyricsEnabled: false,
        });
        return;
    }

    await submitQueueItem(selection, button, getOneTapOptions(selection));
});

searchBtn.addEventListener('click', performSearch);
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        performSearch();
    }
});

// Auto-hide search button when typing
searchInput.addEventListener('input', (e) => {
    const hasText = e.target.value.trim().length > 0;
    searchBtn.style.opacity = hasText ? '1' : '0.7';
});

async function performSearch() {
    const query = searchInput.value.trim();
    if (!query) return;

    searchBtn.disabled = true;
    searchBtn.textContent = t('lyrics.searching');
    searchResults.innerHTML = `
        <div class="glass-card p-6 rounded-lg text-center">
            <div class="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mx-auto mb-3"></div>
            <p class="text-on-surface-variant">${t('queue.searching_local')}</p>
        </div>
    `;

    try {
        // Phase 1: Fetch local results (fast)
        let localResults = [];
        try {
            const localResponse = await fetch(`${API_BASE}/api/search/?q=${encodeURIComponent(query)}&source=local`);
            if (localResponse.ok) {
                localResults = await localResponse.json();
            }
        } catch (error) {
            logger.warn('Local search failed:', error);
            // Continue to YouTube even if local search fails
        }

        // Display local results immediately
        if (localResults.length > 0) {
            displaySearchResults(localResults);
            refreshDemucsHealth().then(() => {
                if (modalSelection) {
                    syncQueueConfigModalUi();
                }
            });
            
            // Update UI to show YouTube is searching
            const loadingDiv = document.createElement('div');
            loadingDiv.className = 'glass-card p-4 rounded-lg text-center';
            loadingDiv.innerHTML = `
                <div class="flex items-center justify-center gap-2">
                    <div class="animate-spin w-4 h-4 border border-primary border-t-transparent rounded-full"></div>
                    <p class="text-xs text-on-surface-variant">${t('queue.searching_youtube_also')}</p>
                </div>
            `;
            searchResults.appendChild(loadingDiv);
        } else {
            // No local results, show YouTube loading message
            searchResults.innerHTML = `
                <div class="glass-card p-6 rounded-lg text-center">
                    <div class="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mx-auto mb-3"></div>
                    <p class="text-on-surface-variant">${t('queue.searching_youtube')}</p>
                </div>
            `;
        }

        // Phase 2: Fetch YouTube results in background
        let youtubeResults = [];
        try {
            const youtubeResponse = await fetch(`${API_BASE}/api/search/?q=${encodeURIComponent(query)}&source=youtube`);
            if (youtubeResponse.ok) {
                youtubeResults = await youtubeResponse.json();
            }
        } catch (error) {
            logger.error('YouTube search failed:', error);
            // Show just local results if YouTube fails
            if (localResults.length > 0) {
                // Remove the loading indicator
                const loadingDiv = searchResults.querySelector('.glass-card:last-child');
                if (loadingDiv && loadingDiv.querySelector('.animate-spin')) {
                    loadingDiv.remove();
                }
                // Show error message
                const errorDiv = document.createElement('div');
                errorDiv.className = 'bg-tertiary/10 border border-tertiary/20 p-3 rounded-lg text-center';
                errorDiv.innerHTML = `
                    <p class="text-[12px] text-tertiary font-medium">${t('queue.youtube_unavailable')}</p>
                `;
                searchResults.appendChild(errorDiv);
                return;
            } else {
                // No local results and YouTube failed
                throw error;
            }
        }

        // Phase 3: Deduplicate and append YouTube results
        if (youtubeResults.length > 0) {
            // Build set of already-shown result keys
            const shownKeys = new Set();
            localResults.forEach(result => {
                const key = getResultKey(result);
                if (key) shownKeys.add(key);
            });

            // Filter out duplicates from YouTube results
            const uniqueYoutubeResults = youtubeResults.filter(result => {
                const key = getResultKey(result);
                return !key || !shownKeys.has(key);
            });

            if (uniqueYoutubeResults.length > 0) {
                // Remove the loading indicator
                const loadingDiv = searchResults.querySelector('.glass-card:last-child');
                if (loadingDiv && loadingDiv.querySelector('.animate-spin')) {
                    loadingDiv.remove();
                }

                // Append YouTube results
                const combinedResults = [...localResults, ...uniqueYoutubeResults];
                displaySearchResults(combinedResults);
            } else {
                // All YouTube results were duplicates, remove loading indicator
                const loadingDiv = searchResults.querySelector('.glass-card:last-child');
                if (loadingDiv && loadingDiv.querySelector('.animate-spin')) {
                    loadingDiv.remove();
                }
            }
        } else {
            // No YouTube results
            if (localResults.length === 0) {
                // No results from either source
                searchResults.innerHTML = `
                    <div class="text-center py-8">
                        <span class="material-symbols-outlined text-4xl text-on-surface-variant mb-3 block">search_off</span>
                        <p class="text-on-surface-variant">${t('queue.no_results')}</p>
                    </div>
                `;
            } else {
                // Just remove loading indicator for local-only display
                const loadingDiv = searchResults.querySelector('.glass-card:last-child');
                if (loadingDiv && loadingDiv.querySelector('.animate-spin')) {
                    loadingDiv.remove();
                }
            }
        }
    } catch (error) {
        searchResults.innerHTML = `
            <div class="bg-error/10 border border-error/20 p-4 rounded-lg text-center">
                <span class="material-symbols-outlined text-error text-2xl mb-2">error</span>
                <p class="text-error font-medium mb-2">${t('queue.search_failed_detail', { message: error.message })}</p>
                <button class="bg-error text-white px-4 py-2 rounded-full text-sm font-bold hover:brightness-110 active:scale-95 transition-all" onclick="performSearch()">
                    ${t('queue.retry')}
                </button>
            </div>
        `;
        console.error('Search error:', error);
    } finally {
        searchBtn.disabled = false;
        searchBtn.textContent = t('common.search');
    }
}

/**
 * Generate a unique key for deduplication based on result properties.
 * Prioritizes video_id (for YouTube links), falls back to normalized title+channel.
 */
function getResultKey(result) {
    if (result.video_id) {
        return `yt:${result.video_id}`;
    }
    if (result.media_item_id) {
        return `local:${result.media_item_id}`;
    }
    // Fallback: normalize title and channel for comparison
    const normalizedTitle = (result.title || '').toLowerCase().trim();
    const normalizedChannel = (result.channel || '').toLowerCase().trim();
    if (normalizedTitle && normalizedChannel) {
        return `title:${normalizedTitle}|${normalizedChannel}`;
    }
    return null;
}

function getYouTubeWatchUrl(videoId) {
    return videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}` : null;
}

function renderSearchResultTitle(result, sizeClass) {
    const classes = `font-bold text-on-surface truncate ${sizeClass}`.trim();
    const previewUrl = result.source !== 'local' ? getYouTubeWatchUrl(result.video_id) : null;

    if (previewUrl) {
        return `
            <a
                href="${escapeHtml(previewUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                class="block ${classes} hover:underline underline-offset-2"
            >
                ${escapeHtml(result.title)}
            </a>
        `;
    }

    return `<h4 class="${classes}">${escapeHtml(result.title)}</h4>`;
}

async function refreshDemucsHealth() {
    try {
        const response = await fetch(`${API_BASE}/api/settings/demucs-health`);
        if (!response.ok) {
            throw new Error(t('queue.demucs_health_failed'));
        }
        demucsHealth = await response.json();
    } catch (error) {
        demucsHealth = { healthy: false, detail: String(error.message || t('queue.demucs_unavailable')) };
    }
}

function updateModalToggleAppearance(toggleButton, enabled, accentClass = 'bg-primary') {
    if (!toggleButton) return;
    const knob = toggleButton.querySelector('span');
    toggleButton.setAttribute('aria-checked', enabled ? 'true' : 'false');
    toggleButton.classList.toggle(accentClass, enabled);
    toggleButton.classList.toggle('bg-surface-container-highest', !enabled);
    if (knob) {
        knob.classList.toggle('translate-x-5', enabled);
        knob.classList.toggle('bg-white', enabled);
        knob.classList.toggle('bg-on-surface-variant', !enabled);
    }
}

/** Convert yt-dlp duration strings ("4:05", "1:02:03") or numbers to whole seconds. */
function parseDurationSeconds(value) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        return Math.round(value);
    }
    if (typeof value !== 'string' || !/^\d+(:\d{1,2}){0,2}$/.test(value.trim())) {
        return null;
    }
    const seconds = value.trim().split(':').reduce((total, part) => total * 60 + Number(part), 0);
    return seconds > 0 ? seconds : null;
}

function buildQueueSelection(resultElement, triggerButton) {
    return {
        source: resultElement.dataset.resultSource || 'youtube',
        videoId: resultElement.dataset.videoId || null,
        mediaItemId: resultElement.dataset.mediaItemId || null,
        title: resultElement.dataset.title || '',
        channel: resultElement.dataset.channel || '',
        durationSeconds: Number.parseInt(resultElement.dataset.durationSeconds || '', 10) || null,
        thumbnail: resultElement.dataset.thumbnail || appUrl('/static/karaoke-icon.png'),
        triggerButton,
    };
}

function syncQueueSongTitleLink() {
    if (!queueConfigSongTitle || !modalSelection) return;

    const previewUrl = getYouTubeWatchUrl(modalSelection.videoId);
    queueConfigSongTitle.textContent = modalSelection.title || t('queue.selected_song');
    queueConfigSongTitle.title = previewUrl ? t('queue.open_youtube') : '';

    if (previewUrl) {
        queueConfigSongTitle.href = previewUrl;
        queueConfigSongTitle.classList.remove('cursor-default', 'pointer-events-none');
        queueConfigSongTitle.classList.add('cursor-pointer');
    } else {
        queueConfigSongTitle.removeAttribute('href');
        queueConfigSongTitle.removeAttribute('title');
        queueConfigSongTitle.classList.remove('cursor-pointer');
        queueConfigSongTitle.classList.add('cursor-default', 'pointer-events-none');
    }
}

function syncQueueConfirmState() {
    if (!queueConfigConfirmBtn) return;

    const lyricsState = lyricsManager?.state.lyricsState || 'idle';
    const lyricsRequired = Boolean(lyricsManager?.state.lyricsEnabled);
    const ready = !lyricsRequired
        || ['resolved', 'not_found', 'error', 'manual'].includes(lyricsState)
        || Boolean(lyricsManager?.getSubmissionText());
    const waiting = lyricsRequired && lyricsState === 'loading';
    const disabled = waiting || (lyricsRequired && !ready);

    queueConfigConfirmBtn.disabled = disabled;
    queueConfigConfirmBtn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
    queueConfigConfirmBtn.setAttribute('aria-busy', waiting ? 'true' : 'false');
    queueConfigConfirmBtn.title = waiting
        ? t('queue.lyrics_resolving')
        : lyricsRequired && !ready
            ? t('queue.resolve_before_continue')
            : t('queue.add_song_to_queue');

    queueConfigConfirmBtn.classList.toggle('bg-primary', !disabled);
    queueConfigConfirmBtn.classList.toggle('text-on-primary', !disabled);
    queueConfigConfirmBtn.classList.toggle('bg-surface-container-highest', disabled);
    queueConfigConfirmBtn.classList.toggle('text-on-surface-variant', disabled);

    queueConfigConfirmBtn.innerHTML = waiting ? QUEUE_CONFIRM_LOADING_HTML : QUEUE_CONFIRM_DEFAULT_HTML;
}

async function openQueueConfigModal(resultElement, triggerButton) {
    if (!queueConfigModal || !queueConfigConfirmBtn) {
        await submitQueueItem(buildQueueSelection(resultElement, triggerButton), triggerButton, {
            isKaraoke: false,
            lyricsEnabled: false,
        });
        return;
    }

    initializeLyricsManager();
    modalSelection = buildQueueSelection(resultElement, triggerButton);

    const defaults = getModalDefaults();
    modalKaraokeEnabled = defaults.karaokeEnabled;
    modalAlignLyricsAutoEnabled = Boolean(defaults.karaokeEnabled && defaults.lyricsEnabled);
    modalAlignLyricsEnabled = modalAlignLyricsAutoEnabled;
    modalProcessLyricsLinesAutoEnabled = modalAlignLyricsAutoEnabled;
    modalProcessLyricsLinesEnabled = modalProcessLyricsLinesAutoEnabled;
    modalConfigInitializing = true;
    lyricsManager.reset();
    lyricsManager.setMetadata(modalSelection.title || '', '', modalSelection.title || '', modalSelection.channel || '', modalSelection.durationSeconds || null);
    lyricsManager.setEnabled(defaults.lyricsEnabled);
    if (queueConfigLyricsLanguageInput) {
        queueConfigLyricsLanguageInput.value = '';
    }
    if (queueConfigMaxLineLengthInput) {
        queueConfigMaxLineLengthInput.value = '36';
    }
    if (queueConfigMaxLineLengthCjkInput) {
        queueConfigMaxLineLengthCjkInput.value = '12';
    }

    syncQueueSongTitleLink();
    if (queueConfigSongChannel) queueConfigSongChannel.textContent = modalSelection.channel || '';
    if (queueConfigSongThumb) {
        queueConfigSongThumb.src = modalSelection.thumbnail;
        queueConfigSongThumb.onerror = () => {
            queueConfigSongThumb.src = appUrl('/static/karaoke-icon.png');
        };
    }

    queueConfigConfirmBtn.disabled = false;
    queueConfigConfirmBtn.setAttribute('aria-disabled', 'false');
    queueConfigConfirmBtn.setAttribute('aria-busy', 'false');
    queueConfigConfirmBtn.title = t('queue.add_song_to_queue');
    queueConfigConfirmBtn.classList.remove('bg-secondary', 'text-white', 'bg-error', 'bg-surface-container-highest', 'text-on-surface-variant');
    queueConfigConfirmBtn.classList.add('bg-primary', 'text-on-primary');
    queueConfigConfirmBtn.innerHTML = QUEUE_CONFIRM_DEFAULT_HTML;
    queueConfigModal.classList.remove('hidden');
    queueConfigModal.classList.add('flex');
    document.body.classList.add('overflow-hidden');

    syncQueueConfigModalUi();
    modalConfigInitializing = false;
    window.setTimeout(() => {
        if (!modalSelection || !modalKaraokeEnabled || !lyricsManager?.state.lyricsEnabled) {
            return;
        }
        if (modalAlignLyricsAutoEnabled) {
            modalAlignLyricsEnabled = true;
            syncQueueConfigAlignControls();
        }
    }, 0);

    if (lyricsManager.state.lyricsEnabled && modalKaraokeEnabled && lyricsManager.shouldAutoResolve()) {
        lyricsManager.resolve('auto').catch((error) => {
            console.error('Lyrics auto-resolve failed:', error);
        });
    }

    refreshDemucsHealth().then(() => {
        if (modalSelection) {
            syncQueueConfigModalUi();
        }
    });
}

function closeQueueConfigModal() {
    if (!queueConfigModal) return;
    if (lyricsManager) {
        lyricsManager.reset();
    }
    if (queueConfigLyricsLanguageInput) {
        queueConfigLyricsLanguageInput.value = '';
        queueConfigLyricsLanguageInput.disabled = false;
    }
    if (queueConfigMaxLineLengthInput) {
        queueConfigMaxLineLengthInput.value = '36';
        queueConfigMaxLineLengthInput.disabled = false;
    }
    if (queueConfigMaxLineLengthCjkInput) {
        queueConfigMaxLineLengthCjkInput.value = '12';
        queueConfigMaxLineLengthCjkInput.disabled = false;
    }
    queueConfigModal.classList.add('hidden');
    queueConfigModal.classList.remove('flex');
    document.body.classList.remove('overflow-hidden');
    modalSelection = null;
    modalKaraokeEnabled = false;
    modalAlignLyricsEnabled = false;
    modalAlignLyricsAutoEnabled = false;
    modalProcessLyricsLinesEnabled = false;
    modalProcessLyricsLinesAutoEnabled = false;
    modalConfigInitializing = false;
}

function renderAddButtons(result) {
    const addButton = `<button class="add-to-queue-btn inline-flex min-h-10 items-center gap-1 rounded-full bg-primary px-4 text-sm font-black text-on-primary transition-all hover:brightness-110 active:scale-95 shrink-0" type="button"><span class="material-symbols-outlined text-base">add</span>${escapeHtml(t('queue.add'))}</button>`;
    if (!isAdminUser || result.source === 'local') {
        return addButton;
    }
    const optionsLabel = escapeHtml(t('queue.add_options'));
    return `<div class="flex shrink-0 items-center gap-1">
        ${addButton}
        <button class="add-options-btn inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface-container-highest text-on-surface-variant transition-colors hover:text-primary" type="button" aria-label="${optionsLabel}" title="${optionsLabel}"><span class="material-symbols-outlined text-lg">more_horiz</span></button>
    </div>`;
}

function getOneTapOptions(selection) {
    const hints = getTitleHints(selection?.title || '');
    const isKaraoke = Boolean(demucsHealth.healthy && !hints.karaokeLike);
    return { isKaraoke, lyricsEnabled: false, autoLyrics: isKaraoke && !hints.lyricsLike };
}

function displaySearchResults(results) {
    if (results.length === 0) {
        searchResults.innerHTML = `
            <div class="text-center py-8">
                <span class="material-symbols-outlined text-4xl text-on-surface-variant mb-3 block">search_off</span>
                <p class="text-on-surface-variant">${t('queue.no_results')}</p>
            </div>
        `;
        return;
    }

    searchResults.innerHTML = results.map(result => {
        const isDownloaded = result.source === 'local' || result.downloaded;
        const source = escapeHtml(result.source || 'youtube');
        const videoId = escapeHtml(result.video_id || '');
        const mediaItemId = result.media_item_id ?? '';
        const title = escapeHtml(result.title || '');
        const channel = escapeHtml(result.channel || '');
        const durationSeconds = parseDurationSeconds(result.duration);
        const thumbnail = escapeHtml(appUrl(result.thumbnail || '/static/karaoke-icon.png'));

        if (isDownloaded) {
            return `
                <div
                    class="bg-surface-container-lowest hover:bg-surface-container-low p-3 rounded-lg transition-all border border-outline-variant/10"
                    data-result-source="${source}"
                    data-video-id="${videoId}"
                    data-media-item-id="${mediaItemId}"
                    data-title="${title}"
                    data-channel="${channel}"
                    data-duration-seconds="${durationSeconds ?? ''}"
                    data-thumbnail="${thumbnail}"
                >
                    <div class="flex items-center gap-3">
                        <div class="relative w-12 h-12 rounded-md overflow-hidden shrink-0">
                            <img src="${thumbnail}" alt="${title}" class="w-full h-full object-cover" onerror="this.parentElement.innerHTML='<div class=\\'w-full h-full bg-surface-container-highest flex items-center justify-center\\'><span class=\\'material-symbols-outlined text-on-surface-variant\\'>music_note</span></div>'">
                        </div>
                        <div class="flex-1 min-w-0">
                            ${renderSearchResultTitle(result, 'text-xs')}
                            <p class="text-[11px] text-on-surface-variant truncate">${channel}</p>
                            <div class="mt-1 flex items-center gap-1.5">
                                ${result.source === 'local' ? `
                                    <div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20">
                                        <span class="material-symbols-outlined text-[9px] text-primary">library_music</span>
                                        <span class="text-[7px] font-bold uppercase tracking-tighter text-primary">Local</span>
                                    </div>
                                ` : ''}
                                <div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-secondary/10 border border-secondary/20">
                                    <span class="material-symbols-outlined text-[9px] text-secondary">download_done</span>
                                    <span class="text-[7px] font-bold uppercase tracking-tighter text-secondary">${t('common.ready')}</span>
                                </div>
                            </div>
                        </div>
                        ${renderAddButtons(result)}
                    </div>
                </div>
            `;
        }

        return `
            <div
                class="bg-surface-container-low hover:bg-surface-container p-4 rounded-lg transition-all"
                data-result-source="${source}"
                data-video-id="${videoId}"
                data-media-item-id="${mediaItemId}"
                data-title="${title}"
                data-channel="${channel}"
                data-duration-seconds="${durationSeconds ?? ''}"
                data-thumbnail="${thumbnail}"
            >
                <div class="flex items-center gap-4">
                    <div class="relative w-20 h-14 rounded-md overflow-hidden shrink-0">
                        <img src="${thumbnail}" alt="${title}" class="w-full h-full object-cover" onerror="this.parentElement.innerHTML='<div class=\\'w-full h-full bg-surface-container-highest flex items-center justify-center\\'><span class=\\'material-symbols-outlined text-on-surface-variant\\'>music_note</span></div>'">
                    </div>
                    <div class="flex-1 min-w-0">
                        ${renderSearchResultTitle(result, 'text-sm')}
                        <p class="text-xs text-on-surface-variant truncate">${channel}</p>
                        ${result.duration ? `<p class="text-xs text-on-surface-variant/60">${escapeHtml(result.duration)}</p>` : ''}
                    </div>
                    ${renderAddButtons(result)}
                </div>
            </div>
        `;
    }).join('');
}

async function addToQueueFromModal(selection, buttonElement) {
    return submitQueueItem(selection, buttonElement, {
        isKaraoke: modalKaraokeEnabled,
        lyricsEnabled: Boolean(lyricsManager?.state.lyricsEnabled),
    });
}

function syncQueueConfigModalUi() {
    const karaokeAvailable = demucsHealth.healthy;
    const titleHints = getModalTitleHints();
    if (!karaokeAvailable) {
        modalKaraokeEnabled = false;
    }

    if (queueConfigKaraokeToggle) {
        queueConfigKaraokeToggle.disabled = !karaokeAvailable;
        queueConfigKaraokeToggle.classList.toggle('opacity-50', !karaokeAvailable);
        queueConfigKaraokeToggle.classList.toggle('cursor-not-allowed', !karaokeAvailable);
    }
    if (queueConfigKaraokeStatus) {
        queueConfigKaraokeStatus.classList.toggle('hidden', karaokeAvailable);
    }
    if (queueConfigKaraokeDetail) {
        if (!karaokeAvailable) {
            queueConfigKaraokeDetail.textContent = t('queue.demucs_offline', { detail: demucsHealth.detail });
        } else if (titleHints.karaokeLike) {
            queueConfigKaraokeDetail.textContent = t('queue.karaoke_already_short');
        } else {
            queueConfigKaraokeDetail.textContent = t('queue.karaoke_detail_short');
        }
    }

    updateModalToggleAppearance(queueConfigKaraokeToggle, modalKaraokeEnabled, 'bg-tertiary');

    const lyricsEnabled = modalKaraokeEnabled;
    if (!lyricsEnabled && lyricsManager?.state.lyricsEnabled) {
        lyricsManager.setEnabled(false);
    }

    if (queueConfigLyricsToggle) {
        queueConfigLyricsToggle.disabled = !lyricsEnabled;
        queueConfigLyricsToggle.classList.toggle('opacity-50', !lyricsEnabled);
        queueConfigLyricsToggle.classList.toggle('cursor-not-allowed', !lyricsEnabled);
    }
    
    if (lyricsManager) {
        updateModalToggleAppearance(queueConfigLyricsToggle, lyricsManager.state.lyricsEnabled, 'bg-secondary');
    }

    if (queueConfigLyricsDetail) {
        if (titleHints.lyricsLike) {
            queueConfigLyricsDetail.textContent = t('queue.lyrics_already_short');
        } else {
            queueConfigLyricsDetail.textContent = t('queue.lyrics_detail_short');
        }
    }
    syncQueueConfigAlignControls();

    syncQueueConfirmState();
    if (modalAlignLyricsAutoEnabled && modalKaraokeEnabled && lyricsManager?.state.lyricsEnabled) {
        window.requestAnimationFrame(() => {
            if (!modalSelection || !modalAlignLyricsAutoEnabled || !modalKaraokeEnabled || !lyricsManager?.state.lyricsEnabled) {
                return;
            }
            modalAlignLyricsEnabled = true;
            syncQueueConfigAlignControls();
            syncQueueConfirmState();
        });
    }
}

async function submitQueueItem(selection, buttonElement, options = {}) {
    const source = selection?.source || 'youtube';
    const videoId = selection?.videoId || null;
    const mediaItemId = selection?.mediaItemId || null;
    const isKaraoke = Boolean(options.isKaraoke);
    const lyricsEnabled = Boolean(options.lyricsEnabled && isKaraoke && lyricsManager);
    
    // Get title/artist from manager if available, otherwise fall back to selection
    const title = lyricsEnabled && lyricsManager.state.title 
        ? lyricsManager.state.title 
        : (selection?.title || '');
    const artist = lyricsEnabled && lyricsManager.state.artist 
        ? lyricsManager.state.artist 
        : (selection?.channel || '');
    
    const lyricsText = lyricsEnabled ? lyricsManager.getSubmissionText() : '';
    const lyricsFormat = lyricsText ? inferQueueConfigLyricsFormat() : null;
    const alignLyrics = Boolean(lyricsEnabled && modalAlignLyricsEnabled && lyricsText && lyricsFormat !== 'json' && !LyricsManager.isWordSyncedFormat(lyricsFormat));
    const processLyricsLines = Boolean(alignLyrics && modalProcessLyricsLinesEnabled);
    const whisperxAlignLanguageOverride = alignLyrics
        ? normalizeWhisperxLanguageCode(queueConfigLyricsLanguageInput?.value)
        : '';
    const maxLineLength = processLyricsLines
        ? parseQueueConfigLineLength(queueConfigMaxLineLengthInput, 36, 200)
        : null;
    const maxLineLengthCjk = processLyricsLines
        ? parseQueueConfigLineLength(queueConfigMaxLineLengthCjkInput, 12, 100)
        : null;
    const button = buttonElement || queueConfigConfirmBtn;
    if (!button) {
        throw new Error('Missing add-to-queue trigger button');
    }

    if (isKaraoke && !demucsHealth.healthy) {
        alert(t('queue.karaoke_unavailable', { detail: demucsHealth.detail }));
        return;
    }

    const originalButtonHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin">sync</span>';

    try {
        const payload = {
            title: title,
            artist: artist,
            is_karaoke: isKaraoke,
        };
        if (isKaraoke && lyricsEnabled && lyricsText) {
            payload.lyrics_text = lyricsText;
            payload.lyrics_format = lyricsFormat;
            payload.align_lyrics = alignLyrics;
            payload.process_lyrics_lines = processLyricsLines;
            if (processLyricsLines) {
                payload.max_line_length = maxLineLength;
                payload.max_line_length_cjk = maxLineLengthCjk;
            }
            if (whisperxAlignLanguageOverride) {
                payload.whisperx_align_language_override = whisperxAlignLanguageOverride;
            }
        }
        if (source === 'local' && mediaItemId) {
            payload.media_item_id = Number(mediaItemId);
        } else if (videoId) {
            payload.youtube_id = videoId;
        } else {
            throw new Error('Missing media source identifier');
        }
        if (options.autoLyrics && isKaraoke && !payload.lyrics_text) {
            payload.auto_lyrics = true;
            if (selection?.durationSeconds) {
                payload.duration_seconds = selection.durationSeconds;
            }
        }

        const response = await fetch(`${API_BASE}/api/queue/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (response.status === 409) {
            const error = await response.json().catch(() => ({}));
            showQueueToast(error.detail || t('media.queue_failed'));
            button.innerHTML = originalButtonHtml;
            button.disabled = false;
            closeQueueConfigModal();
            return;
        }
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || t('media.queue_failed'));
        }

        const item = await response.json();

        // Trigger processing
        try {
            await fetch(`${API_BASE}/api/queue/${item.id}/process`, {
                method: 'POST',
            });
        } catch (processError) {
            console.warn('Processing trigger failed (will be retried):', processError);
        }

        button.innerHTML = '<span class="material-symbols-outlined text-sm">check</span>';
        button.classList.remove('bg-primary', 'text-on-primary');
        button.classList.add('bg-secondary', 'text-white');
        showQueueToast(t('queue.added_toast', { title: item.title || title }));

        setTimeout(() => {
            // Clear search results after successful add
            searchInput.value = '';
            searchResults.innerHTML = '';
            closeQueueConfigModal();
        }, 1000);
    } catch (error) {
        button.innerHTML = '<span class="material-symbols-outlined text-sm">error</span>';
        button.classList.remove('bg-primary', 'text-on-primary');
        button.classList.add('bg-error', 'text-white');
        console.error('Add to queue error:', error);
        
        // Show error message
        alert(t('queue.add_failed_detail', { message: error.message }));
        
        // Reset button after 2 seconds
        setTimeout(() => {
            button.innerHTML = originalButtonHtml;
            button.disabled = false;
            button.classList.remove('bg-error', 'text-white');
            button.classList.add('bg-primary', 'text-on-primary');
        }, 2000);
    }
}

if (queueConfigKaraokeToggle) {
    queueConfigKaraokeToggle.addEventListener('click', () => {
        if (queueConfigKaraokeToggle.disabled) return;
        modalKaraokeEnabled = !modalKaraokeEnabled;
        if (!modalKaraokeEnabled) {
            modalAlignLyricsEnabled = false;
            modalAlignLyricsAutoEnabled = false;
        } else if (lyricsManager?.state.lyricsEnabled) {
            modalAlignLyricsEnabled = true;
            modalAlignLyricsAutoEnabled = true;
        }
        if (modalKaraokeEnabled && getModalTitleHints().karaokeLike) {
            showQueueToast(t('queue.karaoke_already'));
        }
        syncQueueConfigModalUi();
    });
}

if (queueConfigAlignToggle) {
    queueConfigAlignToggle.addEventListener('click', () => {
        if (queueConfigAlignToggle.disabled || !lyricsManager) return;
        modalAlignLyricsEnabled = !modalAlignLyricsEnabled;
        modalAlignLyricsAutoEnabled = modalAlignLyricsEnabled;
        if (!modalAlignLyricsEnabled) {
            modalProcessLyricsLinesEnabled = false;
        }
        lyricsManager.setAlignLyricsRequested(modalAlignLyricsEnabled);
        syncQueueConfigModalUi();
    });
}

if (queueConfigLineProcessingToggle) {
    queueConfigLineProcessingToggle.addEventListener('click', () => {
        if (queueConfigLineProcessingToggle.disabled || !lyricsManager) return;
        modalProcessLyricsLinesEnabled = !modalProcessLyricsLinesEnabled;
        modalProcessLyricsLinesAutoEnabled = false;
        syncQueueConfigModalUi();
    });
}

if (queueConfigLyricsToggle) {
    queueConfigLyricsToggle.addEventListener('click', () => {
        if (queueConfigLyricsToggle.disabled || !lyricsManager) return;
        const newEnabled = !lyricsManager.state.lyricsEnabled;
        if (newEnabled && modalSelection) {
            lyricsManager.setMetadata(modalSelection.title || '', '', modalSelection.title || '', modalSelection.channel || '', modalSelection.durationSeconds || null);
        }
        lyricsManager.setEnabled(newEnabled);
        modalAlignLyricsEnabled = Boolean(newEnabled);
        modalAlignLyricsAutoEnabled = Boolean(newEnabled);
        modalProcessLyricsLinesAutoEnabled = Boolean(newEnabled);
        modalProcessLyricsLinesEnabled = modalProcessLyricsLinesAutoEnabled;

        if (newEnabled) {
            if (getModalTitleHints().lyricsLike) {
                showQueueToast(t('queue.lyrics_already'));
            }
            if (lyricsManager.shouldAutoResolve()) {
                lyricsManager.resolve('auto');
            }
        }

        syncQueueConfigModalUi();
    });
}

if (queueConfigConfirmBtn) {
    queueConfigConfirmBtn.addEventListener('click', async () => {
        if (!modalSelection) return;
        await addToQueueFromModal(modalSelection, queueConfigConfirmBtn);
    });
}

if (queueConfigCloseBtn) {
    queueConfigCloseBtn.addEventListener('click', closeQueueConfigModal);
}

if (queueConfigCancelBtn) {
    queueConfigCancelBtn.addEventListener('click', closeQueueConfigModal);
}

if (queueConfigModalBackdrop) {
    queueConfigModalBackdrop.addEventListener('click', closeQueueConfigModal);
}

queueList?.addEventListener('click', handleQueueItemCardClick);

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && queueConfigModal && !queueConfigModal.classList.contains('hidden')) {
        closeQueueConfigModal();
    }
});

async function refreshQueue(force = false) {
    // Don't refresh if user is actively searching or typing
    if (!force && (document.activeElement === searchInput || 
        searchInput.value.trim().length > 0 || 
        searchResults.children.length > 0)) {
        return;
    }

    if (queueRefreshPromise) {
        queueRefreshPending = queueRefreshPending || force;
        return queueRefreshPromise;
    }

    queueRefreshPromise = (async () => {
        try {
            const response = await fetch(`${API_BASE}/api/queue/`);
            if (!response.ok) {
                throw new Error(`Queue refresh failed: ${response.status}`);
            }
            const serverQueue = await response.json();
            applyQueueState(serverQueue);
        } catch (error) {
            console.error('Refresh queue error:', error);
        } finally {
            queueRefreshPromise = null;
            if (queueRefreshPending) {
                queueRefreshPending = false;
                window.setTimeout(() => {
                    refreshQueue(true);
                }, 0);
            }
        }
    })();

    return queueRefreshPromise;
}

function updateQueueDisplay(queue) {
    const queueList = document.getElementById('queue-list');
    if (!queueList) return;
    if (queue.length === 0) {
        queueList.innerHTML = `
            <div class="text-center py-12">
                <div class="w-20 h-20 mx-auto mb-4 rounded-full bg-surface-container flex items-center justify-center">
                    <span class="material-symbols-outlined text-4xl text-on-surface-variant">queue_music</span>
                </div>
                <p class="text-on-surface-variant text-lg font-medium">${t('queue.empty')}</p>
                <p class="text-on-surface-variant/60 text-sm">${t('queue.add_started')}</p>
            </div>`;
        return;
    }

    if (queueDragState) {
        queueRenderPendingAfterDrag = true;
        return;
    }
    cancelQueueDragPending();

    const layout = getQueueLayout(queue);
    const hint = canEditQueue && layout.upcoming.length > 1
        ? `<p class="px-1 text-[11px] text-on-surface-variant/70">${escapeHtml(t('queue.tap_hold_hint'))}</p>`
        : '';
    queueList.innerHTML = `
        ${layout.playing.map((item) => renderQueueStageItem(item, layout)).join('')}
        ${layout.upcoming.length || layout.failed.length ? `<p class="queue-section-label">${escapeHtml(t('queue.up_next'))}</p>${hint}` : ''}
        ${layout.upcoming.map((item) => renderQueueStageItem(item, layout)).join('')}
        ${layout.failed.map((item) => renderQueueStageItem(item, layout)).join('')}`;
    window.KaraokeTaskProgress?.sync(queueList);
    updateNowProgressUi();
}

// Upcoming songs keep queue order; failed ones are shown last since they can't play.
// "Next" marks the first ready song, because skip promotes the next ready song.
function getQueueLayout(queue) {
    const playing = queue.filter((item) => item.status === 'playing');
    const movable = queue.filter((item) => item.status !== 'playing');
    const upcoming = movable.filter((item) => item.status !== 'failed');
    const failed = movable.filter((item) => item.status === 'failed');
    const nextReady = upcoming.find((item) => item.status === 'ready');
    return {
        playing,
        movable,
        upcoming,
        failed,
        nextReadyId: nextReady ? String(nextReady.id) : null,
        upcomingIndexById: new Map(upcoming.map((item, index) => [String(item.id), index])),
    };
}

function renderQueueStageItem(item, layout) {
    const isPlaying = item.status === 'playing';
    const isFailed = item.status === 'failed';
    const isProcessing = ['downloading', 'processing'].includes(item.status);
    const thumbnail = escapeHtml(appUrl(item.thumbnail || '/static/karaoke-icon.png'));
    const upcomingIndex = layout.upcomingIndexById.get(String(item.id));
    const canReorder = canEditQueue && !isPlaying && !isFailed;
    const moveControls = canReorder ? `
        <div class="queue-move-controls">
            <button id="queue-move-up-${item.id}" class="queue-move-button" onclick="moveSongStep('${item.id}', -1)" ${upcomingIndex === 0 ? 'disabled' : ''} title="${escapeHtml(t('queue.move_up'))}" aria-label="${escapeHtml(t('queue.move_up'))}"><span class="material-symbols-outlined text-[16px]">keyboard_arrow_up</span></button>
            <button id="queue-move-down-${item.id}" class="queue-move-button" onclick="moveSongStep('${item.id}', 1)" ${upcomingIndex === layout.upcoming.length - 1 ? 'disabled' : ''} title="${escapeHtml(t('queue.move_down'))}" aria-label="${escapeHtml(t('queue.move_down'))}"><span class="material-symbols-outlined text-[16px]">keyboard_arrow_down</span></button>
        </div>` : '';
    let statusHtml = '';
    if (isProcessing) {
        statusHtml = renderQueueProgressBlock(item);
    } else if (!isPlaying && item.status !== 'ready') {
        statusHtml = renderQueueStatusChip(item);
    } else if (String(item.id) === layout.nextReadyId) {
        statusHtml = `<span class="queue-status-chip queue-status-next"><span class="material-symbols-outlined text-[13px]">skip_next</span>${escapeHtml(t('queue.next_chip'))}</span>`;
    }
    const isMine = isMyQueueItem(item);
    const lyricsLinkHtml = isPlaying ? `
                <a href="${escapeHtml(appUrl('/queue/lyrics'))}" class="mt-2 inline-flex min-h-10 items-center gap-1 rounded-full bg-primary/15 px-3 text-xs font-bold text-primary transition-all active:scale-95"><span class="material-symbols-outlined text-base">lyrics</span>${escapeHtml(t('queue.lyrics_on_phone'))}</a>` : '';
    const progressHtml = isPlaying ? renderNowProgressHtml() : '';
    const isTappable = getQueueItemActions(item, layout).length > 0;
    return `
        <article class="queue-item queue-stage-item ${isPlaying ? 'queue-stage-item-playing' : ''} ${isMine ? 'is-mine' : ''} ${isFailed ? 'opacity-70' : ''} ${isTappable ? 'cursor-pointer' : ''}" data-id="${item.id}" data-media-id="${item.media_id ?? ''}" data-task-id="${item.task_id ?? ''}" data-status="${item.status}" data-draggable="${canReorder ? 'true' : 'false'}" data-processing-progress="${item.processing_progress ?? ''}" data-processing-label="${escapeHtml(item.processing_label || '')}">
            ${moveControls}
            <div class="queue-cover ${isPlaying ? 'queue-cover-playing' : ''}"><img src="${thumbnail}" alt="" draggable="false" class="pointer-events-none h-full w-full object-cover" onerror="this.parentElement.innerHTML='<span class=\\'material-symbols-outlined text-2xl text-on-surface-variant\\'>music_note</span>'"></div>
            <div class="min-w-0 flex-1">
                <div class="flex min-w-0 items-center gap-2">
                    ${isPlaying ? '<span class="queue-playing-equalizer" aria-label="' + escapeHtml(t('queue.playing')) + '"><span></span><span></span><span></span></span>' : ''}
                    <h4 class="truncate font-headline text-base font-bold text-on-surface sm:text-lg">${escapeHtml(item.title)}</h4>
                    ${isPlaying ? `<span class="queue-status-chip queue-status-playing">${escapeHtml(t('queue.playing'))}</span>` : ''}
                </div>
                ${isMine ? `<p class="mt-1"><span class="queue-mine-chip">${escapeHtml(t('queue.you'))}</span></p>` : item.requested_by_name ? `<p class="mt-0.5 truncate text-sm text-on-surface-variant">${escapeHtml(item.requested_by_name)}</p>` : item.artist ? `<p class="mt-0.5 truncate text-sm text-on-surface-variant">${escapeHtml(item.artist)}</p>` : ''}
                ${progressHtml}${statusHtml}${lyricsLinkHtml}
            </div>
        </article>`;
}

function getQueueItemActions(item, layout) {
    const actions = [];
    const isPlaying = item.status === 'playing';
    const upcomingIndex = layout.upcomingIndexById.get(String(item.id));
    const isUpcoming = upcomingIndex !== undefined;
    if (isPlaying) {
        actions.push({ icon: 'lyrics', label: t('queue.lyrics_on_phone'), href: appUrl('/queue/lyrics'), primary: true });
    }
    if (canEditQueue && isUpcoming) {
        if (item.status === 'ready') {
            actions.push({ icon: 'play_arrow', label: t('stage.play_now'), primary: true, run: (button) => playQueueItemNow(item.id, button) });
        }
        if (upcomingIndex > 0) {
            actions.push({ icon: 'vertical_align_top', label: t('queue.play_next'), run: () => moveSong(item.id, 'top') });
        }
        if (upcomingIndex < layout.upcoming.length - 1) {
            actions.push({ icon: 'vertical_align_bottom', label: t('queue.move_to_end'), run: () => moveSong(item.id, 'bottom') });
        }
    }
    if (item.can_retry_task) {
        actions.push({ icon: 'refresh', label: t('common.retry'), primary: !actions.some((action) => action.primary), run: (button) => retryTask(item.task_id, button) });
    }
    if (item.can_cancel_task) {
        actions.push({ icon: 'close', label: t('queue.cancel_task'), danger: true, run: (button) => cancelTask(item.task_id, button) });
    } else if (item.can_remove && !isPlaying) {
        actions.push({ icon: 'delete', label: t('queue.remove'), danger: true, run: () => removeSong(item.id) });
    }
    if (isAdminUser) {
        const mediaId = Number(item.media_id);
        const taskId = Number(item.task_id);
        if (['ready', 'completed', 'playing'].includes(item.status) && Number.isFinite(mediaId) && mediaId > 0) {
            actions.push({ icon: 'info', label: t('common.details'), run: () => openQueueMediaItem(mediaId) });
        } else if (Number.isFinite(taskId) && taskId > 0) {
            actions.push({ icon: 'info', label: t('common.details'), run: () => openQueueTaskInMedia(taskId) });
        }
    }
    return actions;
}

const queueItemSheet = document.getElementById('queue-item-sheet');
let queueItemSheetActions = [];

function openQueueItemSheet(title, subtitle, actions) {
    if (!queueItemSheet || !actions.length) {
        return;
    }
    queueItemSheetActions = actions;
    document.getElementById('queue-item-sheet-title').textContent = title || '';
    document.getElementById('queue-item-sheet-subtitle').textContent = subtitle || '';
    document.getElementById('queue-item-sheet-actions').innerHTML = actions.map((action, index) => {
        const tone = action.primary ? 'queue-sheet-action-primary' : action.danger ? 'queue-sheet-action-danger' : '';
        const body = `<span class="material-symbols-outlined">${action.icon}</span><span>${escapeHtml(action.label)}</span>`;
        return action.href
            ? `<a class="queue-sheet-action ${tone}" href="${escapeHtml(action.href)}">${body}</a>`
            : `<button type="button" class="queue-sheet-action ${tone}" data-sheet-action="${index}">${body}</button>`;
    }).join('');
    queueItemSheet.classList.remove('hidden');
    queueItemSheet.classList.add('flex');
}

function closeQueueItemSheet() {
    if (!queueItemSheet) {
        return;
    }
    queueItemSheet.classList.add('hidden');
    queueItemSheet.classList.remove('flex');
    queueItemSheetActions = [];
}

document.getElementById('queue-item-sheet-actions')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-sheet-action]');
    const action = button ? queueItemSheetActions[Number(button.dataset.sheetAction)] : null;
    if (!action?.run) {
        return;
    }
    button.disabled = true;
    try {
        await action.run(button);
    } finally {
        closeQueueItemSheet();
    }
});
document.getElementById('queue-item-sheet-backdrop')?.addEventListener('click', closeQueueItemSheet);
document.getElementById('queue-item-sheet-cancel')?.addEventListener('click', closeQueueItemSheet);
window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && queueItemSheet && !queueItemSheet.classList.contains('hidden')) {
        closeQueueItemSheet();
    }
});

function openQueueTaskInMedia(taskId) {
    const numericTaskId = Number(taskId);
    if (!Number.isFinite(numericTaskId) || numericTaskId <= 0) {
        return;
    }
    const targetUrl = new URL(appUrl('/media'), window.location.origin);
    targetUrl.searchParams.set('task_id', String(numericTaskId));
    targetUrl.hash = 'media-task-panel';
    window.location.assign(targetUrl.toString());
}

function openQueueMediaItem(mediaId) {
    const numericMediaId = Number(mediaId);
    if (!Number.isFinite(numericMediaId) || numericMediaId <= 0) {
        return;
    }
    const targetUrl = new URL(appUrl('/media'), window.location.origin);
    targetUrl.searchParams.set('media_id', String(numericMediaId));
    window.location.assign(targetUrl.toString());
}

function handleQueueItemCardClick(event) {
    if (!queueList) {
        return;
    }
    if (queueSuppressNextClick) {
        queueSuppressNextClick = false;
        return;
    }
    const queueItem = event.target.closest('.queue-item');
    if (!queueItem || !queueList.contains(queueItem)) {
        return;
    }
    if (event.target.closest('button, a, input, select, textarea, label, [role="button"], [role="slider"]')) {
        return;
    }
    const item = currentQueueState.find((candidate) => String(candidate.id) === queueItem.dataset.id);
    if (!item) {
        return;
    }
    const subtitle = item.requested_by_name || item.artist || '';
    openQueueItemSheet(item.title, subtitle, getQueueItemActions(item, getQueueLayout(currentQueueState)));
}

// Long-press a row to drag it; a quick swipe still scrolls the page.
const QUEUE_DRAG_HOLD_MS = 350;
const QUEUE_DRAG_SLOP_PX = 8;

function cancelQueueDragPending() {
    if (queueDragPending) {
        clearTimeout(queueDragPending.timer);
        queueDragPending = null;
    }
}

function handleQueueDragPointerDown(event) {
    if (!canEditQueue || queueDragState || (event.pointerType === 'mouse' && event.button !== 0)) {
        return;
    }
    const row = event.target.closest('.queue-stage-item[data-draggable="true"]');
    if (!row || event.target.closest('button, a')) {
        return;
    }
    cancelQueueDragPending();
    const pending = { row, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY };
    pending.timer = setTimeout(() => {
        if (queueDragPending === pending) {
            queueDragPending = null;
            startQueueDrag(pending);
        }
    }, QUEUE_DRAG_HOLD_MS);
    queueDragPending = pending;
}

function startQueueDrag(pending) {
    const { row, startY } = pending;
    if (!row.isConnected) {
        return;
    }
    const rect = row.getBoundingClientRect();
    queueDragState = {
        row,
        pointerId: pending.pointerId,
        grabOffset: startY - rect.top,
        originalNextId: nextDraggableRow(row)?.dataset.id ?? null,
        lastY: startY,
    };
    try {
        row.setPointerCapture?.(pending.pointerId);
    } catch (_) {
        // Pointer may already be gone.
    }
    row.classList.add('is-dragging');
    navigator.vibrate?.(15);
    queueSuppressNextClick = true;
}

function draggableRows() {
    return Array.from(queueList?.querySelectorAll('.queue-stage-item[data-draggable="true"]') || []);
}

function nextDraggableRow(row) {
    const rows = draggableRows();
    return rows[rows.indexOf(row) + 1] || null;
}

function previousDraggableRow(row) {
    const rows = draggableRows();
    return rows[rows.indexOf(row) - 1] || null;
}

function positionDraggedRow(clientY) {
    const { row, grabOffset } = queueDragState;
    row.style.transform = '';
    let previous = previousDraggableRow(row);
    while (previous) {
        const rect = previous.getBoundingClientRect();
        if (clientY - grabOffset >= rect.top + rect.height / 2) break;
        previous.before(row);
        previous = previousDraggableRow(row);
    }
    let next = nextDraggableRow(row);
    while (next) {
        const rect = next.getBoundingClientRect();
        const rowHeight = row.getBoundingClientRect().height;
        if (clientY - grabOffset + rowHeight <= rect.top + rect.height / 2) break;
        next.after(row);
        next = nextDraggableRow(row);
    }
    const naturalTop = row.getBoundingClientRect().top;
    row.style.transform = `translateY(${clientY - grabOffset - naturalTop}px)`;
}

function handleQueueDragPointerMove(event) {
    if (queueDragPending && event.pointerId === queueDragPending.pointerId) {
        const moved = Math.hypot(event.clientX - queueDragPending.startX, event.clientY - queueDragPending.startY);
        if (moved > QUEUE_DRAG_SLOP_PX) {
            cancelQueueDragPending();
        }
        return;
    }
    if (!queueDragState || event.pointerId !== queueDragState.pointerId) {
        return;
    }
    event.preventDefault();
    queueDragState.lastY = event.clientY;
    positionDraggedRow(event.clientY);
    const edge = 72;
    if (event.clientY < edge) {
        window.scrollBy(0, -12);
    } else if (event.clientY > window.innerHeight - edge) {
        window.scrollBy(0, 12);
    }
}

async function finishQueueDrag(event) {
    if (queueDragPending && event.pointerId === queueDragPending.pointerId) {
        cancelQueueDragPending();
        return;
    }
    if (!queueDragState || event.pointerId !== queueDragState.pointerId) {
        return;
    }
    const { row, originalNextId } = queueDragState;
    row.classList.remove('is-dragging');
    row.style.transform = '';
    const next = nextDraggableRow(row);
    const previous = previousDraggableRow(row);
    const changed = (next?.dataset.id ?? null) !== originalNextId;
    queueDragState = null;
    // Clear the click guard after this event loop turn in case no click follows (touch cancel).
    setTimeout(() => { queueSuppressNextClick = false; }, 400);

    if (changed && event.type !== 'pointercancel') {
        const others = currentQueueState.filter((item) => item.status !== 'playing' && String(item.id) !== row.dataset.id);
        const indexOf = (id) => others.findIndex((item) => String(item.id) === String(id));
        const target = next ? indexOf(next.dataset.id) : indexOf(previous?.dataset.id) + 1;
        if (target >= 0) {
            await moveSongTo(row.dataset.id, target);
        }
    }
    queueRenderPendingAfterDrag = false;
    updateQueueDisplay(currentQueueState);
}

if (queueList) {
    queueList.addEventListener('pointerdown', handleQueueDragPointerDown);
    queueList.addEventListener('contextmenu', (event) => {
        if (queueDragPending || queueDragState) event.preventDefault();
    });
    window.addEventListener('pointermove', handleQueueDragPointerMove, { passive: false });
    window.addEventListener('pointerup', finishQueueDrag);
    window.addEventListener('pointercancel', finishQueueDrag);
    // Stop the page from scrolling while a row is being dragged on touch screens.
    window.addEventListener('touchmove', (event) => {
        if (queueDragState) event.preventDefault();
    }, { passive: false });
}

function getMySingerName() {
    return sanitizePresenceValue(getCookieValue('karaoke_singer'), 40)
        || sanitizePresenceValue(mainElement?.dataset.singerName, 40)
        || '';
}

function isMyQueueItem(item) {
    const myName = getMySingerName();
    return Boolean(myName && item?.requested_by_name && item.requested_by_name === myName);
}

function renderQueueStatusChip(item) {
    const status = getStatusInfo(item.status);
    if (item.status === 'failed') {
        return `<span class="queue-status-chip queue-status-failed">${status.icon}${escapeHtml(t('queue.status_failed_plain'))}</span>`;
    }
    if (item.status === 'ready') {
        return `<span class="queue-status-chip queue-status-ready">${status.icon}${escapeHtml(t('queue.status_ready_plain'))}</span>`;
    }
    const ahead = Number(item.processing_ahead);
    if (item.status === 'pending' && Number.isFinite(ahead)) {
        const label = ahead > 0 ? t('queue.waiting_ahead', { count: ahead }) : t('queue.getting_ready');
        return `<span class="queue-status-chip queue-status-waiting"><span class="material-symbols-outlined text-[13px]">${ahead > 0 ? 'hourglass_top' : 'auto_fix_high'}</span>${escapeHtml(label)}</span>`;
    }
    return `<span class="queue-status-chip queue-status-waiting">${escapeHtml(status.label)}</span>`;
}

function updateMyTurnBanner(queue) {
    const banner = document.getElementById('queue-my-turn');
    if (!banner) {
        return;
    }
    const playing = queue.find((item) => item.status === 'playing');
    const upcoming = queue.filter((item) => !['playing', 'failed', 'completed'].includes(item.status));
    const myIndex = upcoming.findIndex(isMyQueueItem);
    let state = 'none';
    let text = t('queue.turn_none');
    if (playing && isMyQueueItem(playing)) {
        state = 'singing';
        text = t('queue.turn_singing');
    } else if (myIndex === 0) {
        state = 'next';
        text = t('queue.turn_next');
    } else if (myIndex > 0) {
        state = 'in_n';
        text = t('queue.turn_in_n', { count: myIndex + 1 });
    }
    banner.dataset.turnState = state;
    banner.textContent = text;
    banner.classList.toggle('text-primary', state === 'singing' || state === 'next');
    banner.classList.toggle('text-on-surface-variant', state === 'none' || state === 'in_n');
}

function updateRemoteNowPlaying(queue) {
    const playing = queue.find((item) => item.status === 'playing');
    const titleEl = document.getElementById('remote-now-title');
    const singerEl = document.getElementById('remote-now-singer');
    const lyricsLink = document.getElementById('remote-lyrics-link');
    if (titleEl) {
        titleEl.textContent = playing ? playing.title : t('queue.nothing_playing');
    }
    if (singerEl) {
        singerEl.textContent = playing
            ? (isMyQueueItem(playing)
                ? t('queue.turn_singing')
                : playing.requested_by_name
                    ? t('queue.requested_by', { name: playing.requested_by_name })
                    : (playing.artist || ''))
            : '';
    }
    lyricsLink?.classList.toggle('hidden', !playing);
}

function setQueueTab(tab) {
    const nextTab = tab === 'remote' ? 'remote' : 'queue';
    if (mainElement && mainElement.dataset.activeTab !== nextTab) {
        mainElement.dataset.activeTab = nextTab;
        window.scrollTo(0, 0);
    }
    document.querySelectorAll('#app-tab-bar [data-tab-link]').forEach((link) => {
        if (['queue', 'remote'].includes(link.dataset.tabLink)) {
            link.classList.toggle('is-active', link.dataset.tabLink === nextTab);
        }
    });
}

function syncQueueTabFromHash() {
    setQueueTab(window.location.hash.replace('#', ''));
}

window.addEventListener('hashchange', syncQueueTabFromHash);
syncQueueTabFromHash();

window.addEventListener('karaoke:singer-name-changed', () => {
    if (!queueStateLoaded) {
        return;
    }
    updateQueueDisplay(currentQueueState);
    updateMyTurnBanner(currentQueueState);
    updateRemoteNowPlaying(currentQueueState);
});

function getStatusInfo(status) {
    switch(status) {
        case 'playing':
            return {
                icon: '<span class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>',
                label: t('queue.playing'),
                bgClass: 'bg-primary/10 border border-primary/20',
                textClass: 'text-primary'
            };
        case 'processing':
            return {
                icon: '<span class="material-symbols-outlined text-[12px] text-tertiary animate-spin">auto_fix_high</span>',
                label: t('queue.processing_ai'),
                bgClass: 'bg-tertiary/10 border border-tertiary/20',
                textClass: 'text-tertiary'
            };
        case 'downloading':
            return {
                icon: '<span class="material-symbols-outlined text-[12px] text-tertiary animate-pulse">download</span>',
                label: t('queue.downloading'),
                bgClass: 'bg-tertiary/10 border border-tertiary/20',
                textClass: 'text-tertiary'
            };
        case 'failed':
            return {
                icon: '<span class="material-symbols-outlined text-[12px] text-error">error</span>',
                label: t('common.failed'),
                bgClass: 'bg-error/10 border border-error/20',
                textClass: 'text-error'
            };
        case 'ready':
            return {
                icon: '<span class="w-1.5 h-1.5 rounded-full bg-secondary"></span>',
                label: t('common.ready'),
                bgClass: 'bg-secondary/10 border border-secondary/20',
                textClass: 'text-secondary'
            };
        default:
            return {
                icon: '',
                label: t('queue.in_queue'),
                bgClass: 'bg-on-surface/5 border border-on-surface/10',
                textClass: 'text-on-surface-variant'
            };
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getQueueProgressLabel(item) {
    if (!isAdminUser) {
        return t('queue.getting_ready');
    }
    const label = item?.processing_label_key
        ? t(item.processing_label_key, item.processing_label_args || {})
        : (item?.processing_label || item?.processing_stage || t('queue.processing_ai'));
    const stepIndex = Number(item?.processing_step_index);
    const stepTotal = Number(item?.processing_step_total);
    if (Number.isFinite(stepIndex) && Number.isFinite(stepTotal) && stepIndex > 0 && stepTotal > 0) {
        return t('task.progress_step', {
            label,
            current: stepIndex,
            total: stepTotal,
        });
    }
    return label;
}

function renderQueueProgressBlock(item) {
    const isActive = ['downloading', 'processing'].includes(item.status);
    if (!isActive) {
        return '';
    }
    const progressValue = item.processing_progress;
    const percent = Number.isFinite(Number(progressValue)) ? Number(progressValue) : 0;
    const label = getQueueProgressLabel(item);
    const mode = item.processing_mode || '';
    const separator = mode === 'indeterminate' ? '' : ' • ';
    return `
        <div class="mt-2 max-w-xs" data-task-progress-key="queue-${item.id}" data-task-progress-status="${escapeHtml(item.status)}" data-task-progress-stage="${escapeHtml(item.processing_stage || '')}" data-task-progress-mode="${escapeHtml(mode)}" data-task-progress-reported-percent="${Math.max(0, Math.min(100, percent))}" data-task-progress-label="${escapeHtml(label)}">
            <div class="h-1.5 overflow-hidden rounded-full bg-surface-container-highest" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.max(0, Math.min(100, percent))}">
                <div class="h-full rounded-full bg-tertiary transition-all duration-300 ease-out" data-task-progress-fill style="width: ${Math.max(0, Math.min(100, percent))}%"></div>
            </div>
            <p class="mt-1 text-[10px] text-on-surface-variant"><span data-task-progress-label-text>${escapeHtml(label)}</span><span data-task-progress-separator>${separator}</span><span data-task-progress-percent-text class="${mode === 'indeterminate' ? 'hidden' : ''}">${escapeHtml(String(percent))}%</span></p>
        </div>
    `;
}

function normalizeQueueItem(item) {
    if (!item || typeof item !== 'object') {
        return null;
    }
    return {
        ...item,
        id: Number(item.id),
        position: Number.isFinite(Number(item.position)) ? Number(item.position) : 0,
    };
}

function sortQueueItems(queue) {
    return [...queue].sort((a, b) => {
        const positionDelta = Number(a?.position || 0) - Number(b?.position || 0);
        if (positionDelta !== 0) {
            return positionDelta;
        }
        return Number(a?.id || 0) - Number(b?.id || 0);
    });
}

function applyQueueState(queue, { render = true } = {}) {
    const normalized = Array.isArray(queue)
        ? sortQueueItems(queue.map(normalizeQueueItem).filter(Boolean))
        : [];
    currentQueueState = normalized;
    queueStateLoaded = true;
    syncStageControlAvailability(currentQueueState);
    syncStageVocalsAvailability(currentQueueState);
    syncStageLyricsAvailability(currentQueueState);
    if (render) {
        updateQueueDisplay(currentQueueState);
    }
    updateMyTurnBanner(currentQueueState);
    updateRemoteNowPlaying(currentQueueState);
}

function updateQueueState(mutator, options = {}) {
    const snapshot = sortQueueItems(currentQueueState.map((item) => ({ ...item })));
    const nextQueue = mutator(snapshot);
    applyQueueState(Array.isArray(nextQueue) ? nextQueue : snapshot, options);
}

function upsertQueueItemState(item) {
    const normalized = normalizeQueueItem(item);
    if (!normalized) {
        return false;
    }
    let needsLineRefresh = false;
    updateQueueState((queue) => {
        const index = queue.findIndex((entry) => entry.id === normalized.id);
        if (index >= 0) {
            const previous = queue[index];
            const merged = { ...previous, ...normalized };
            if (normalized.processing_ahead == null && previous.processing_ahead != null && merged.status === previous.status) {
                merged.processing_ahead = previous.processing_ahead;
            }
            needsLineRefresh = merged.status !== previous.status
                || (merged.status === 'pending' && merged.position !== previous.position);
            queue[index] = merged;
        } else {
            queue.push(normalized);
            needsLineRefresh = true;
        }
        return queue;
    });
    if (needsLineRefresh) {
        scheduleProcessingLineRefresh();
    }
    return true;
}

let processingLineRefreshTimer = null;

// Websocket payloads don't carry each song's place in the processing line, so re-fetch it.
function scheduleProcessingLineRefresh() {
    if (processingLineRefreshTimer) {
        clearTimeout(processingLineRefreshTimer);
    }
    processingLineRefreshTimer = setTimeout(() => {
        processingLineRefreshTimer = null;
        refreshQueue(true);
    }, 800);
}

function patchQueueItemProgressState(item) {
    if (!item || typeof item !== 'object') {
        return false;
    }
    const normalizedId = Number(item.id);
    if (!Number.isFinite(normalizedId)) {
        return false;
    }
    const index = currentQueueState.findIndex((entry) => entry.id === normalizedId);
    if (index < 0) {
        return false;
    }
    currentQueueState[index] = {
        ...currentQueueState[index],
        ...item,
        id: normalizedId,
    };
    const updated = currentQueueState[index];
    const queueItem = queueList?.querySelector(`.queue-item[data-id="${normalizedId}"]`);
    const progressNode = queueItem?.querySelector('[data-task-progress-key]');
    if (!progressNode) {
        updateQueueDisplay(currentQueueState);
        return true;
    }
    const percent = Number.isFinite(Number(updated.processing_progress))
        ? Math.max(0, Math.min(100, Number(updated.processing_progress)))
        : 0;
    const mode = updated.processing_mode || '';
    const label = getQueueProgressLabel(updated);
    queueItem.dataset.status = updated.status || '';
    queueItem.dataset.processingProgress = String(percent);
    queueItem.dataset.processingLabel = label;
    progressNode.dataset.taskProgressStatus = updated.status || '';
    progressNode.dataset.taskProgressStage = updated.processing_stage || '';
    progressNode.dataset.taskProgressMode = mode;
    progressNode.dataset.taskProgressReportedPercent = String(percent);
    progressNode.dataset.taskProgressLabel = label;
    const labelNode = progressNode.querySelector('[data-task-progress-label-text]');
    const separatorNode = progressNode.querySelector('[data-task-progress-separator]');
    if (labelNode) labelNode.textContent = label;
    if (separatorNode) separatorNode.textContent = mode === 'indeterminate' ? '' : ' • ';
    window.KaraokeTaskProgress?.sync(queueItem);
    return true;
}

function removeQueueItemState(itemId) {
    const normalizedId = Number(itemId);
    if (!Number.isFinite(normalizedId)) {
        return false;
    }
    updateQueueState((queue) => queue.filter((item) => item.id !== normalizedId));
    return true;
}

function handleCurrentItemChanged(eventDetail) {
    const currentId = Number(eventDetail?.id);
    const previousId = Number(eventDetail?.previous_id);
    const hasCurrentId = Number.isFinite(currentId) && currentId > 0;
    const hasPreviousId = Number.isFinite(previousId) && previousId > 0;

    if (hasCurrentId && !currentQueueState.some((item) => item.id === currentId)) {
        refreshQueue(true);
        return;
    }

    updateQueueState((queue) => queue
        .filter((item) => !(hasPreviousId && item.id === previousId && item.id !== currentId))
        .map((item) => {
            if (hasCurrentId && item.id === currentId) {
                return { ...item, status: 'playing' };
            }
            if (item.status === 'playing' && item.id !== currentId) {
                return { ...item, status: 'ready' };
            }
            return item;
        }));
}

async function playQueueItemNow(itemId, button) {
    if (button) button.disabled = true;
    try {
        const response = await fetch(window.KaraokeURLs.appUrl(`/api/queue/skip-to/${itemId}`), { method: 'POST' });
        if (!response.ok) {
            const payload = await response.json().catch(() => ({}));
            alert(payload?.detail || t('queue.play_now_failed'));
            return;
        }
        await refreshQueue(true);
    } catch (error) {
        console.error('Error playing queue item:', error);
        alert(t('queue.play_now_failed'));
    } finally {
        if (button) button.disabled = false;
    }
}

function moveSongStep(songId, step) {
    const layout = getQueueLayout(currentQueueState);
    const index = layout.upcomingIndexById.get(String(songId));
    const neighbor = index === undefined ? null : layout.upcoming[index + step];
    if (!neighbor) {
        return;
    }
    const others = layout.movable.filter((item) => String(item.id) !== String(songId));
    const neighborIndex = others.findIndex((item) => item.id === neighbor.id);
    return moveSongTo(songId, step < 0 ? neighborIndex : neighborIndex + 1);
}

function moveSongTo(songId, index) {
    return moveSong(songId, 'to', index);
}

async function moveSong(songId, direction, index = null) {
    try {
        const response = await fetch(window.KaraokeURLs.appUrl(`/api/queue/${songId}/move`), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(index === null ? { direction } : { direction, index }),
        });

        if (response.ok) {
            const item = await response.json();
            upsertQueueItemState(item);
            // A move can renumber the whole queue; reload so later moves use server order.
            refreshQueue(true);
            return;
        }

        let detail = t('queue.move_failed');
        try {
            const payload = await response.json();
            if (payload?.detail) {
                detail = payload.detail;
            }
        } catch (_) {
            // Keep fallback text.
        }
        alert(detail);
    } catch (error) {
        console.error('Error moving queue item:', error);
        alert(t('queue.move_failed'));
    }
}

async function cancelTask(taskId, button) {
    const numericTaskId = Number(taskId);
    if (!Number.isFinite(numericTaskId) || numericTaskId <= 0) {
        return;
    }

    const actionButton = button || null;
    const originalHtml = actionButton?.innerHTML || "";
    if (actionButton) {
        actionButton.disabled = true;
        actionButton.setAttribute("aria-busy", "true");
        actionButton.title = t('queue.canceling');
        actionButton.setAttribute("aria-label", t('queue.canceling'));
        actionButton.innerHTML = '<span class="material-symbols-outlined animate-spin text-[18px]">sync</span>';
    }

    try {
        const response = await fetch(window.KaraokeURLs.appUrl(`/api/tasks/${numericTaskId}/cancel`), {
            method: "POST",
        });
        if (!response.ok) {
            let detail = t('queue.cancel_task_failed');
            try {
                const payload = await response.json();
                if (payload?.detail) {
                    detail = payload.detail;
                }
            } catch (_) {
                // Keep fallback text.
            }
            throw new Error(detail);
        }

        refreshQueue(true);
    } catch (error) {
        console.error('Error canceling task:', error);
        alert(error instanceof Error ? error.message : t('queue.cancel_task_failed'));
        if (actionButton) {
            actionButton.disabled = false;
            actionButton.removeAttribute("aria-busy");
            actionButton.title = t('queue.cancel_task');
            actionButton.setAttribute("aria-label", t('queue.cancel_task'));
            actionButton.innerHTML = originalHtml || `<span class="material-symbols-outlined">close</span>`;
        }
    }
}

async function retryTask(taskId, button) {
    const numericTaskId = Number(taskId);
    if (!Number.isFinite(numericTaskId) || numericTaskId <= 0) {
        return;
    }
    const actionButton = button || null;
    const originalHtml = actionButton?.innerHTML || "";
    if (actionButton) {
        actionButton.disabled = true;
        actionButton.setAttribute("aria-busy", "true");
        actionButton.title = t('queue.retrying');
        actionButton.setAttribute("aria-label", t('queue.retrying'));
        actionButton.innerHTML = '<span class="material-symbols-outlined animate-spin text-[18px]">sync</span>';
    }
    try {
        const response = await fetch(window.KaraokeURLs.appUrl(`/api/tasks/${numericTaskId}/retry`), {
            method: "POST",
        });
        if (!response.ok) {
            let detail = t('queue.retry_task_failed');
            try {
                const payload = await response.json();
                if (payload?.detail) {
                    detail = payload.detail;
                }
            } catch (_) {
                // Keep fallback text.
            }
            throw new Error(detail);
        }
        refreshQueue(true);
    } catch (error) {
        console.error('Error retrying task:', error);
        alert(error instanceof Error ? error.message : t('queue.retry_task_failed'));
        if (actionButton) {
            actionButton.disabled = false;
            actionButton.removeAttribute("aria-busy");
            actionButton.title = t('common.retry');
            actionButton.setAttribute("aria-label", t('common.retry'));
            actionButton.innerHTML = originalHtml || '<span class="material-symbols-outlined">refresh</span>';
        }
    }
}

window.moveSong = moveSong;
window.playQueueItemNow = playQueueItemNow;
window.openQueueMediaItem = openQueueMediaItem;
window.openQueueTaskInMedia = openQueueTaskInMedia;
window.cancelTask = cancelTask;
window.retryTask = retryTask;

// WebSocket connection for real-time queue updates
class QueueWebSocket {
    constructor() {
        this.ws = null;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000; // Start with 1 second
        this.maxReconnectDelay = 8000; // Max 8 seconds
        this.isConnected = false;
        this.isReconnecting = false;
        this.shouldReconnect = true;
        this.lastMessageAt = 0;
        this.lastPingAt = 0;
        this.reconnectTimer = null;
        this.statusIndicator = null;
        this.guestId = ensureGuestId();
        this.tabId = ensureQueueTabId();
        this.heartbeatIntervalMs = window.KaraokeWebSocketLifecycle?.heartbeatIntervalMs || 30000;
        
        this.createStatusIndicator();
        this.lifecycleCleanup = window.KaraokeWebSocketLifecycle?.installPageLifecycle({
            onVisible: () => this.handleVisibleResume(),
            onOnline: () => this.handleVisibleResume(),
            onPageShow: () => this.handlePageShow(),
            onPageHide: () => this.handlePageHide(),
            onOffline: () => {
                if (!this.isConnected) {
                    this.updateStatus('disconnected');
                }
            },
        }) || null;
        this.connect();
    }
    
    createStatusIndicator() {
        // Reuse header status chip so indicator never overlaps controls
        this.statusIndicator = document.getElementById('ws-status');
    }
    
    updateStatus(status, message) {
        if (!this.statusIndicator) return;
        
        this.statusIndicator.textContent = message;
        
        switch (status) {
            case 'connected':
                this.statusIndicator.className = 'inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary';
                this.statusIndicator.innerHTML = `<span class="h-1.5 w-1.5 rounded-full bg-primary animate-pulse"></span><span>${t('queue.live')}</span>`;
                this.statusIndicator.style.display = 'inline-flex';
                setTimeout(() => {
                    this.statusIndicator.style.display = 'none';
                }, 3000);
                break;
            case 'reconnecting':
                this.statusIndicator.className = 'inline-flex items-center gap-1.5 rounded-full border border-tertiary/35 bg-tertiary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-tertiary';
                this.statusIndicator.innerHTML = `<span class="material-symbols-outlined text-[12px] animate-spin">sync</span><span>${message}</span>`;
                this.statusIndicator.style.display = 'inline-flex';
                break;
            case 'disconnected':
                this.statusIndicator.className = 'inline-flex items-center gap-1.5 rounded-full border border-error/35 bg-error/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-error';
                this.statusIndicator.innerHTML = `<span class="material-symbols-outlined text-[12px]">portable_wifi_off</span><span>${t('queue.offline')}</span>`;
                this.statusIndicator.style.display = 'inline-flex';
                break;
            case 'fallback':
                this.statusIndicator.className = 'inline-flex items-center gap-1.5 rounded-full border border-outline-variant/40 bg-surface-container-high px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant';
                this.statusIndicator.innerHTML = `<span class="material-symbols-outlined text-[12px]">schedule</span><span>${t('queue.polling')}</span>`;
                this.statusIndicator.style.display = 'inline-flex';
                break;
        }
        this.updateRemoteControlsState();
    }

    updateRemoteControlsState() {
        const connected = this.ws && this.ws.readyState === WebSocket.OPEN;
        const canControl = connected && stageRemoteCanControl;
        if (stageRemotePlayPauseBtn) stageRemotePlayPauseBtn.disabled = !canControl;
        if (stageRemoteSkipBtn) stageRemoteSkipBtn.disabled = !canControl;
        if (stageRemoteResyncBtn) stageRemoteResyncBtn.disabled = !canControl;
        updateStageRemoteSeekForwardUi();
        updateStageRemoteLyricsUi();
        updateStageRemoteVocalsUi();
        if (stageRemoteStatus) {
            stageRemoteStatus.textContent = connected
                ? (stageRemoteCanControl ? t('queue.connected') : t('queue.stage_controls_limited'))
                : t('queue.offline');
        }
    }

    clearReconnectTimer() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
    }

    clearPollingTimers() {
        if (queueRecoveryTimeout) {
            clearTimeout(queueRecoveryTimeout);
            queueRecoveryTimeout = null;
        }
    }

    isSocketStale() {
        return window.KaraokeWebSocketLifecycle?.isSocketStale({
            socket: this.ws,
            lastActivityAt: Math.max(this.lastMessageAt || 0, this.lastPingAt || 0),
            graceMs: 5000,
        }) || false;
    }

    resetReconnectState() {
        this.clearReconnectTimer();
        this.isReconnecting = false;
        this.reconnectAttempts = 0;
        this.reconnectDelay = 1000;
    }

    handlePageShow(event) {
        this.shouldReconnect = true;
        if (!event?.persisted && this.ws && this.ws.readyState === WebSocket.CONNECTING) {
            return;
        }
        if (event?.persisted || !this.ws || this.ws.readyState === WebSocket.CLOSED || this.isSocketStale()) {
            this.reconnectNow('pageshow');
        }
    }

    handlePageHide() {
        this.disconnect({ allowReconnect: false });
    }

    handleVisibleResume() {
        this.shouldReconnect = true;
        if (!document || document.visibilityState !== 'visible') {
            return;
        }
        if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
            return;
        }
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.isSocketStale()) {
            this.reconnectNow('foreground');
        }
    }

    reconnectNow(reason = 'manual') {
        this.shouldReconnect = true;
        logger.log(`[WebSocket] Forcing reconnect due to ${reason}`);
        this.clearReconnectTimer();
        if (this.ws && this.ws.readyState !== WebSocket.CLOSED) {
            try {
                this.ws.close(4000, reason);
            } catch (_) {
                // Best-effort close only.
            }
        }
        this.ws = null;
        this.resetReconnectState();
        this.connect(true);
        if (document.visibilityState === 'visible') {
            startQueueRefresh({ fast: true });
        }
    }

    connect(force = false) {
        if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
            if (!force) {
                return;
            }
            try {
                this.ws.close(4000, 'force reconnect');
            } catch (_) {
                // Ignore close failures and create a fresh socket below.
            }
            this.ws = null;
        }

        if (!this.shouldReconnect) {
            return;
        }

        const wsUrl = appWsUrl('/api/queue/ws');
        
        logger.log('[WebSocket] Connecting to', wsUrl);
        this.updateStatus('reconnecting', 'Connecting...');
        
        try {
            this.ws = new WebSocket(wsUrl);
            const socket = this.ws;
            
            this.ws.onopen = () => {
                if (this.ws !== socket) {
                    return;
                }
                logger.log('[WebSocket] Connected');
                this.isConnected = true;
                this.isReconnecting = false;
                this.lastMessageAt = Date.now();
                this.lastPingAt = 0;
                this.resetReconnectState();
                this.updateStatus('connected', `● ${t('queue.live')}`);
                
                // Stop polling when WebSocket is connected
                this.clearPollingTimers();
                if (refreshInterval) {
                    clearInterval(refreshInterval);
                    refreshInterval = null;
                }
                this.send({
                    type: 'client_subscribe',
                    data: { page: 'queue' },
                    timestamp: Date.now(),
                });
                this.sendPresenceHello();
                requestStagePresenceSnapshot();
                void loadRemoteLyricsPresets();
                refreshQueue(true);
            };
            
            this.ws.onmessage = (event) => {
                if (this.ws !== socket) {
                    return;
                }
                try {
                    const message = JSON.parse(event.data);
                    this.lastMessageAt = Date.now();
                    this.handleMessage(message);
                } catch (error) {
                    console.error('[WebSocket] Error parsing message:', error);
                }
            };
            
            this.ws.onerror = (error) => {
                if (this.ws !== socket) {
                    return;
                }
                logger.error('[WebSocket] Error:', error);
            };

            this.ws.onclose = () => {
                if (this.ws !== socket) {
                    return;
                }
                logger.log('[WebSocket] Disconnected');
                this.isConnected = false;
                this.ws = null;
                clearRemoteLyricsApplyPending(t('queue.stage_offline'));
                
                // Attempt reconnection
                if (this.shouldReconnect && this.reconnectAttempts < this.maxReconnectAttempts) {
                    this.reconnect();
                } else if (this.shouldReconnect) {
                    logger.warn('[WebSocket] Max reconnection attempts reached, falling back to polling');
                    this.updateStatus('fallback', 'Using polling');
                    this.fallbackToPolling();
                } else {
                    this.updateStatus('disconnected');
                }
            };
        } catch (error) {
            logger.error('[WebSocket] Connection error:', error);
            if (this.shouldReconnect) {
                this.reconnect();
            }
        }
    }
    
    reconnect() {
        if (!this.shouldReconnect || this.isReconnecting) return;
        
        this.isReconnecting = true;
        this.reconnectAttempts++;
        
        const rawDelay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), this.maxReconnectDelay);
        const delay = window.KaraokeWebSocketLifecycle?.withJitter(rawDelay) ?? rawDelay;
        
        logger.log(`[WebSocket] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
        this.updateStatus('reconnecting', `Reconnecting... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
        
        this.clearReconnectTimer();
        this.reconnectTimer = setTimeout(() => {
            this.isReconnecting = false;
            this.connect();
        }, delay);
    }
    
    fallbackToPolling() {
        logger.warn('[WebSocket] Falling back to polling mode');
        refreshPresenceFallback();
        startQueueRefresh({ fast: true });
    }

    buildPresencePayload() {
        this.guestId = ensureGuestId();
        this.tabId = ensureQueueTabId();
        return {
            guest_id: this.guestId,
            display_name: getCurrentSingerName(),
            tab_id: this.tabId,
            page: 'queue',
        };
    }

    sendPresenceHello() {
        return this.send({
            type: 'presence_hello',
            data: this.buildPresencePayload(),
            timestamp: Date.now(),
        });
    }

    sendPresenceUpdate() {
        return this.send({
            type: 'presence_update',
            data: this.buildPresencePayload(),
            timestamp: Date.now(),
        });
    }
    
    handleMessage(message) {
        this.lastMessageAt = Date.now();
        switch (message.type) {
            case 'connected':
                logger.log('[WebSocket] Connection confirmed, active connections:', message.data.connection_count);
                if (message.data && message.data.stage_state) {
                    window.dispatchEvent(new CustomEvent('stage_state_update', { detail: message.data.stage_state }));
                }
                break;
            case 'presence_snapshot':
                queuePresenceUsers = Array.isArray(message.data?.users) ? message.data.users : [];
                renderPresenceList();
                break;
            case 'user_joined':
                upsertPresenceUser(message.data);
                if (message.data?.guest_id && message.data.guest_id !== this.guestId) {
                    showQueueToast(t('queue.user_joined', { name: message.data.display_name || t('common.guest') }));
                }
                break;
            case 'user_updated':
                upsertPresenceUser(message.data);
                break;
            case 'user_left':
                removePresenceUser(message.data?.guest_id);
                break;
            case 'ping':
                // Respond to server ping
                this.lastPingAt = Date.now();
                this.send({ type: 'pong', timestamp: Date.now() });
                break;
            case 'queue_item_added':
                window.dispatchEvent(new CustomEvent('queue_item_added', { detail: message.data }));
                break;
            case 'queue_item_updated':
                window.dispatchEvent(new CustomEvent('queue_item_updated', { detail: message.data }));
                break;
            case 'queue_item_progress':
                window.dispatchEvent(new CustomEvent('queue_item_progress', { detail: message.data }));
                break;
            case 'queue_item_removed':
                window.dispatchEvent(new CustomEvent('queue_item_removed', { detail: message.data }));
                break;
            case 'queue_cleared':
                window.dispatchEvent(new CustomEvent('queue_cleared', { detail: message.data }));
                break;
            case 'lyrics_updated':
                window.dispatchEvent(new CustomEvent('lyrics_updated', { detail: message.data }));
                break;
            case 'history_cleared':
                window.dispatchEvent(new CustomEvent('history_cleared'));
                break;
            case 'current_item_changed':
                window.dispatchEvent(new CustomEvent('current_item_changed', { detail: message.data }));
                break;
            case 'queue_item_failed':
                window.dispatchEvent(new CustomEvent('queue_item_failed', { detail: message.data }));
                break;
            case 'stage_state_update':
                window.dispatchEvent(new CustomEvent('stage_state_update', { detail: message.data }));
                break;
            case 'stage_time_update':
                window.dispatchEvent(new CustomEvent('stage_time_update', { detail: message.data }));
                break;
            case 'stage_presence_snapshot':
                stageRemoteStageDisplays = Array.isArray(message.data?.stages) ? message.data.stages : [];
                renderRemoteStageOptions();
                updateStageRemoteSeekForwardUi();
                break;
            case 'lyrics_settings_ack':
                window.dispatchEvent(new CustomEvent('lyrics_settings_ack', { detail: message.data }));
                break;
            case 'error':
                if (message.data?.detail) {
                    const detail = message.data.detail === 'Not allowed to control this stage item'
                        ? t('queue.stage_control_denied')
                        : message.data.detail;
                    showQueueToast(detail);
                }
                break;
            default:
                logger.log('[WebSocket] Unknown message type:', message.type);
        }
    }
    
    send(data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(data));
            return true;
        }
        return false;
    }
    
    disconnect({ allowReconnect = false } = {}) {
        this.shouldReconnect = Boolean(allowReconnect);
        this.clearReconnectTimer();
        this.clearPollingTimers();
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        this.isConnected = false;
        this.isReconnecting = false;
    }
}

function updateStageRemotePlayPauseUi() {
    if (!stageRemotePlayPauseIcon || !stageRemotePlayPauseLabel) return;
    stageRemotePlayPauseIcon.textContent = stageRemotePaused ? 'play_arrow' : 'pause';
    stageRemotePlayPauseLabel.textContent = stageRemotePaused ? t('common.play') : t('stage.pause');
}

function updateStageRemoteSeekForwardUi() {
    const connected = !!(queueWebSocket && queueWebSocket.isConnected);
    const hasConnectedStage = stageRemoteStageDisplays.length > 0;
    [stageRemoteSeekForwardBtn, stageRemoteSeekBackBtn].forEach((button) => {
        if (button) button.disabled = !connected || !stageRemoteCanControl || !hasConnectedStage;
    });
    updateStageRemoteXmasUi();
}

function updateStageRemoteVocalsUi() {
    const isDisabled = !stageRemoteCanControl || !stageRemoteVocalsAvailable || !(queueWebSocket && queueWebSocket.isConnected);
    const volume = Math.round(stageRemoteVocalsVolume * 100);

    if (stageRemoteVocalsControl) {
        stageRemoteVocalsControl.classList.toggle('opacity-70', isDisabled);
    }

    if (stageRemoteVocalsToggleBtn) {
        stageRemoteVocalsToggleBtn.disabled = isDisabled;
        stageRemoteVocalsToggleBtn.setAttribute('aria-pressed', stageRemoteVocalsEnabled ? 'true' : 'false');
        stageRemoteVocalsToggleBtn.classList.toggle('bg-secondary/15', stageRemoteVocalsEnabled);
        stageRemoteVocalsToggleBtn.classList.toggle('text-secondary', stageRemoteVocalsEnabled);
        stageRemoteVocalsToggleBtn.classList.toggle('bg-surface-container-highest', !stageRemoteVocalsEnabled);
        stageRemoteVocalsToggleBtn.classList.toggle('text-on-surface-variant', !stageRemoteVocalsEnabled);
    }

    if (stageRemoteVocalsToggleIcon) {
        stageRemoteVocalsToggleIcon.textContent = stageRemoteVocalsEnabled ? 'mic' : 'mic_off';
    }

    if (stageRemoteVocalsVolumeSlider) {
        stageRemoteVocalsVolumeSlider.disabled = isDisabled;
        stageRemoteVocalsVolumeSlider.value = String(volume);
        stageRemoteVocalsVolumeSlider.setAttribute('aria-valuetext', `${volume}%`);
    }

    if (stageRemoteVocalsVolumeLabel) {
        stageRemoteVocalsVolumeLabel.textContent = `${volume}%`;
        stageRemoteVocalsVolumeLabel.classList.toggle('text-secondary', stageRemoteVocalsEnabled && volume > 0);
        stageRemoteVocalsVolumeLabel.classList.toggle('text-on-surface-variant', !stageRemoteVocalsEnabled || volume === 0);
    }
    updateStageRemoteKeyTempoUi();
}

function updateStageRemoteKeyTempoUi() {
    const isDisabled = !stageRemoteCanControl || !stageRemoteHasPlayingItem || !(queueWebSocket && queueWebSocket.isConnected);
    stageRemoteKeyTempoControl?.classList.toggle('opacity-70', isDisabled);
    if (stageRemoteKeyValue) {
        stageRemoteKeyValue.textContent = stageRemotePitchSemitones > 0 ? `+${stageRemotePitchSemitones}` : String(stageRemotePitchSemitones);
    }
    if (stageRemoteTempoValue) {
        stageRemoteTempoValue.textContent = `${stageRemoteTempo.toFixed(2)}x`;
    }
    if (stageRemoteKeyDownBtn) stageRemoteKeyDownBtn.disabled = isDisabled || stageRemotePitchSemitones <= -STAGE_PITCH_SEMITONES_LIMIT;
    if (stageRemoteKeyUpBtn) stageRemoteKeyUpBtn.disabled = isDisabled || stageRemotePitchSemitones >= STAGE_PITCH_SEMITONES_LIMIT;
    if (stageRemoteTempoDownBtn) stageRemoteTempoDownBtn.disabled = isDisabled || stageRemoteTempo <= STAGE_TEMPO_MIN + 1e-6;
    if (stageRemoteTempoUpBtn) stageRemoteTempoUpBtn.disabled = isDisabled || stageRemoteTempo >= STAGE_TEMPO_MAX - 1e-6;
    if (stageRemoteLyricsOffsetValue) {
        const seconds = (stageRemoteLyricsOffsetMs / 1000).toFixed(2);
        stageRemoteLyricsOffsetValue.textContent = stageRemoteLyricsOffsetMs > 0 ? `+${seconds}s` : `${seconds}s`;
    }
    stageRemoteLyricsAutoBadge?.classList.toggle('hidden', !stageRemoteLyricsAuto);
    if (stageRemoteLyricsOffsetDownBtn) stageRemoteLyricsOffsetDownBtn.disabled = isDisabled || stageRemoteLyricsOffsetMs <= -LYRICS_OFFSET_LIMIT_MS;
    if (stageRemoteLyricsOffsetUpBtn) stageRemoteLyricsOffsetUpBtn.disabled = isDisabled || stageRemoteLyricsOffsetMs >= LYRICS_OFFSET_LIMIT_MS;
    if (stageRemoteLyricsPositionBtn) stageRemoteLyricsPositionBtn.disabled = isDisabled;
    stageRemoteLyricsLookBtns.forEach((btn) => { btn.disabled = isDisabled; });
}

function sendStageKeyTempoCommand(command, payload) {
    if (!queueWebSocket || !stageRemoteCanControl) {
        return;
    }
    const sent = queueWebSocket.send({
        type: 'stage_command',
        data: { command, source: 'queue', ...payload },
        timestamp: Date.now(),
    });
    if (!sent) {
        alert(t('queue.stage_offline'));
    }
}

stageRemoteKeyDownBtn?.addEventListener('click', () => {
    sendStageKeyTempoCommand('set_pitch', { pitch_semitones: Math.max(-STAGE_PITCH_SEMITONES_LIMIT, stageRemotePitchSemitones - 1) });
});
stageRemoteKeyUpBtn?.addEventListener('click', () => {
    sendStageKeyTempoCommand('set_pitch', { pitch_semitones: Math.min(STAGE_PITCH_SEMITONES_LIMIT, stageRemotePitchSemitones + 1) });
});
stageRemoteTempoDownBtn?.addEventListener('click', () => {
    const next = Math.round((stageRemoteTempo - STAGE_TEMPO_STEP) * 100) / 100;
    sendStageKeyTempoCommand('set_tempo', { tempo: Math.max(STAGE_TEMPO_MIN, next) });
});
stageRemoteTempoUpBtn?.addEventListener('click', () => {
    const next = Math.round((stageRemoteTempo + STAGE_TEMPO_STEP) * 100) / 100;
    sendStageKeyTempoCommand('set_tempo', { tempo: Math.min(STAGE_TEMPO_MAX, next) });
});
function nudgeStageRemoteLyricsOffset(deltaMs) {
    const next = Math.max(-LYRICS_OFFSET_LIMIT_MS, Math.min(LYRICS_OFFSET_LIMIT_MS, stageRemoteLyricsOffsetMs + deltaMs));
    sendStageKeyTempoCommand('set_lyrics_offset', { lyrics_offset_ms: next });
}
stageRemoteLyricsOffsetDownBtn?.addEventListener('click', () => nudgeStageRemoteLyricsOffset(-LYRICS_OFFSET_STEP_MS));
stageRemoteLyricsLookBtns.forEach((btn) => btn.addEventListener('click', () => {
    const look = btn.dataset.lyricsLook;
    if (!queueWebSocket?.send({ type: 'stage_command', data: { command: 'set_lyrics_look', look, source: 'queue' }, timestamp: Date.now() })) {
        alert(t('queue.stage_offline'));
        return;
    }
    stageRemoteLyricsLookBtns.forEach((other) => other.classList.toggle('ring-2', other === btn));
    stageRemoteLyricsLookBtns.forEach((other) => other.classList.toggle('ring-primary', other === btn));
}));
stageRemoteLyricsPositionBtn?.addEventListener('click', () => {
    if (!queueWebSocket?.send({ type: 'stage_command', data: { command: 'toggle_lyrics_position', source: 'queue' }, timestamp: Date.now() })) {
        alert(t('queue.stage_offline'));
    }
});
stageRemoteLyricsOffsetUpBtn?.addEventListener('click', () => nudgeStageRemoteLyricsOffset(LYRICS_OFFSET_STEP_MS));

function setStageRemoteLyricsStatus(message) {
    if (stageRemoteLyricsSettingsStatus) {
        stageRemoteLyricsSettingsStatus.textContent = message;
    }
}

function getSelectedRemoteStage() {
    const selectedId = stageRemoteStageSelect?.value || '';
    return stageRemoteStageDisplays.find((stage) => String(stage.stage_id) === selectedId) || null;
}

function getRemoteStageDisplayLabel(stage) {
    return stage?.stage_name || stage?.stage_id || t('stage.display_name_default');
}

function renderRemoteStageOptions() {
    if (!stageRemoteStageSelect) return;
    const previousValue = stageRemoteStageSelect.value;
    stageRemoteStageSelect.innerHTML = '';

    if (!stageRemoteStageDisplays.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = t('queue.stage_no_displays');
        stageRemoteStageSelect.appendChild(option);
        setStageRemoteLyricsStatus(t('queue.stage_no_displays'));
        updateStageRemoteLyricsUi();
        return;
    }

    const requireSelection = stageRemoteStageDisplays.length > 1;
    if (requireSelection) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = t('queue.stage_choose_display');
        stageRemoteStageSelect.appendChild(option);
    }

    stageRemoteStageDisplays.forEach((stage) => {
        const option = document.createElement('option');
        option.value = stage.stage_id;
        option.textContent = stage.connection_count > 1
            ? t('queue.stage_display_with_tabs', {
                name: getRemoteStageDisplayLabel(stage),
                count: stage.connection_count,
            })
            : getRemoteStageDisplayLabel(stage);
        stageRemoteStageSelect.appendChild(option);
    });

    const hasPrevious = stageRemoteStageDisplays.some((stage) => stage.stage_id === previousValue);
    if (hasPrevious) {
        stageRemoteStageSelect.value = previousValue;
    } else if (!requireSelection) {
        stageRemoteStageSelect.value = stageRemoteStageDisplays[0].stage_id;
    } else {
        stageRemoteStageSelect.value = '';
    }

    setStageRemoteLyricsStatus(
        requireSelection ? t('queue.stage_lyrics_choose_target') : t('queue.stage_lyrics_ready')
    );
    updateStageRemoteLyricsUi();
}

function renderRemoteLyricsPresetOptions() {
    if (!stageRemoteLyricsPresetSelect) return;
    const previousValue = stageRemoteLyricsPresetSelect.value;
    stageRemoteLyricsPresetSelect.innerHTML = '';

    const emptyOption = document.createElement('option');
    emptyOption.value = '';
    emptyOption.textContent = t('queue.stage_lyrics_no_preset');
    stageRemoteLyricsPresetSelect.appendChild(emptyOption);

    stageRemoteLyricsPresets.forEach((preset) => {
        const option = document.createElement('option');
        option.value = String(preset.id);
        option.textContent = preset.name;
        stageRemoteLyricsPresetSelect.appendChild(option);
    });

    if (Array.from(stageRemoteLyricsPresetSelect.options).some((option) => option.value === previousValue)) {
        stageRemoteLyricsPresetSelect.value = previousValue;
    }
    syncRemoteLyricsControls(getSelectedRemoteLyricsPreset()?.settings || {});
}

function getSelectedRemoteLyricsPreset() {
    const presetId = Number(stageRemoteLyricsPresetSelect?.value || 0);
    if (presetId <= 0) {
        return null;
    }
    return stageRemoteLyricsPresets.find((preset) => Number(preset.id) === presetId) || null;
}

async function loadRemoteLyricsPresets() {
    if (!isAdminUser || !stageRemoteLyricsPresetSelect) return;
    try {
        const response = await fetch(QUEUE_LYRICS_PRESETS_API, { credentials: 'same-origin' });
        if (!response.ok) {
            throw new Error(`Failed to load presets (${response.status})`);
        }
        stageRemoteLyricsPresets = await response.json();
    } catch (error) {
        stageRemoteLyricsPresets = [];
        setStageRemoteLyricsStatus(t('queue.stage_lyrics_presets_failed'));
    }
    renderRemoteLyricsPresetOptions();
}

function updateRemoteLyricsSliderLabels() {
    if (stageRemoteLyricsSizeValue && stageRemoteLyricsSizeSlider) {
        stageRemoteLyricsSizeValue.textContent = `${Number(stageRemoteLyricsSizeSlider.value).toFixed(1)}vw`;
    }
    if (stageRemoteLyricsWidthValue && stageRemoteLyricsWidthSlider) {
        stageRemoteLyricsWidthValue.textContent = `${Math.round(Number(stageRemoteLyricsWidthSlider.value))}%`;
    }
}

function syncRemoteLyricsControls(settings = {}) {
    if (stageRemoteLyricsSizeSlider && typeof settings.sizeVw === 'number' && Number.isFinite(settings.sizeVw)) {
        stageRemoteLyricsSizeSlider.value = String(settings.sizeVw);
    }
    if (stageRemoteLyricsWidthSlider && typeof settings.lineWidthPct === 'number' && Number.isFinite(settings.lineWidthPct)) {
        stageRemoteLyricsWidthSlider.value = String(Math.round(settings.lineWidthPct));
    }
    if (stageRemoteLyricsBackgroundEnabledToggle && typeof settings.backgroundMediaEnabled === 'boolean') {
        stageRemoteLyricsBackgroundEnabled = settings.backgroundMediaEnabled;
        stageRemoteLyricsBackgroundEnabledToggle.checked = settings.backgroundMediaEnabled;
    }
    updateRemoteLyricsSliderLabels();
}

function requestStagePresenceSnapshot() {
    if (!queueWebSocket) return false;
    return queueWebSocket.send({
        type: 'stage_presence_request',
        data: {},
        timestamp: Date.now(),
    });
}

function setRemoteLyricsSettingsPanelOpen(open) {
    stageRemoteLyricsSettingsOpen = Boolean(open);
    if (stageRemoteLyricsSettingsPanel) {
        stageRemoteLyricsSettingsPanel.classList.toggle('hidden', !stageRemoteLyricsSettingsOpen);
    }
    if (stageRemoteLyricsSettingsBtn) {
        stageRemoteLyricsSettingsBtn.setAttribute('aria-expanded', stageRemoteLyricsSettingsOpen ? 'true' : 'false');
    }
    if (stageRemoteLyricsSettingsOpen) {
        updateRemoteLyricsSliderLabels();
        requestStagePresenceSnapshot();
        void loadRemoteLyricsPresets();
    }
    updateStageRemoteLyricsUi();
}

function clearRemoteLyricsApplyPending(message = '') {
    window.clearTimeout(stageRemoteLyricsAckTimer);
    stageRemoteLyricsApplyPending = false;
    stageRemoteLyricsPendingStageId = null;
    if (message) {
        setStageRemoteLyricsStatus(message);
    }
    updateStageRemoteLyricsUi();
}

function updateStageRemoteLyricsUi() {
    const connected = !!(queueWebSocket && queueWebSocket.isConnected);
    const canUseLyricsControl = connected && stageRemoteCanControl;
    const canOpenSettings = canUseLyricsControl && isAdminUser;
    const selectedStage = getSelectedRemoteStage();
    const canApplySettings = canOpenSettings
        && stageRemoteStageDisplays.length > 0
        && Boolean(selectedStage)
        && !stageRemoteLyricsApplyPending;

    if (stageRemoteLyricsSettingsBtn) {
        stageRemoteLyricsSettingsBtn.disabled = isAdminUser
            ? !canOpenSettings
            : (!canUseLyricsControl || !stageRemoteLyricsAvailable);
    }
    if (stageRemoteLyricsToggleIcon) {
        stageRemoteLyricsToggleIcon.textContent = isAdminUser
            ? (stageRemoteLyricsSettingsOpen ? 'close' : 'tune')
            : (stageRemoteLyricsEnabled ? 'subtitles' : 'subtitles_off');
    }
    if (stageRemoteLyricsToggleLabel) {
        stageRemoteLyricsToggleLabel.textContent = isAdminUser
            ? t('stage.lyrics_settings')
            : (stageRemoteLyricsAvailable ? (stageRemoteLyricsEnabled ? t('stage.lyrics_on') : t('stage.lyrics_off')) : t('stage.no_lyrics'));
    }
    if (stageRemoteStageRefreshBtn) {
        stageRemoteStageRefreshBtn.disabled = !connected;
    }
    if (stageRemoteStageSelect) {
        stageRemoteStageSelect.disabled = !canOpenSettings || stageRemoteStageDisplays.length === 0 || stageRemoteLyricsApplyPending;
    }
    if (stageRemoteLyricsPresetSelect) {
        stageRemoteLyricsPresetSelect.disabled = !canOpenSettings || stageRemoteLyricsApplyPending;
    }
    if (stageRemoteLyricsEnabledToggle) {
        stageRemoteLyricsEnabledToggle.disabled = !canOpenSettings || stageRemoteLyricsApplyPending;
        stageRemoteLyricsEnabledToggle.checked = stageRemoteLyricsEnabled;
    }
    if (stageRemoteLyricsBackgroundEnabledToggle) {
        stageRemoteLyricsBackgroundEnabledToggle.disabled = !canOpenSettings
            || stageRemoteLyricsApplyPending
            || !selectedStage;
        stageRemoteLyricsBackgroundEnabledToggle.checked = stageRemoteLyricsBackgroundEnabled;
    }
    if (stageRemoteLyricsSizeSlider) {
        stageRemoteLyricsSizeSlider.disabled = !canOpenSettings || stageRemoteLyricsApplyPending;
    }
    if (stageRemoteLyricsWidthSlider) {
        stageRemoteLyricsWidthSlider.disabled = !canOpenSettings || stageRemoteLyricsApplyPending;
    }
    if (stageRemoteLyricsApplyBtn) {
        stageRemoteLyricsApplyBtn.disabled = !canApplySettings;
    }
    if (stageRemoteLyricsOverrideBtn) {
        stageRemoteLyricsOverrideBtn.disabled = !canApplySettings;
    }
}

function syncStageControlAvailability(queue) {
    if (isAdminUser) {
        stageRemoteCanControl = true;
    } else {
        const playingItem = Array.isArray(queue) ? queue.find((item) => item.status === 'playing') : null;
        stageRemoteCanControl = Boolean(playingItem && playingItem.can_control_stage);
    }
    queueWebSocket?.updateRemoteControlsState();
}

function syncStageVocalsAvailability(queue) {
    const playingItem = Array.isArray(queue) ? queue.find((item) => item.status === 'playing') : null;
    stageRemoteHasPlayingItem = Boolean(playingItem);
    const playingMediaId = playingItem?.media_id ?? null;
    if (playingMediaId !== stageRemoteMediaId) {
        stageRemoteMediaId = playingMediaId;
        stageRemoteLyricsOffsetMs = Number(playingItem?.lyrics_offset_ms) || 0;
    }
    stageRemoteLyricsAuto = Boolean(playingItem?.lyrics_auto);
    const nextPlayingItemId = playingItem?.id ?? null;
    if (nextPlayingItemId !== stageRemotePlayingItemId) {
        // Drop the previous song's clock until the stage reports the new one.
        nowProgressClock.duration = null;
        nowProgressClock.lyricsStart = null;
        nowProgressScrub = null;
    }
    stageRemotePlayingItemId = nextPlayingItemId;
    stageRemoteLyricsHidden = Boolean(playingItem?.lyrics_hidden);
    updateReactionBar();
    updateNowProgressUi();
    stageRemoteVocalsAvailable = Boolean(playingItem && playingItem.vocals_path);
    if (!stageRemoteVocalsAvailable) {
        stageRemoteVocalsEnabled = false;
    }
    updateStageRemoteVocalsUi();
    updateStageRemoteLyricsFixUi();
}

function updateStageRemoteLyricsFixUi() {
    if (!stageRemoteLyricsFix) {
        return;
    }
    stageRemoteLyricsFix.classList.toggle('hidden', stageRemotePlayingItemId === null);
    const redoing = stageRemoteMediaId !== null && stageRemoteLyricsRedoMediaId === stageRemoteMediaId;
    if (stageRemoteLyricsFixStatus) {
        stageRemoteLyricsFixStatus.textContent = redoing
            ? t('queue.lyrics_redoing')
            : (stageRemoteLyricsFixMessage || t('queue.lyrics_wrong'));
    }
    if (stageRemoteLyricsRedoBtn) {
        stageRemoteLyricsRedoBtn.disabled = redoing || !stageRemoteVocalsAvailable;
    }
    if (stageRemoteLyricsHideIcon) {
        stageRemoteLyricsHideIcon.textContent = stageRemoteLyricsHidden ? 'subtitles' : 'subtitles_off';
    }
    if (stageRemoteLyricsHideLabel) {
        stageRemoteLyricsHideLabel.textContent = stageRemoteLyricsHidden ? t('queue.lyrics_show') : t('queue.lyrics_hide');
    }
}

async function redoStageRemoteLyrics() {
    if (stageRemotePlayingItemId === null || !confirm(t('queue.confirm_lyrics_redo'))) {
        return;
    }
    stageRemoteLyricsRedoMediaId = stageRemoteMediaId;
    stageRemoteLyricsFixMessage = '';
    updateStageRemoteLyricsFixUi();
    try {
        const response = await fetch(`${API_BASE}/api/queue/${stageRemotePlayingItemId}/lyrics/redo`, { method: 'POST' });
        if (!response.ok) {
            throw new Error(`Redo lyrics failed: ${response.status}`);
        }
    } catch (error) {
        logger.warn('Redo lyrics failed:', error);
        stageRemoteLyricsRedoMediaId = null;
        stageRemoteLyricsFixMessage = t('queue.lyrics_redo_failed');
        updateStageRemoteLyricsFixUi();
    }
}

async function toggleStageRemoteLyricsHidden() {
    if (stageRemotePlayingItemId === null) {
        return;
    }
    const hidden = !stageRemoteLyricsHidden;
    if (stageRemoteLyricsHideBtn) stageRemoteLyricsHideBtn.disabled = true;
    try {
        const response = await fetch(`${API_BASE}/api/queue/${stageRemotePlayingItemId}/lyrics/hidden`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hidden }),
        });
        if (!response.ok) {
            throw new Error(`Hide lyrics failed: ${response.status}`);
        }
        stageRemoteLyricsHidden = hidden;
        stageRemoteLyricsFixMessage = '';
    } catch (error) {
        logger.warn('Hide lyrics failed:', error);
        stageRemoteLyricsFixMessage = t('queue.lyrics_hide_failed');
    } finally {
        if (stageRemoteLyricsHideBtn) stageRemoteLyricsHideBtn.disabled = false;
        updateStageRemoteLyricsFixUi();
    }
}

stageRemoteLyricsRedoBtn?.addEventListener('click', redoStageRemoteLyrics);
stageRemoteLyricsHideBtn?.addEventListener('click', toggleStageRemoteLyricsHidden);

function syncStageLyricsAvailability(queue) {
    const playingItem = Array.isArray(queue) ? queue.find((item) => item.status === 'playing') : null;
    stageRemoteLyricsAvailable = Boolean(playingItem && playingItem.lyrics_path);
    if (!stageRemoteLyricsAvailable) {
        stageRemoteLyricsEnabled = false;
    }
    updateStageRemoteLyricsUi();
}

function canSendStageControl() {
    if (stageRemoteCanControl) {
        return true;
    }
    alert(t('queue.stage_control_denied'));
    return false;
}

// Initialize WebSocket connection
let queueWebSocket = null;
if (window.location.pathname === appUrl('/queue') || window.location.pathname === appUrl('/')) {
    queueWebSocket = new QueueWebSocket();
    window.queueWebSocket = queueWebSocket;
}

if (stageRemotePlayPauseBtn) {
    stageRemotePlayPauseBtn.addEventListener('click', () => {
        if (!queueWebSocket) return;
        if (!canSendStageControl()) return;
        const command = stageRemotePaused ? 'play' : 'pause';
        const sent = queueWebSocket.send({
            type: 'stage_command',
            data: {
                command,
                source: 'queue',
            },
            timestamp: Date.now(),
        });
        if (!sent) {
            alert(t('queue.stage_offline'));
            return;
        }
        stageRemotePaused = !stageRemotePaused;
        updateStageRemotePlayPauseUi();
    });
}

if (stageRemoteSkipBtn) {
    stageRemoteSkipBtn.addEventListener('click', () => {
        if (!queueWebSocket) return;
        if (!canSendStageControl()) return;
        const sent = queueWebSocket.send({
            type: 'stage_command',
            data: {
                command: 'skip',
                source: 'queue',
            },
            timestamp: Date.now(),
        });
        if (!sent) {
            alert(t('queue.stage_offline'));
        }
    });
}

if (stageRemoteResyncBtn) {
    stageRemoteResyncBtn.addEventListener('click', () => {
        if (!queueWebSocket) return;
        if (!canSendStageControl()) return;
        const sent = queueWebSocket.send({
            type: 'stage_command',
            data: {
                command: 'resync',
                source: 'queue',
            },
            timestamp: Date.now(),
        });
        if (!sent) {
            alert(t('queue.stage_offline'));
        }
    });
}

function sendStageSeekRelative(offsetSeconds) {
    if (!queueWebSocket) return;
    if (!canSendStageControl()) return;
    const sent = queueWebSocket.send({
        type: 'stage_command',
        data: {
            command: 'seek_relative',
            source: 'queue',
            offset_seconds: offsetSeconds,
            is_paused: stageRemotePaused,
        },
        timestamp: Date.now(),
    });
    if (!sent) {
        alert(t('queue.stage_offline'));
    }
}

function sendStageSeekTo(seekTime) {
    if (!queueWebSocket) return false;
    if (!canSendStageControl()) return false;
    const sent = queueWebSocket.send({
        type: 'stage_command',
        data: {
            command: 'seek',
            source: 'queue',
            seek_time: Math.max(0, seekTime),
            is_paused: stageRemotePaused,
        },
        timestamp: Date.now(),
    });
    if (!sent) {
        alert(t('queue.stage_offline'));
        return false;
    }
    nowProgressClock.time = Math.max(0, seekTime);
    nowProgressClock.at = performance.now();
    updateNowProgressUi();
    return true;
}

const STAGE_REMOTE_SEEK_STEP_SECONDS = 20;
stageRemoteSeekForwardBtn?.addEventListener('click', () => sendStageSeekRelative(STAGE_REMOTE_SEEK_STEP_SECONDS));
stageRemoteSeekBackBtn?.addEventListener('click', () => sendStageSeekRelative(-STAGE_REMOTE_SEEK_STEP_SECONDS));

function sendStageLyricsEnabled(nextEnabled, { requireLyricsTrack = false } = {}) {
    if (!queueWebSocket) return false;
    if (!canSendStageControl()) return false;
    if (requireLyricsTrack && !stageRemoteLyricsAvailable) {
        alert(t('queue.no_lyrics_track'));
        return false;
    }
    const sent = queueWebSocket.send({
        type: 'stage_command',
        data: {
            command: 'set_lyrics_enabled',
            source: 'queue',
            lyrics_enabled: Boolean(nextEnabled),
        },
        timestamp: Date.now(),
    });
    if (!sent) {
        alert(t('queue.stage_offline'));
        return false;
    }
    stageRemoteLyricsEnabled = Boolean(nextEnabled);
    updateStageRemoteLyricsUi();
    return true;
}

function sendStageBackgroundEnabled(nextEnabled) {
    if (!queueWebSocket) return false;
    if (!canSendStageControl()) return false;

    const selectedStage = getSelectedRemoteStage();
    if (!selectedStage) {
        setStageRemoteLyricsStatus(t('queue.stage_lyrics_choose_target'));
        updateStageRemoteLyricsUi();
        return false;
    }

    const sent = queueWebSocket.send({
        type: 'stage_command',
        data: {
            command: 'set_background_media_enabled',
            source: 'queue',
            target_stage_id: selectedStage.stage_id,
            background_media_enabled: Boolean(nextEnabled),
        },
        timestamp: Date.now(),
    });
    if (!sent) {
        alert(t('queue.stage_offline'));
        return false;
    }

    stageRemoteLyricsBackgroundEnabled = Boolean(nextEnabled);
    stageRemoteLyricsApplyPending = true;
    stageRemoteLyricsPendingStageId = selectedStage.stage_id;
    setStageRemoteLyricsStatus(t('queue.stage_lyrics_applying', { name: getRemoteStageDisplayLabel(selectedStage) }));
    updateStageRemoteLyricsUi();
    window.clearTimeout(stageRemoteLyricsAckTimer);
    stageRemoteLyricsAckTimer = window.setTimeout(() => {
        clearRemoteLyricsApplyPending(t('queue.stage_lyrics_apply_timeout'));
    }, 7000);
    return true;
}

function sendRemoteLyricsApply({ override = false } = {}) {
    if (!queueWebSocket) return false;
    if (!canSendStageControl()) return false;

    const selectedStage = getSelectedRemoteStage();
    if (!selectedStage) {
        setStageRemoteLyricsStatus(t('queue.stage_lyrics_choose_target'));
        updateStageRemoteLyricsUi();
        return false;
    }

    const presetId = Number(stageRemoteLyricsPresetSelect?.value || 0) || null;

    const lyricsEnabled = Boolean(stageRemoteLyricsEnabledToggle?.checked);
    const backgroundMediaEnabled = Boolean(stageRemoteLyricsBackgroundEnabledToggle?.checked);
    const payload = {
        command: 'apply_lyrics_settings',
        source: 'queue',
        target_stage_id: selectedStage.stage_id,
        lyrics_enabled: lyricsEnabled,
        background_media_enabled: backgroundMediaEnabled,
        preset_id: presetId,
        override: Boolean(override),
    };

    if (override) {
        const sizeVw = Number(stageRemoteLyricsSizeSlider?.value || 4.5);
        const lineWidthPct = Number(stageRemoteLyricsWidthSlider?.value || 85);
        payload.size_vw = Number.isFinite(sizeVw) ? sizeVw : 4.5;
        payload.line_width_pct = Number.isFinite(lineWidthPct) ? Math.round(lineWidthPct) : 85;
    }

    const sent = queueWebSocket.send({
        type: 'stage_command',
        data: payload,
        timestamp: Date.now(),
    });
    if (!sent) {
        setStageRemoteLyricsStatus(t('queue.stage_offline'));
        return false;
    }

    stageRemoteLyricsApplyPending = true;
    stageRemoteLyricsPendingStageId = selectedStage.stage_id;
    setStageRemoteLyricsStatus(t('queue.stage_lyrics_applying', { name: getRemoteStageDisplayLabel(selectedStage) }));
    updateStageRemoteLyricsUi();
    window.clearTimeout(stageRemoteLyricsAckTimer);
    stageRemoteLyricsAckTimer = window.setTimeout(() => {
        clearRemoteLyricsApplyPending(t('queue.stage_lyrics_apply_timeout'));
    }, 7000);
    return true;
}

if (stageRemoteLyricsSettingsBtn) {
    stageRemoteLyricsSettingsBtn.addEventListener('click', () => {
        if (!isAdminUser) {
            sendStageLyricsEnabled(!stageRemoteLyricsEnabled, { requireLyricsTrack: true });
            return;
        }
        if (!queueWebSocket) return;
        if (!canSendStageControl()) return;
        setRemoteLyricsSettingsPanelOpen(!stageRemoteLyricsSettingsOpen);
    });
}

stageRemoteStageRefreshBtn?.addEventListener('click', () => {
    if (!requestStagePresenceSnapshot()) {
        setStageRemoteLyricsStatus(t('queue.stage_offline'));
    } else {
        setStageRemoteLyricsStatus(t('queue.stage_lyrics_refreshing'));
    }
});

stageRemoteStageSelect?.addEventListener('change', updateStageRemoteLyricsUi);
stageRemoteLyricsPresetSelect?.addEventListener('change', () => {
    syncRemoteLyricsControls(getSelectedRemoteLyricsPreset()?.settings || {});
    updateStageRemoteLyricsUi();
});
stageRemoteLyricsEnabledToggle?.addEventListener('change', () => {
    const nextEnabled = Boolean(stageRemoteLyricsEnabledToggle.checked);
    if (!sendStageLyricsEnabled(nextEnabled)) {
        stageRemoteLyricsEnabledToggle.checked = stageRemoteLyricsEnabled;
    }
});
stageRemoteLyricsBackgroundEnabledToggle?.addEventListener('change', () => {
    const nextEnabled = Boolean(stageRemoteLyricsBackgroundEnabledToggle.checked);
    if (!sendStageBackgroundEnabled(nextEnabled)) {
        stageRemoteLyricsBackgroundEnabledToggle.checked = stageRemoteLyricsBackgroundEnabled;
    }
});
let stageRemoteLyricsSlidersTouched = false;
[stageRemoteLyricsSizeSlider, stageRemoteLyricsWidthSlider].forEach((slider) => {
    slider?.addEventListener('input', () => {
        stageRemoteLyricsSlidersTouched = true;
        updateRemoteLyricsSliderLabels();
    });
});

// Without a preset there is nothing else to apply, so the sliders always count.
stageRemoteLyricsApplyBtn?.addEventListener('click', () => {
    const hasPreset = Number(stageRemoteLyricsPresetSelect?.value || 0) > 0;
    if (sendRemoteLyricsApply({ override: stageRemoteLyricsSlidersTouched || !hasPreset })) {
        stageRemoteLyricsSlidersTouched = false;
    }
});

stageRemoteLyricsOverrideBtn?.addEventListener('click', () => {
    sendRemoteLyricsApply({ override: true });
});

function sendStageVocalsVolume(nextVolume) {
    if (!queueWebSocket || !stageRemoteCanControl || !stageRemoteVocalsAvailable) {
        return false;
    }

    const clampedVolume = Math.max(0, Math.min(1, nextVolume));
    const commands = [];

    if (clampedVolume > 0 && !stageRemoteVocalsEnabled) {
        commands.push({
            command: 'set_vocals_enabled',
            payload: { vocals_enabled: true },
        });
    }

    commands.push({
        command: 'set_vocals_volume',
        payload: { vocals_volume: clampedVolume },
    });

    if (clampedVolume === 0 && stageRemoteVocalsEnabled) {
        commands.push({
            command: 'set_vocals_enabled',
            payload: { vocals_enabled: false },
        });
    }

    let sent = false;
    commands.forEach(({ command, payload }) => {
        sent = queueWebSocket.send({
            type: 'stage_command',
            data: {
                command,
                source: 'queue',
                ...payload,
            },
            timestamp: Date.now(),
        }) || sent;
    });

    if (sent) {
        stageRemoteVocalsVolume = clampedVolume;
        if (clampedVolume > 0) {
            stageRemoteVocalsLastVolume = clampedVolume;
            stageRemoteVocalsEnabled = true;
        } else {
            stageRemoteVocalsEnabled = false;
        }
        updateStageRemoteVocalsUi();
    }

    return sent;
}

function toggleStageVocalsEnabled() {
    if (!queueWebSocket) return false;
    if (!canSendStageControl()) return false;
    if (!stageRemoteVocalsAvailable) {
        alert(t('queue.no_vocals_track'));
        return false;
    }

    const nextEnabled = !stageRemoteVocalsEnabled;
    const fallbackVolume = stageRemoteVocalsLastVolume > 0 ? stageRemoteVocalsLastVolume : 1.0;
    const nextVolume = nextEnabled && stageRemoteVocalsVolume <= 0 ? fallbackVolume : stageRemoteVocalsVolume;

    const sent = queueWebSocket.send({
        type: 'stage_command',
        data: {
            command: 'set_vocals_enabled',
            source: 'queue',
            vocals_enabled: nextEnabled,
        },
        timestamp: Date.now(),
    });

    if (!sent) {
        alert(t('queue.stage_offline'));
        return false;
    }

    stageRemoteVocalsEnabled = nextEnabled;
    if (nextEnabled && nextVolume !== stageRemoteVocalsVolume) {
        stageRemoteVocalsVolume = nextVolume;
        if (nextVolume > 0) {
            stageRemoteVocalsLastVolume = nextVolume;
        }
        queueWebSocket.send({
            type: 'stage_command',
            data: {
                command: 'set_vocals_volume',
                source: 'queue',
                vocals_volume: nextVolume,
            },
            timestamp: Date.now(),
        });
    }
    updateStageRemoteVocalsUi();
    return true;
}

if (stageRemoteVocalsToggleBtn) {
    stageRemoteVocalsToggleBtn.addEventListener('click', () => {
        toggleStageVocalsEnabled();
    });
}

if (stageRemoteVocalsVolumeSlider) {
    stageRemoteVocalsVolumeSlider.addEventListener('input', () => {
        const nextVolume = Number(stageRemoteVocalsVolumeSlider.value) / 100;
        const sent = sendStageVocalsVolume(Number.isFinite(nextVolume) ? nextVolume : stageRemoteVocalsVolume);
        if (!sent) {
            updateStageRemoteVocalsUi();
        }
    });
}

// WebSocket event handlers
window.addEventListener('queue_item_added', (event) => {
    if (!upsertQueueItemState(event.detail)) {
        refreshQueue(true);
    }
});

window.addEventListener('queue_item_updated', (event) => {
    if (!upsertQueueItemState(event.detail)) {
        refreshQueue(true);
    }
});

window.addEventListener('queue_item_progress', (event) => {
    if (!patchQueueItemProgressState(event.detail)) {
        refreshQueue(true);
    }
});

window.addEventListener('queue_item_removed', (event) => {
    if (!removeQueueItemState(event.detail?.id)) {
        refreshQueue(true);
        return;
    }
    scheduleProcessingLineRefresh();
});

window.addEventListener('queue_cleared', () => {
    updateQueueState((queue) => queue.filter((item) => item.status === 'playing'));
});

window.addEventListener('current_item_changed', (event) => {
    handleCurrentItemChanged(event.detail);
});

window.addEventListener('queue_item_failed', (event) => {
    const { id, error } = event.detail;
    
    // Show error notification
    const notification = document.createElement('div');
    notification.className = 'fixed bottom-36 right-4 bg-error/90 text-on-error px-4 py-3 rounded-lg shadow-lg max-w-md z-50 animate-slide-in';
    notification.innerHTML = `
        <div class="flex items-start gap-3">
            <span class="material-symbols-outlined">error</span>
            <div>
                <p class="font-medium">${t('queue.processing_failed')}</p>
                <p class="text-sm opacity-90">${escapeHtml(error)}</p>
            </div>
        </div>
    `;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.transition = 'all 0.3s ease-out';
        notification.style.opacity = '0';
        notification.style.transform = 'translateX(100%)';
        setTimeout(() => notification.remove(), 300);
    }, 5000);
    
    updateQueueState((queue) => queue.map((item) => {
        if (item.id !== Number(id)) {
            return item;
        }
        return {
            ...item,
            status: 'failed',
            error,
            processing_progress: null,
            processing_label: null,
        };
    }));
});

window.addEventListener('stage_state_update', (event) => {
    setNowProgressClock(event.detail);
    const isPaused = event.detail?.is_paused;
    if (typeof isPaused === 'boolean') {
        stageRemotePaused = isPaused;
        updateStageRemotePlayPauseUi();
    }
    const currentTime = event.detail?.current_time;
    if (typeof currentTime === 'number' && Number.isFinite(currentTime)) {
        stageRemoteCurrentTime = Math.max(0, currentTime);
    }
    const vocalsEnabled = event.detail?.vocals_enabled;
    if (typeof vocalsEnabled === 'boolean') {
        stageRemoteVocalsEnabled = vocalsEnabled;
    }
    const vocalsVolume = event.detail?.vocals_volume;
    if (typeof vocalsVolume === 'number' && Number.isFinite(vocalsVolume)) {
        stageRemoteVocalsVolume = Math.max(0, Math.min(1, vocalsVolume));
        if (stageRemoteVocalsVolume > 0) {
            stageRemoteVocalsLastVolume = stageRemoteVocalsVolume;
        }
    }
    const lyricsEnabled = event.detail?.lyrics_enabled;
    if (typeof lyricsEnabled === 'boolean') {
        stageRemoteLyricsEnabled = lyricsEnabled;
    }
    const pitchSemitones = event.detail?.pitch_semitones;
    if (Number.isInteger(pitchSemitones)) {
        stageRemotePitchSemitones = pitchSemitones;
    }
    const tempo = event.detail?.tempo;
    if (typeof tempo === 'number' && Number.isFinite(tempo)) {
        stageRemoteTempo = tempo;
    }
    const lyricsOffsetMs = event.detail?.lyrics_offset_ms;
    if (
        Number.isInteger(lyricsOffsetMs)
        && stageRemoteMediaId !== null
        && event.detail?.lyrics_offset_media_id === stageRemoteMediaId
    ) {
        stageRemoteLyricsOffsetMs = lyricsOffsetMs;
    }
    if (typeof event.detail?.xmas_theme === 'boolean') {
        stageRemoteXmasTheme = event.detail.xmas_theme;
    }
    updateStageRemoteVocalsUi();
    updateStageRemoteLyricsUi();
    updateStageRemoteSeekForwardUi();
    updateStageRemoteXmasUi();
});

function updateStageRemoteXmasUi() {
    const toggle = document.getElementById('stage-remote-xmas-toggle');
    if (!toggle) {
        return;
    }
    toggle.setAttribute('aria-checked', String(stageRemoteXmasTheme));
    toggle.disabled = !(queueWebSocket && queueWebSocket.isConnected);
}

document.getElementById('stage-remote-xmas-toggle')?.addEventListener('click', () => {
    const sent = queueWebSocket.send({
        type: 'stage_command',
        data: { command: 'set_xmas_theme', source: 'queue', enabled: !stageRemoteXmasTheme },
        timestamp: Date.now(),
    });
    if (!sent) {
        alert(t('queue.stage_offline'));
    }
});

document.querySelectorAll('.xmas-toggle-icon').forEach((element) => {
    element.innerHTML = window.ParaokeXmasIcons?.get('star') || '';
});
document.querySelectorAll('#reaction-bar [data-reaction]').forEach((button) => {
    button.innerHTML = window.ParaokeXmasIcons?.get(button.dataset.reaction) || '';
});

function formatClock(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(total / 60);
    return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}

function setNowProgressClock(detail) {
    if (!detail) {
        return;
    }
    const time = Number.isFinite(detail.estimated_time) ? detail.estimated_time : detail.current_time;
    if (typeof time === 'number' && Number.isFinite(time)) {
        nowProgressClock.time = Math.max(0, time);
        nowProgressClock.at = performance.now();
    }
    if (typeof detail.is_paused === 'boolean') {
        nowProgressClock.paused = detail.is_paused;
    }
    if ('duration' in detail) {
        nowProgressClock.duration = Number.isFinite(detail.duration) && detail.duration > 0 ? detail.duration : null;
    }
    if ('lyrics_start' in detail) {
        nowProgressClock.lyricsStart = Number.isFinite(detail.lyrics_start) && detail.lyrics_start >= 0 ? detail.lyrics_start : null;
    }
    updateNowProgressUi();
}


function renderNowProgressHtml() {
    return `
                <div class="queue-now-progress" hidden>
                    <div class="queue-now-progress-track" role="slider" tabindex="0" aria-label="${escapeHtml(t('queue.song_position'))}" aria-valuemin="0">
                        <div class="queue-now-progress-rail"><div class="queue-now-progress-fill"></div></div>
                        <div class="queue-now-progress-thumb"></div>
                    </div>
                    <span class="queue-now-progress-time"></span>
                </div>
                <button type="button" class="queue-skip-lyrics" hidden><span class="material-symbols-outlined text-base">skip_next</span>${escapeHtml(t('queue.skip_to_lyrics'))}</button>`;
}

function nowProgressPosition() {
    const { duration } = nowProgressClock;
    if (!duration) {
        return 0;
    }
    if (nowProgressScrub) {
        return nowProgressScrub.fraction * duration;
    }
    const tempo = Number.isFinite(stageRemoteTempo) && stageRemoteTempo > 0 ? stageRemoteTempo : 1;
    const elapsed = nowProgressClock.paused ? 0 : (performance.now() - nowProgressClock.at) / 1000 * tempo;
    return Math.min(duration, nowProgressClock.time + elapsed);
}

function scrubFractionFor(event, track) {
    const rect = track.getBoundingClientRect();
    if (!rect.width) {
        return nowProgressScrub?.fraction ?? 0;
    }
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
}

function currentScrubTrack() {
    if (nowProgressScrub?.track?.isConnected) {
        return nowProgressScrub.track;
    }
    // The queue row re-renders on updates; find its replacement in the same panel.
    const scope = nowProgressScrub?.inRemote ? '#queue-remote' : '#queue-list';
    return document.querySelector(`${scope} .queue-now-progress-track`);
}

document.addEventListener('pointerdown', (event) => {
    const track = event.target.closest?.('.queue-now-progress-track');
    if (!track || !nowProgressClock.duration || event.button > 0) {
        return;
    }
    if (!canSendStageControl()) {
        return;
    }
    event.preventDefault();
    nowProgressScrub = {
        pointerId: event.pointerId,
        track,
        inRemote: Boolean(track.closest('#queue-remote')),
        fraction: scrubFractionFor(event, track),
    };
    updateNowProgressUi();
});

window.addEventListener('pointermove', (event) => {
    if (!nowProgressScrub || event.pointerId !== nowProgressScrub.pointerId) {
        return;
    }
    const track = currentScrubTrack();
    if (track) {
        nowProgressScrub.track = track;
        nowProgressScrub.fraction = scrubFractionFor(event, track);
        updateNowProgressUi();
    }
});

window.addEventListener('pointerup', (event) => {
    if (!nowProgressScrub || event.pointerId !== nowProgressScrub.pointerId) {
        return;
    }
    const seekTime = nowProgressScrub.fraction * (nowProgressClock.duration || 0);
    nowProgressScrub = null;
    sendStageSeekTo(seekTime);
    updateNowProgressUi();
});

window.addEventListener('pointercancel', (event) => {
    if (nowProgressScrub && event.pointerId === nowProgressScrub.pointerId) {
        nowProgressScrub = null;
        updateNowProgressUi();
    }
});

document.addEventListener('keydown', (event) => {
    const track = event.target.closest?.('.queue-now-progress-track');
    if (!track || !nowProgressClock.duration) {
        return;
    }
    const step = event.key === 'ArrowRight' ? NOW_PROGRESS_KEY_STEP_SECONDS : event.key === 'ArrowLeft' ? -NOW_PROGRESS_KEY_STEP_SECONDS : 0;
    if (!step) {
        return;
    }
    event.preventDefault();
    sendStageSeekTo(Math.min(nowProgressClock.duration, nowProgressPosition() + step));
});

document.addEventListener('click', (event) => {
    const button = event.target.closest?.('.queue-skip-lyrics');
    if (!button || nowProgressClock.lyricsStart === null) {
        return;
    }
    sendStageSeekTo(nowProgressClock.lyricsStart - SKIP_TO_LYRICS_LEAD_SECONDS);
});

function updateNowProgressUi() {
    const remoteSlot = document.getElementById('remote-now-progress');
    if (remoteSlot && !remoteSlot.childElementCount) {
        remoteSlot.innerHTML = renderNowProgressHtml();
    }
    const { duration, lyricsStart } = nowProgressClock;
    const visible = Boolean(duration) && stageRemoteHasPlayingItem;
    const position = nowProgressPosition();
    const percent = visible ? `${(position / duration) * 100}%` : '0%';
    const label = visible ? `${formatClock(position)} / ${formatClock(duration)}` : '';
    document.querySelectorAll('.queue-now-progress').forEach((element) => {
        element.hidden = !visible;
        element.classList.toggle('is-scrubbing', Boolean(nowProgressScrub));
        if (!visible) {
            return;
        }
        element.querySelector('.queue-now-progress-fill').style.width = percent;
        element.querySelector('.queue-now-progress-thumb').style.left = percent;
        element.querySelector('.queue-now-progress-time').textContent = label;
        const track = element.querySelector('.queue-now-progress-track');
        track.setAttribute('aria-valuemax', String(Math.round(duration)));
        track.setAttribute('aria-valuenow', String(Math.round(position)));
        track.setAttribute('aria-valuetext', label);
    });
    const showSkip = visible
        && !nowProgressScrub
        && lyricsStart !== null
        && lyricsStart - position > SKIP_TO_LYRICS_MIN_GAP_SECONDS;
    document.querySelectorAll('.queue-skip-lyrics').forEach((button) => {
        button.hidden = !showSkip;
    });
}

window.setInterval(() => {
    if (!document.hidden) {
        updateNowProgressUi();
    }
}, 1000);

window.addEventListener('stage_time_update', (event) => {
    setNowProgressClock(event.detail);
    const currentTime = event.detail?.current_time;
    if (typeof currentTime === 'number' && Number.isFinite(currentTime)) {
        stageRemoteCurrentTime = Math.max(0, currentTime);
    }
    const isPaused = event.detail?.is_paused;
    if (typeof isPaused === 'boolean') {
        stageRemotePaused = isPaused;
        updateStageRemotePlayPauseUi();
    }
    updateStageRemoteSeekForwardUi();
});

window.addEventListener('lyrics_settings_ack', (event) => {
    const detail = event.detail || {};
    if (!stageRemoteLyricsApplyPending) {
        return;
    }
    if (detail.stage_id !== stageRemoteLyricsPendingStageId) {
        return;
    }
    if (detail.applied_settings) {
        syncRemoteLyricsControls(detail.applied_settings);
    } else if (detail.size_vw !== undefined || detail.line_width_pct !== undefined || detail.background_media_enabled !== undefined) {
        syncRemoteLyricsControls({
            sizeVw: detail.size_vw,
            lineWidthPct: detail.line_width_pct,
            backgroundMediaEnabled: detail.background_media_enabled,
        });
    }
    const stageName = getRemoteStageDisplayLabel(getSelectedRemoteStage());
    clearRemoteLyricsApplyPending(
        detail.ok
            ? t('queue.stage_lyrics_applied', { name: stageName })
            : (detail.error || t('queue.stage_lyrics_apply_failed'))
    );
});

function startQueueRefresh({ fast = false } = {}) {
    const intervalMs = fast ? 5000 : 15000;
    if (refreshInterval) clearInterval(refreshInterval);
    refreshInterval = setInterval(() => {
        if (document.visibilityState === 'visible') {
            refreshQueue();
            refreshPresenceFallback();
        }
    }, intervalMs);

    if (queueRecoveryTimeout) {
        clearTimeout(queueRecoveryTimeout);
        queueRecoveryTimeout = null;
    }

    if (fast) {
        queueRecoveryTimeout = setTimeout(() => {
            if (!queueWebSocket || !queueWebSocket.isConnected) {
                startQueueRefresh({ fast: false });
            }
        }, 30000);
    }
}

refreshDemucsHealth();
updateStageRemotePlayPauseUi();
updateStageRemoteVocalsUi();
refreshQueue(true);

// Pause refresh during search interactions
searchInput.addEventListener('focus', () => {
    if (refreshInterval) clearInterval(refreshInterval);
});

searchInput.addEventListener('blur', () => {
    // Only resume if not connected via WebSocket
    if (!queueWebSocket || !queueWebSocket.isConnected) {
        setTimeout(startQueueRefresh, 2000);
    }
});

// Clear search results when input is cleared
searchInput.addEventListener('input', (e) => {
    if (e.target.value.trim() === '') {
        searchResults.innerHTML = '';
    }
});

const QUEUE_HISTORY_LIMIT = 5;

// History API is newest-first with repeat plays; show each song once, oldest first.
function uniquePlayedSongs(history, limit) {
    const seen = new Set();
    const unique = [];
    for (const entry of Array.isArray(history) ? history : []) {
        const key = entry.media_id != null ? `m${entry.media_id}` : `t${(entry.title || '').toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        unique.push(entry);
        if (unique.length >= limit) break;
    }
    return unique.reverse();
}
const queueHistoryList = document.getElementById('queue-history-list');
let queueHistoryRefreshTimer = null;

function formatHistoryTime(value) {
    const playedAt = new Date(`${value}${String(value).endsWith('Z') ? '' : 'Z'}`);
    if (Number.isNaN(playedAt.getTime())) {
        return '';
    }
    return playedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function renderPlayHistory(entries) {
    if (!queueHistoryList) {
        return;
    }
    entries = uniquePlayedSongs(entries, QUEUE_HISTORY_LIMIT);
    queueHistoryList.classList.toggle('hidden', !entries.length);
    if (!entries.length) {
        queueHistoryList.innerHTML = '';
        return;
    }
    const clearButton = isAdminUser
        ? `<button type="button" id="queue-history-clear" class="self-end rounded-full px-2 py-0.5 text-[11px] font-bold text-secondary transition-colors hover:bg-secondary/10">${escapeHtml(t('queue.clear_history'))}</button>`
        : '';
    const rows = entries.map((entry) => {
        const thumbnail = escapeHtml(appUrl(entry.thumbnail || '/static/karaoke-icon.png'));
        const details = [
            entry.requested_by_name,
            formatHistoryTime(entry.played_at),
            entry.outcome === 'skipped' ? t('queue.history_skipped') : null,
        ].filter(Boolean).map((part) => escapeHtml(part)).join(' • ');
        return `<article class="queue-history-entry flex items-center gap-3 rounded-xl bg-surface-container px-3 py-2 opacity-70 ${entry.media_id ? 'cursor-pointer' : ''}" data-history-id="${entry.id}">
            <img src="${thumbnail}" alt="" class="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" decoding="async" />
            <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(entry.title)}</p>
                <p class="truncate text-[11px] text-on-surface-variant">${[entry.artist ? escapeHtml(entry.artist) : null, details || null].filter(Boolean).join(' • ')}</p>
            </div>
        </article>`;
    }).join('');
    queueHistoryList.innerHTML = `<details id="queue-history-details" class="queue-history" ${queueHistoryExpanded ? 'open' : ''}>
        <summary class="flex min-h-10 items-center justify-between gap-2 rounded-xl px-1">
            <span class="queue-section-label">${escapeHtml(t('queue.played_count', { count: entries.length }))}</span>
            <span class="material-symbols-outlined queue-history-chevron text-on-surface-variant transition-transform">expand_more</span>
        </summary>
        <div class="mt-2 flex flex-col gap-2">${rows}${clearButton}</div>
    </details>`;
    const details = document.getElementById('queue-history-details');
    details?.addEventListener('toggle', () => {
        queueHistoryExpanded = details.open;
    });
    document.getElementById('queue-history-clear')?.addEventListener('click', clearPlayHistory);
    queueHistoryList.querySelectorAll('.queue-history-entry').forEach((row) => {
        const entry = entries.find((candidate) => String(candidate.id) === row.dataset.historyId);
        if (!entry?.media_id) {
            return;
        }
        row.addEventListener('click', () => {
            openQueueItemSheet(entry.title, entry.requested_by_name || entry.artist || '', [
                { icon: 'replay', label: t('queue.sing_again'), primary: true, run: (button) => singHistoryEntryAgain(entry, button) },
            ]);
        });
    });
}

async function refreshPlayHistory() {
    if (!queueHistoryList) {
        return;
    }
    try {
        const response = await fetch(`${API_BASE}/api/queue/history`);
        if (!response.ok) {
            return;
        }
        renderPlayHistory(await response.json());
    } catch (error) {
        logger.warn('Play history refresh failed:', error);
    }
}

function schedulePlayHistoryRefresh() {
    if (queueHistoryRefreshTimer) {
        clearTimeout(queueHistoryRefreshTimer);
    }
    queueHistoryRefreshTimer = setTimeout(refreshPlayHistory, 500);
}

async function queueSurpriseSong(button) {
    button.disabled = true;
    try {
        const pickResponse = await fetch(`${API_BASE}/api/queue/surprise`);
        const pick = await pickResponse.json().catch(() => ({}));
        if (!pickResponse.ok) {
            showQueueToast(pickResponse.status === 404 ? t('queue.surprise_none') : (pick.detail || t('media.queue_failed')));
            return;
        }
        const response = await fetch(`${API_BASE}/api/queue/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                media_item_id: pick.media_item_id,
                title: pick.title,
                artist: pick.artist || undefined,
                is_karaoke: false,
            }),
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            showQueueToast(error.detail || t('media.queue_failed'));
            return;
        }
        const item = await response.json();
        try {
            await fetch(`${API_BASE}/api/queue/${item.id}/process`, { method: 'POST' });
        } catch (processError) {
            logger.warn('Processing trigger failed (will be retried):', processError);
        }
        showQueueToast(t('queue.surprise_added', { title: pick.title }));
        refreshQueue(true);
    } catch (error) {
        showQueueToast(error.message || t('media.queue_failed'));
    } finally {
        button.disabled = false;
    }
}

document.getElementById('surprise-btn')?.addEventListener('click', (event) => {
    queueSurpriseSong(event.currentTarget);
});

async function singHistoryEntryAgain(entry, button) {
    if (!entry?.media_id) {
        return;
    }
    button.disabled = true;
    try {
        const response = await fetch(`${API_BASE}/api/queue/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                media_item_id: entry.media_id,
                title: entry.title,
                artist: entry.artist,
                is_karaoke: entry.is_karaoke,
            }),
        });
        if (response.status === 409) {
            const error = await response.json().catch(() => ({}));
            showQueueToast(error.detail || t('media.queue_failed'));
            return;
        }
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || t('media.queue_failed'));
        }
        const item = await response.json();
        try {
            await fetch(`${API_BASE}/api/queue/${item.id}/process`, { method: 'POST' });
        } catch (processError) {
            logger.warn('Processing trigger failed (will be retried):', processError);
        }
        showQueueToast(t('queue.sing_again_added'));
        refreshQueue(true);
    } catch (error) {
        alert(error.message);
    } finally {
        button.disabled = false;
    }
}

async function clearPlayHistory() {
    if (!confirm(t('queue.confirm_clear_history'))) {
        return;
    }
    try {
        const response = await fetch(`${API_BASE}/api/queue/history`, { method: 'DELETE' });
        if (!response.ok) {
            throw new Error(`Clear history failed: ${response.status}`);
        }
        renderPlayHistory([]);
    } catch (error) {
        logger.warn('Clear history failed:', error);
        alert(t('queue.clear_history_failed'));
    }
}

window.addEventListener('current_item_changed', schedulePlayHistoryRefresh);
window.addEventListener('history_cleared', () => renderPlayHistory([]));
window.addEventListener('lyrics_updated', (event) => {
    const mediaId = event.detail?.media_id;
    if (mediaId === stageRemoteLyricsRedoMediaId) {
        stageRemoteLyricsRedoMediaId = null;
        stageRemoteLyricsFixMessage = event.detail?.updated ? t('queue.lyrics_redo_done') : t('queue.lyrics_redo_none');
    }
    refreshQueue(true);
});
refreshPlayHistory();

const REACTION_CLIENT_COOLDOWN_MS = 350;
let lastReactionSentAt = 0;

function updateReactionBar() {
    const bar = document.getElementById('reaction-bar');
    if (!bar) return;
    bar.classList.toggle('hidden', !stageRemoteHasPlayingItem);
    document.body.classList.toggle('has-reaction-bar', stageRemoteHasPlayingItem);
}

document.getElementById('reaction-bar')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reaction]');
    if (!button) return;
    const now = Date.now();
    if (now - lastReactionSentAt < REACTION_CLIENT_COOLDOWN_MS) return;
    const sent = queueWebSocket?.send({
        type: 'reaction',
        data: { reaction: button.dataset.reaction, name: getCurrentSingerName() },
    });
    if (!sent) return;
    lastReactionSentAt = now;
    popReactionButton(button);
});

const REACTION_POP_COLORS = ['#ff4d6d', '#ffd84f', '#3ce36a', '#9fe7ff', '#ffffff'];

function popReactionButton(button) {
    button.classList.remove('is-sent');
    // Restart the pop animation on quick repeat taps.
    void button.offsetWidth;
    button.classList.add('is-sent');
    window.setTimeout(() => button.classList.remove('is-sent'), 450);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const burst = document.createElement('span');
    burst.className = 'reaction-bar__burst';
    for (let index = 0; index < 8; index += 1) {
        const angle = (index / 8) * Math.PI * 2 + Math.random() * 0.4;
        const distance = 22 + Math.random() * 12;
        const dot = document.createElement('span');
        dot.style.background = REACTION_POP_COLORS[index % REACTION_POP_COLORS.length];
        dot.style.setProperty('--dx', `${(Math.cos(angle) * distance).toFixed(1)}px`);
        dot.style.setProperty('--dy', `${(Math.sin(angle) * distance).toFixed(1)}px`);
        burst.appendChild(dot);
    }
    button.appendChild(burst);
    window.setTimeout(() => burst.remove(), 600);
}
