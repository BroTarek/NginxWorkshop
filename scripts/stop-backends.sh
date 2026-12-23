#!/usr/bin/env bash
# Stop backends started by start-backends.sh.
# Usage: stop-backends.sh          -> stop all
#        stop-backends.sh 2        -> stop node2 only (failover practice)
set -uo pipefail
cd "$(dirname "$0")/.."

ids=("${@:-1 2 3}")
for i in ${ids[*]}; do
  pidfile="run/node$i.pid"
  if [[ -f $pidfile ]] && kill "$(cat "$pidfile")" 2>/dev/null; then
    echo "stopped node$i"
  else
    echo "node$i not running"
  fi
  rm -f "$pidfile"
done
