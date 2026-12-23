#!/usr/bin/env bash
# Start 3 Node backends on ports 3001-3003 (native / VM mode).
# Logs and PID files go to ./run/
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p run

for i in 1 2 3; do
  port=$((3000 + i))
  pidfile="run/node$i.pid"
  if [[ -f $pidfile ]] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
    echo "node$i already running (pid $(cat "$pidfile"))"
    continue
  fi
  PORT=$port INSTANCE_NAME=node$i nohup node backend/server.js > "run/node$i.log" 2>&1 &
  echo $! > "$pidfile"
  echo "started node$i on port $port (pid $!)"
done
