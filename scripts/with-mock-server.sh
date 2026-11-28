#!/usr/bin/env bash
# Starts ONE Next.js dev server in mock mode, runs the given command, then stops
# the server. ANTHROPIC_API_KEY is set to empty on purpose: Next.js never
# overrides a variable that is already set, so even if .env.local has a real
# key, nothing here can reach the Claude API.
set -u
PORT="${PORT:-3100}"
export VERBATIM_MOCK=1 ANTHROPIC_API_KEY= VERBATIM_MOCK_DELAY_MS="${VERBATIM_MOCK_DELAY_MS:-300}"
npx next dev -p "$PORT" >/tmp/verbatim-dev.log 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null; pkill -P $SERVER 2>/dev/null; wait $SERVER 2>/dev/null' EXIT
for _ in $(seq 1 120); do
  curl -s -o /dev/null "http://localhost:$PORT/" && break
  sleep 0.5
done
BASE_URL="http://localhost:$PORT" "$@"
