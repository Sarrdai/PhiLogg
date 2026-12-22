#!/usr/bin/env bash
# End-to-end check that the REAL desktop app never stays an empty window
# (docs/desktop.md → "Recovering an empty window"), headless on Linux.
#
#   tools/desktop-recovery-test.sh [binary]
#
# Kills the page's web process with the window open, then with it closed to
# the tray, and each time expects a drawn page with the same file open again.
# Needs a release build (cd desktop/src-tauri && cargo build --release) and:
#   apt-get install -y xvfb openbox xdotool imagemagick dbus-x11
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
BIN=$(realpath "${1:-$ROOT/desktop/src-tauri/target/release/philogg-desktop}")
if [ -z "${RECOVERY_WORK:-}" ]; then
  RECOVERY_WORK=$(mktemp -d)
  export RECOVERY_WORK
  exec dbus-run-session -- xvfb-run -a -s "-screen 0 1600x1000x24" "$0" "$BIN" 2>"$RECOVERY_WORK/stderr.log"
fi
W=$RECOVERY_WORK
export XDG_CONFIG_HOME=$W/cfg XDG_DATA_HOME=$W/data XDG_CACHE_HOME=$W/cache
node "$ROOT/tools/log-sim/cli.js" -n 300 --seed 7 -o "$W/a.log" >/dev/null
openbox >/dev/null 2>&1 &
WM=$!
"$BIN" "$W/a.log" >"$W/app.log" 2>&1 &
APP=$!
trap 'kill $APP $WM 2>/dev/null || true' EXIT

colors() { import -window root "$W/$1.png" && convert "$W/$1.png" -unique-colors -format %w info:; }
FAILED=0
fail() { echo "FAIL $1"; FAILED=1; }
# A drawn page has hundreds of colors (antialiased text), an empty window a
# few. WebKitGTK leaves a dead page's last frame on screen, so a living web
# process is part of the check.
expect_drawn() {
  local n=0
  for _ in $(seq 1 10); do
    sleep 1
    n=$(colors "$1")
    if [ "$n" -gt 100 ] && [ -n "$(web_process)" ]; then echo "ok   $1 ($n colors)"; return; fi
  done
  fail "$1: no living page ($n colors, web process: $(web_process || true), $W/$1.png)"
}
# Only this app's own web process, never another program's.
web_process() { pgrep -P "$APP" -f WebKitWebProcess || pgrep -g "$(ps -o pgid= "$APP" | tr -d ' ')" -f WebKitWebProcess || true; }
kill_page() { local p; p=$(web_process); [ -z "$p" ] || kill -9 $p; }
visible() { xdotool search --onlyvisible --name '^PhiLogg$' >/dev/null 2>&1; }

expect_drawn 1-started
sleep 2 # the session cache is written shortly after the load
kill_page
sleep 1
expect_drawn 2-killed-while-open
sleep 2 # don't type into a window that is just being replaced

xdotool search --onlyvisible --name '^PhiLogg$' windowactivate --sync
xdotool key alt+F4
sleep 1
if visible; then fail "the window did not close to the tray"; import -window root "$W/not-closed.png"; fi
kill_page
sleep 2
if visible; then fail "the hidden window popped up"; fi
kill -0 "$APP" || { fail "the app quit"; exit 1; }
"$BIN" # a second launch opens the window like the tray icon does
expect_drawn 3-killed-in-tray
cat "$W/cfg/PhiLogg/webview-failures.log" 2>/dev/null || true
echo "screenshots: $W"
exit $FAILED
