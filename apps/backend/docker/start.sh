#!/usr/bin/env bash
# Container entrypoint. One image, one role per container (deploy/aws/docker-compose.yml):
#   migrate   - one-shot: database migrations, run before the others start
#   web       - FrankenPHP serving HTTPS for $SERVER_NAME (docker/Caddyfile)
#   queue     - queue worker; the mail queue (sign-in codes, resets) goes first
#   scheduler - Laravel scheduler (outbox every 10 s, booking expiry, reminders, reports)
set -euo pipefail
role="${1:-web}"

# Caches config, routes, events and views. In production this boots the provider config check,
# so a missing or wrong env var stops the container here with the variable's name in the log.
php artisan optimize

case "$role" in
  migrate)
    exec php artisan migrate --force
    ;;
  web)
    exec frankenphp run --config /etc/frankenphp/Caddyfile --adapter caddyfile
    ;;
  queue)
    # --max-time makes the worker exit hourly to release memory; Docker restarts it.
    exec php artisan queue:work --queue=mail,default --tries=4 --max-time=3600 --sleep=3
    ;;
  scheduler)
    exec php artisan schedule:work
    ;;
  *)
    echo "start.sh: unknown role '$role' (migrate|web|queue|scheduler)" >&2
    exit 64
    ;;
esac
