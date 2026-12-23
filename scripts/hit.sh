#!/usr/bin/env bash
# Send N requests through Nginx and count which backend answered each.
# Usage: hit.sh [count] [base-url]
#   hit.sh 30 http://localhost:8080     (docker)
#   hit.sh 30 http://devops.local       (native)
count=${1:-12}
base=${2:-http://localhost:8080}

for _ in $(seq 1 "$count"); do
  curl -s -o /dev/null -D - "$base/api/info" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-backend"{print $2}'
done | sort | uniq -c
