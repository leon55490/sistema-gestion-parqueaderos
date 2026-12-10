#!/bin/sh
set -eu

PUBLIC_PORT="${PORT:-8080}"
mkdir -p /run/nginx /app/uploads/placas

echo "[railway] Iniciando Redis local en 127.0.0.1:6379..."
redis-server --bind 127.0.0.1 --port 6379 --save "" --appendonly no --daemonize yes

echo "[railway] Ejecutando migraciones de Prisma..."
npx prisma migrate deploy

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "[railway] Ejecutando seed inicial..."
  npx prisma db seed
fi

echo "[railway] Iniciando notificaciones (:3602)..."
PORT=3602 node /app/servicios/notificaciones/src/server.js &
PID_NOTIF=$!

echo "[railway] Iniciando pagos (:3603)..."
PORT=3603 node /app/servicios/pagos/src/server.js &
PID_PAGOS=$!

echo "[railway] Iniciando core (:3601)..."
PORT=3601 \
  REDIS_URL="${REDIS_URL:-redis://127.0.0.1:6379}" \
  NOTIFICACIONES_URL="http://127.0.0.1:3602" \
  PAGOS_URL="http://127.0.0.1:3603" \
  node /app/src/server.js &
PID_CORE=$!

echo "[railway] Iniciando gateway (:3600)..."
PORT=3600 \
  TRUST_PROXY=1 \
  CORE_URL="http://127.0.0.1:3601" \
  NOTIFICACIONES_URL="http://127.0.0.1:3602" \
  PAGOS_URL="http://127.0.0.1:3603" \
  node /app/servicios/gateway/src/server.js &
PID_GW=$!

PORT="$PUBLIC_PORT" envsubst '${PORT}' < /etc/nginx/http.d/default.conf.template > /etc/nginx/http.d/default.conf
nginx -t

trap 'kill -TERM $PID_GW $PID_CORE $PID_PAGOS $PID_NOTIF 2>/dev/null || true; exit 0' TERM INT

echo "[railway] Iniciando Nginx en puerto ${PUBLIC_PORT}..."
exec nginx -g "daemon off;"
