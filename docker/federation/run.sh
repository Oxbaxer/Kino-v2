#!/bin/sh
# The whole trial from nothing, then nothing left behind: sh run.sh (about three minutes, Docker needed).
cd "$(dirname "$0")" || exit 1
export MSYS_NO_PATHCONV=1
trap 'docker compose --profile clips down -v >/dev/null 2>&1' EXIT
measure() { docker compose exec -T relay node /app/measure.mjs "$1"; }
docker compose up -d && docker compose run --rm clips && docker compose exec -T relay node /app/setup.mjs && sleep 3 \
  && measure catalogue && measure play && measure times && measure load && measure slow
echo "done: $?"
