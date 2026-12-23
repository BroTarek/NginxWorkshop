# DevOps Diploma – Nginx Reverse Proxy & Load Balancing Lab

Nginx serves the static website directly and reverse-proxies `/api/*` to three
Node.js backends, load-balancing between them.

```
                       ┌──────────────► node1 :3001
 browser ──► Nginx :80 ├──────────────► node2 :3002     /api/*  (proxied)
             │         └──────────────► node3 :3003
             └── /, /assets/*  → served from site/   (static)
```

```
site/            original website (unchanged) + lb-demo.html (interactive lab page)
backend/         zero-dependency Node.js server (+ Dockerfile)
nginx/
  docker.conf    Nginx config for Docker Compose
  host.conf      Nginx config for a VM / native install
scripts/         start/stop native backends, hit.sh traffic counter
docker-compose.yml
```

---

## Option A – Docker Compose

```bash
docker compose up -d --build
# open http://localhost:8080  and  http://localhost:8080/lb-demo.html
./scripts/hit.sh 30 http://localhost:8080
```

Edit `nginx/docker.conf`, then apply it with:

```bash
docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload
```

Useful commands: `docker compose logs -f nginx`, `docker compose stop node2`, `docker compose start node2`.

## Option B – Native (VM / Linux with Nginx + Node ≥ 18)

```bash
# 1. Website
sudo mkdir -p /var/www/devops-diploma
sudo cp -r site/* /var/www/devops-diploma/

# 2. Backends (ports 3001-3003, logs in ./run/)
./scripts/start-backends.sh

# 3. Nginx
sudo cp nginx/host.conf /etc/nginx/conf.d/devops-diploma.conf
sudo rm -f /etc/nginx/sites-enabled/default     # Debian/Ubuntu: free up port 80
sudo nginx -t && sudo systemctl reload nginx

# 4. Name-based access: add "<server-ip> devops.local" to the client's hosts file
./scripts/hit.sh 30 http://devops.local
```

Stop one backend with `./scripts/stop-backends.sh 2`, or all of them with `./scripts/stop-backends.sh`.

---

## Backend API

| Endpoint | Purpose |
|---|---|
| `GET /api/info` | Which instance answered, plus the headers Nginx forwarded (`X-Real-IP`, `X-Forwarded-For`…) |
| `GET /api/students` | JSON list of the diploma students |
| `GET /api/session` | Visit counter stored **in memory per instance** (shows why sticky sessions matter) |
| `GET /api/slow?ms=12000` | Delayed response (practise timeouts / 504) |
| `GET /api/error` | Always returns 500 |
| `GET /api/stream` | Server-Sent Events, 10 ticks (practise `proxy_buffering off`) |
| `GET /health` | 200 when healthy, 503 after `POST /api/toggle-health` |
| `POST /api/crash` | Kills the instance that receives it (practise failover) |

Every response carries an `X-Backend` header naming the instance, and Nginx
adds `X-Upstream` with the backend address. The access log records
`upstream=… upstream_status=… urt=…` for every request.

---

## Lab exercises

1. **Static vs proxied.** `curl -I /index.html` has no `X-Backend` header, but `curl -I /api/info` does. Why?
2. **Round robin.** Run `./scripts/hit.sh 30`. The counts should be equal.
3. **Weights.** Add `weight=3` to node2 and run `hit.sh 30` again.
4. **least_conn.** Enable it, then run several `/api/slow?ms=8000` requests in parallel alongside `hit.sh`.
5. **Failover.** Stop node2 and keep sending traffic. Does any request fail? Read the `upstream_status` values in the access log.
6. **Backup server.** Mark node3 as `backup`, then stop node1 and node2.
7. **All down.** Stop every backend. You should get the custom JSON 502 from `@backend_down`.
8. **Sessions.** Call `/api/session` repeatedly in the browser (or with `curl -b c -c c`). The count keeps resetting. Fix it with `ip_hash` or `hash $cookie_sid consistent;`.
9. **Timeouts.** `/api/slow?ms=12000` returns 504 because `proxy_read_timeout` is 10s. Raise the timeout, then add `timeout` to `proxy_next_upstream` and see what happens.
10. **Retry on errors.** Add `http_500` to `proxy_next_upstream` and call `/api/error`. What changes in the log?
11. **Streaming.** Remove `proxy_buffering off` from `/api/stream` and compare with `curl -N`.
12. **Forwarded headers.** Remove the `proxy_set_header` lines and see what `/api/info` reports.
13. **Extras:** `proxy_cache` for `/api/students`, HTTPS termination with a self-signed cert, rate limiting with `limit_req`.
