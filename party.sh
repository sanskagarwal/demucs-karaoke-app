#!/usr/bin/env bash
# Party mode launcher: runs the app and the Demucs service in the background
# without auto-reload, keeps the Mac awake, and survives closing the terminal.
#
#   ./party.sh start | stop | restart | status | logs
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
RUN_DIR="$ROOT/.party"
LOG_DIR="$ROOT/logs"
APP_PORT="${APP_PORT:-8000}"
DEMUCS_PORT="${DEMUCS_PORT:-8001}"
DEMUCS_DEVICE="${DEMUCS_DEVICE:-mps}"
# 8 GB Mac: one song at a time (download → separate → lyrics) so Demucs and Whisper never overlap.
export KARAOKE_PROCESSING_MAX_WORKERS="${KARAOKE_PROCESSING_MAX_WORKERS:-1}"
# Party guests only need English; overrides ENABLED_LOCALES in .env.
export ENABLED_LOCALES="${PARTY_LOCALES:-en}"
# Auto-lyrics use MLX Whisper, so WhisperX only needs the alignment model (skips ~6 s + RAM per song).
export WHISPERX_PRELOAD_MODELS="${WHISPERX_PRELOAD_MODELS:-align=en}"

mkdir -p "$RUN_DIR" "$LOG_DIR"

listener_pid() {
    lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -n 1 || true
}

wait_for_http() {
    local url="$1" name="$2"
    for _ in $(seq 1 90); do
        if curl -fsS -o /dev/null "$url" 2>/dev/null; then
            echo "  ✓ $name is up"
            return 0
        fi
        sleep 1
    done
    echo "  ✗ $name did not start in time; see ./party.sh logs" >&2
    return 1
}

print_urls() {
    local ip host
    ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "<mac-ip>")"
    host="$(scutil --get LocalHostName 2>/dev/null || hostname -s)"
    echo
    echo "  Stage (TV):   http://localhost:$APP_PORT/stage"
    echo "  Phones:       http://$ip:$APP_PORT/queue"
    echo "  Phones (alt): http://$host.local:$APP_PORT/queue"
    echo
}

start() {
    if [[ -n "$(listener_pid "$APP_PORT")" || -n "$(listener_pid "$DEMUCS_PORT")" ]]; then
        echo "Port $APP_PORT or $DEMUCS_PORT is already in use. Run './party.sh stop' (or stop the dev servers) first." >&2
        exit 1
    fi

    echo "Starting Demucs (device: $DEMUCS_DEVICE)…"
    (
        cd "$ROOT/demucs_svc"
        DEMUCS_DEVICE="$DEMUCS_DEVICE" nohup .venv/bin/uvicorn app:app \
            --host 0.0.0.0 --port "$DEMUCS_PORT" \
            >>"$LOG_DIR/party-demucs.log" 2>&1 &
        echo $! >"$RUN_DIR/demucs.pid"
    )

    echo "Starting Paraoke app…"
    (
        cd "$ROOT"
        nohup .venv/bin/uvicorn main:app \
            --host 0.0.0.0 --port "$APP_PORT" --timeout-graceful-shutdown 3 \
            >>"$LOG_DIR/party-app.log" 2>&1 &
        echo $! >"$RUN_DIR/app.pid"
    )

    wait_for_http "http://127.0.0.1:$DEMUCS_PORT/health" "Demucs"
    wait_for_http "http://127.0.0.1:$APP_PORT/queue" "App"

    # Keep the Mac awake while the app runs; the display may sleep (frees GPU for Demucs).
    nohup caffeinate -is -w "$(cat "$RUN_DIR/app.pid")" >/dev/null 2>&1 &
    echo $! >"$RUN_DIR/caffeinate.pid"

    print_urls
}

STOP_PIDS=()

stop_pid_file() {
    local file="$RUN_DIR/$1.pid"
    if [[ -f "$file" ]]; then
        local pid
        pid="$(cat "$file")"
        if [[ -n "$pid" ]]; then
            STOP_PIDS+=("$pid" $(pgrep -P "$pid" 2>/dev/null || true))
            kill "$pid" 2>/dev/null || true
        fi
        rm -f "$file"
    fi
}

stop() {
    STOP_PIDS=()
    stop_pid_file app
    stop_pid_file demucs
    stop_pid_file caffeinate
    sleep 2
    # Fall back to whatever still listens on the ports (e.g. a stale run).
    for port in "$APP_PORT" "$DEMUCS_PORT"; do
        pid="$(listener_pid "$port")"
        if [[ -n "$pid" ]]; then
            STOP_PIDS+=("$pid")
            kill "$pid" 2>/dev/null || true
        fi
    done
    # Uvicorn closes its port but waits for in-flight work (e.g. a separation),
    # so give it a moment and then force it down.
    alive=()
    for _ in {1..10}; do
        alive=()
        for pid in ${STOP_PIDS[@]+"${STOP_PIDS[@]}"}; do
            kill -0 "$pid" 2>/dev/null && alive+=("$pid")
        done
        (( ${#alive[@]} == 0 )) && break
        sleep 1
    done
    for pid in ${alive[@]+"${alive[@]}"}; do
        kill -9 "$pid" 2>/dev/null || true
    done
    echo "Stopped."
}

status() {
    local app demucs
    app="$(listener_pid "$APP_PORT")"
    demucs="$(listener_pid "$DEMUCS_PORT")"
    echo "App    (:$APP_PORT): $([[ -n "$app" ]] && echo "running (pid $app)" || echo stopped)"
    echo "Demucs (:$DEMUCS_PORT): $([[ -n "$demucs" ]] && echo "running (pid $demucs)" || echo stopped)"
    [[ -n "$app" ]] && print_urls
    return 0
}

case "${1:-}" in
    start) start ;;
    stop) stop ;;
    restart) stop; start ;;
    status) status ;;
    logs) tail -n 40 -f "$LOG_DIR/party-app.log" "$LOG_DIR/party-demucs.log" ;;
    *) echo "Usage: $0 {start|stop|restart|status|logs}" >&2; exit 1 ;;
esac
