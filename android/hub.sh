#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$HOME/.local/state/nx-agent-hub"
mkdir -p "$STATE"
chmod 700 "$STATE"
case "${1:-status}" in
 start|boot)
  if [ "$1" = boot ] && [ -e "$STATE/disabled" ]; then exit 0; fi
  if [ "$1" = start ]; then rm -f "$STATE/disabled"; fi
  nohup bash "$ROOT/android/hub.sh" supervise </dev/null >>"$STATE/supervisor.log" 2>&1 &
  echo "Startup requested; use status or logs."
  ;;
 supervise)
  exec 9>"$STATE/lock"
  flock -n 9 || exit 0
  [ ! -e "$STATE/disabled" ] || exit 0
  termux-wake-lock || true
  child=""
  cleanup(){ if [ -n "$child" ]; then kill -TERM -- "-$child" 2>/dev/null || true; wait "$child" 2>/dev/null || true; fi; rm -f "$STATE/pid"; termux-wake-unlock || true; }
  trap cleanup EXIT
  trap 'exit 0' TERM INT
  echo $$ > "$STATE/pid"
  while [ ! -e "$STATE/disabled" ]; do
   if [ -f "$STATE/hub.log" ] && [ "$(wc -c < "$STATE/hub.log")" -gt 10485760 ]; then mv -f "$STATE/hub.log" "$STATE/hub.log.1"; fi
   setsid proot-distro login debian --bind "$ROOT:/opt/nx-agent" -- bash -lc 'cd /opt/nx-agent && export QR_CHROMIUM_PATH=/usr/bin/chromium QR_CHROMIUM_NO_SANDBOX=true && exec node --env-file-if-exists=.env run-all.mjs' >>"$STATE/hub.log" 2>&1 9>&- &
   child=$!
   wait "$child" || true
   kill -TERM -- "-$child" 2>/dev/null || true
   child=""
   sleep 10
  done
  ;;
 stop)
  touch "$STATE/disabled"
  if [ -f "$STATE/pid" ]; then
   pid=$(cat "$STATE/pid")
   if [ -r "/proc/$pid/cmdline" ] && tr '\0' ' ' < "/proc/$pid/cmdline" | grep -Fq "$ROOT/android/hub.sh supervise"; then kill -TERM "$pid" || true; fi
  fi
  echo "Stopped or stopping; boot startup disabled until start."
  ;;
 restart) bash "$0" stop; for i in $(seq 1 30); do if flock -n "$STATE/lock" true; then exec bash "$0" start; fi; sleep 1; done; echo "Stop timed out"; exit 1;;
 status)
  if [ -e "$STATE/disabled" ]; then echo "Manual stop enabled"; fi
  if flock -n "$STATE/lock" true; then echo "Supervisor stopped"; else echo "Supervisor running"; fi
  curl -fsS --max-time 3 http://127.0.0.1:3035/health || true
  echo
  ;;
 logs) touch "$STATE/hub.log"; tail -n 80 -F "$STATE/hub.log";;
 *) echo "Usage: bash android/hub.sh {start|stop|restart|status|logs}"; exit 2;;
esac
