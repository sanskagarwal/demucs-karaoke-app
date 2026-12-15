// Host page: stage shortcuts, processing line, party prep and list cleanup (admin only).
const appUrl = window.KaraokeURLs?.appUrl || ((path) => path);
const t = window.KaraokeI18n?.t?.bind(window.KaraokeI18n) || ((key) => key);

const TASK_LINE_API = appUrl('/api/tasks/line');
const TASKS_API = appUrl('/api/tasks');
const PARTY_PREP_API = appUrl('/api/party-prep');
const QUEUE_CLEAR_API = appUrl('/api/queue/clear');
const HISTORY_CLEAR_API = appUrl('/api/queue/history');
const PROCESSING_POLL_MS = 3000;
const PARTY_PREP_POLL_MS = 4000;
const RUNNING_TASK_STATUSES = ['downloading', 'processing'];

const processingList = document.getElementById('host-processing-list');
const processingEmpty = document.getElementById('host-processing-empty');
const failedBlock = document.getElementById('host-failed');
const failedList = document.getElementById('host-failed-list');
const partyPrepSongs = document.getElementById('party-prep-songs');
const partyPrepStartBtn = document.getElementById('party-prep-start');
const partyPrepCancelBtn = document.getElementById('party-prep-cancel');
const partyPrepSummary = document.getElementById('party-prep-summary');
const partyPrepList = document.getElementById('party-prep-list');
const clearQueueBtn = document.getElementById('host-clear-queue');
const clearHistoryBtn = document.getElementById('host-clear-history');
const clearFailedBtn = document.getElementById('host-clear-failed');
const resetPartyBtn = document.getElementById('host-reset-party');
const hostToast = document.getElementById('host-toast');
const hostToastIcon = document.getElementById('host-toast-icon');
const hostToastText = document.getElementById('host-toast-text');

const PARTY_PREP_STATUS_STYLES = {
    pending: 'text-on-surface-variant',
    searching: 'text-secondary',
    processing: 'text-secondary',
    ready: 'text-primary',
    skipped: 'text-primary',
    failed: 'text-error',
    canceled: 'text-on-surface-variant',
};

let processingPollTimer = null;
let partyPrepPollTimer = null;
let partyPrepRunning = false;
let hostToastTimer = null;

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text ?? '';
    return div.innerHTML;
}

function showHostToast(message, isError = false) {
    if (!hostToast) {
        return;
    }
    hostToastText.textContent = message;
    hostToastIcon.textContent = isError ? 'error' : 'check_circle';
    hostToastIcon.classList.toggle('text-error', isError);
    hostToastIcon.classList.toggle('text-primary', !isError);
    hostToast.classList.toggle('border-error/30', isError);
    hostToast.classList.toggle('border-primary/30', !isError);
    hostToast.classList.remove('opacity-0', 'translate-y-3');
    hostToast.classList.add('opacity-100', 'translate-y-0');
    clearTimeout(hostToastTimer);
    hostToastTimer = setTimeout(() => {
        hostToast.classList.remove('opacity-100', 'translate-y-0');
        hostToast.classList.add('opacity-0', 'translate-y-3');
    }, 2500);
}

async function requestJson(url, options = {}) {
    const response = await fetch(url, { cache: 'no-store', ...options });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(typeof payload.detail === 'string' ? payload.detail : t('host.action_failed'));
    }
    return payload;
}

// ---- Processing line ----

function taskTitle(task) {
    const title = task.title || t('host.song_number', { id: task.id });
    return task.artist ? `${title} · ${task.artist}` : title;
}

function taskProgressLabel(task) {
    const live = task.live || {};
    const label = live.progress_label_key
        ? t(live.progress_label_key, live.progress_label_args || {})
        : (live.progress_label || task.stage || t('host.processing_starting'));
    const stepIndex = Number(live.progress_step_index);
    const stepTotal = Number(live.progress_step_total);
    if (Number.isFinite(stepIndex) && Number.isFinite(stepTotal) && stepIndex > 0 && stepTotal > 0) {
        return t('task.progress_step', { label, current: stepIndex, total: stepTotal });
    }
    return label;
}

function renderRequester(task) {
    return task.requester_name
        ? `<p class="truncate text-[11px] text-on-surface-variant">${escapeHtml(t('host.requested_by', { name: task.requester_name }))}</p>`
        : '';
}

function renderActiveTask(task) {
    const isRunning = RUNNING_TASK_STATUSES.includes(task.status);
    if (!isRunning) {
        return `<article class="flex items-center gap-3 rounded-xl bg-surface-container px-3 py-2" data-task-id="${task.id}" data-task-status="${escapeHtml(task.status)}">
            <span class="material-symbols-outlined text-lg text-on-surface-variant" aria-hidden="true">schedule</span>
            <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(taskTitle(task))}</p>
                ${renderRequester(task)}
            </div>
            <span class="shrink-0 text-[11px] font-bold text-on-surface-variant">${escapeHtml(t('host.waiting_ahead', { count: task.ahead }))}</span>
        </article>`;
    }
    const percent = Number(task.live?.progress_percent);
    const hasPercent = Number.isFinite(percent) && task.live?.progress_mode !== 'indeterminate';
    const clamped = hasPercent ? Math.max(0, Math.min(100, Math.round(percent))) : 0;
    return `<article class="rounded-xl border border-primary/30 bg-surface-container px-3 py-3" data-task-id="${task.id}" data-task-status="${escapeHtml(task.status)}">
        <div class="flex items-center gap-3">
            <span class="material-symbols-outlined animate-spin text-lg text-primary" aria-hidden="true">progress_activity</span>
            <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(taskTitle(task))}</p>
                ${renderRequester(task)}
            </div>
            <span class="shrink-0 text-[11px] font-bold uppercase tracking-widest text-primary">${escapeHtml(t('host.preparing_now'))}</span>
        </div>
        <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
            <div class="h-full rounded-full bg-primary transition-all duration-300 ease-out ${hasPercent ? '' : 'animate-pulse'}" style="width: ${hasPercent ? clamped : 100}%"></div>
        </div>
        <p class="mt-1 truncate text-[11px] text-on-surface-variant">${escapeHtml(taskProgressLabel(task))}${hasPercent ? ` · ${clamped}%` : ''}</p>
    </article>`;
}

function renderFailedTask(task) {
    return `<article class="rounded-xl bg-surface-container px-3 py-2" data-task-id="${task.id}" data-task-status="failed">
        <div class="flex items-center gap-3">
            <span class="material-symbols-outlined text-lg text-error" aria-hidden="true">error</span>
            <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(taskTitle(task))}</p>
                ${task.last_error_summary ? `<p class="line-clamp-2 text-[11px] text-error">${escapeHtml(task.last_error_summary)}</p>` : ''}
            </div>
        </div>
        <div class="mt-2 flex gap-2">
            <button type="button" data-action="retry-task" data-task-id="${task.id}" class="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary/15 px-3 text-xs font-bold text-primary transition hover:bg-primary/25 disabled:opacity-60">
                <span class="material-symbols-outlined text-sm" aria-hidden="true">refresh</span>${escapeHtml(t('host.retry'))}
            </button>
            <button type="button" data-action="remove-task" data-task-id="${task.id}" class="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-surface-container-highest px-3 text-xs font-bold text-on-surface transition hover:brightness-110 disabled:opacity-60">
                <span class="material-symbols-outlined text-sm" aria-hidden="true">delete</span>${escapeHtml(t('host.remove'))}
            </button>
        </div>
    </article>`;
}

function renderProcessingLine(line) {
    const active = Array.isArray(line?.active) ? line.active : [];
    const failed = Array.isArray(line?.failed) ? line.failed : [];
    processingList.innerHTML = active.map(renderActiveTask).join('');
    processingEmpty.classList.toggle('hidden', active.length > 0);
    failedList.innerHTML = failed.map(renderFailedTask).join('');
    failedBlock.classList.toggle('hidden', failed.length === 0);
}

function scheduleProcessingRefresh() {
    clearTimeout(processingPollTimer);
    processingPollTimer = setTimeout(refreshProcessingLine, PROCESSING_POLL_MS);
}

async function refreshProcessingLine() {
    clearTimeout(processingPollTimer);
    if (document.hidden) {
        return;
    }
    try {
        renderProcessingLine(await requestJson(TASK_LINE_API));
    } catch (error) {
        console.warn('Processing line refresh failed:', error);
    } finally {
        scheduleProcessingRefresh();
    }
}

async function retryTask(taskId) {
    await requestJson(`${TASKS_API}/${taskId}/retry`, { method: 'POST' });
    showHostToast(t('host.retry_started'));
}

async function removeTask(taskId) {
    await requestJson(`${TASKS_API}/${taskId}`, { method: 'DELETE' });
    showHostToast(t('host.task_removed'));
}

failedList?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) {
        return;
    }
    const taskId = Number(button.dataset.taskId);
    button.disabled = true;
    try {
        if (button.dataset.action === 'retry-task') {
            await retryTask(taskId);
        } else if (button.dataset.action === 'remove-task') {
            await removeTask(taskId);
        }
    } catch (error) {
        button.disabled = false;
        showHostToast(error.message, true);
    }
    refreshProcessingLine();
});

// ---- Party prep ----

function renderPartyPrep(state) {
    const items = Array.isArray(state?.items) ? state.items : [];
    partyPrepRunning = Boolean(state?.running);
    partyPrepStartBtn.disabled = partyPrepRunning;
    partyPrepCancelBtn.classList.toggle('hidden', !partyPrepRunning);
    partyPrepCancelBtn.classList.toggle('inline-flex', partyPrepRunning);
    const finished = items.filter((item) => ['ready', 'skipped'].includes(item.status)).length;
    partyPrepSummary.classList.toggle('hidden', !items.length);
    partyPrepSummary.textContent = t('prep.summary', { done: finished, total: items.length });
    partyPrepList.innerHTML = items.map((item) => {
        const isActive = ['searching', 'processing'].includes(item.status);
        const isDone = ['ready', 'skipped'].includes(item.status);
        const icon = isActive ? 'progress_activity' : (isDone ? 'check_circle' : (item.status === 'failed' ? 'error' : 'schedule'));
        const style = PARTY_PREP_STATUS_STYLES[item.status] || 'text-on-surface-variant';
        const detail = [
            t(`prep.status_${item.status}`),
            item.lyrics === 'auto' && item.status !== 'skipped' ? t('prep.lyrics_auto') : null,
            item.status === 'failed' ? item.detail : null,
        ].filter(Boolean).map((part) => escapeHtml(part)).join(' • ');
        return `<article class="flex items-center gap-3 rounded-xl bg-surface-container px-3 py-2">
            <span class="material-symbols-outlined text-lg ${style} ${isActive ? 'animate-spin' : ''}" aria-hidden="true">${icon}</span>
            <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(item.title || item.query)}</p>
                <p class="truncate text-[11px] ${style}">${detail}</p>
            </div>
        </article>`;
    }).join('');
}

function schedulePartyPrepRefresh() {
    clearTimeout(partyPrepPollTimer);
    partyPrepPollTimer = partyPrepRunning ? setTimeout(refreshPartyPrep, PARTY_PREP_POLL_MS) : null;
}

async function refreshPartyPrep() {
    clearTimeout(partyPrepPollTimer);
    if (document.hidden) {
        return;
    }
    try {
        renderPartyPrep(await requestJson(`${PARTY_PREP_API}/`));
    } catch (error) {
        console.warn('Party prep refresh failed:', error);
    }
    schedulePartyPrepRefresh();
}

async function sendPartyPrep(path, body) {
    return requestJson(`${PARTY_PREP_API}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
}

partyPrepStartBtn?.addEventListener('click', async () => {
    partyPrepStartBtn.disabled = true;
    try {
        renderPartyPrep(await sendPartyPrep('', { songs: partyPrepSongs.value }));
        partyPrepSongs.value = '';
        schedulePartyPrepRefresh();
        refreshProcessingLine();
    } catch (error) {
        partyPrepStartBtn.disabled = false;
        showHostToast(error.message, true);
    }
});

partyPrepCancelBtn?.addEventListener('click', async () => {
    try {
        renderPartyPrep(await sendPartyPrep('cancel'));
        schedulePartyPrepRefresh();
    } catch (error) {
        showHostToast(error.message, true);
    }
});

// ---- Clean up lists ----

async function clearList(button, { confirmKey, url, method, doneKey }) {
    if (!window.confirm(t(confirmKey))) {
        return;
    }
    button.disabled = true;
    try {
        await requestJson(url, { method });
        showHostToast(t(doneKey));
    } catch (error) {
        showHostToast(error.message, true);
    } finally {
        button.disabled = false;
    }
}

clearQueueBtn?.addEventListener('click', () => clearList(clearQueueBtn, {
    confirmKey: 'host.confirm_clear_queue',
    url: QUEUE_CLEAR_API,
    method: 'POST',
    doneKey: 'host.queue_cleared',
}));

clearHistoryBtn?.addEventListener('click', () => clearList(clearHistoryBtn, {
    confirmKey: 'host.confirm_clear_history',
    url: HISTORY_CLEAR_API,
    method: 'DELETE',
    doneKey: 'host.history_cleared',
}));

clearFailedBtn?.addEventListener('click', async () => {
    await clearList(clearFailedBtn, {
        confirmKey: 'host.confirm_clear_failed',
        url: `${TASKS_API}/clear-failed`,
        method: 'POST',
        doneKey: 'host.failed_cleared',
    });
    refreshProcessingLine();
});

// Reset = clear queue + recently played (the "sung tonight" markers) + failed tasks.
resetPartyBtn?.addEventListener('click', async () => {
    if (!window.confirm(t('host.confirm_reset_party'))) {
        return;
    }
    resetPartyBtn.disabled = true;
    try {
        await requestJson(QUEUE_CLEAR_API, { method: 'POST' });
        await requestJson(HISTORY_CLEAR_API, { method: 'DELETE' });
        await requestJson(`${TASKS_API}/clear-failed`, { method: 'POST' });
        showHostToast(t('host.party_reset'));
    } catch (error) {
        showHostToast(error.message, true);
    } finally {
        resetPartyBtn.disabled = false;
        refreshProcessingLine();
    }
});

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        refreshProcessingLine();
        refreshPartyPrep();
    }
});

refreshProcessingLine();
refreshPartyPrep();
