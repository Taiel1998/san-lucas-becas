#!/usr/bin/env bash
# Prueba la plataforma contra un Supabase verdadero que corre en Docker, sin tocar el proyecto
# en línea: carga las migraciones y los datos de ejemplo, y recorre los flujos en el navegador.
# Uso: ./scripts/supabase-local.sh   (hace falta Docker; la primera vez descarga las imágenes)
set -euo pipefail
cd "$(dirname "$0")/.."
SB="npx --yes supabase@3.7.0"
$SB start -x realtime,imgproxy,studio,edge-runtime,logflare,vector,supavisor,postgres-meta >/dev/null
$SB db reset >/dev/null
SQL="docker exec -i supabase_db_san-lucas-becas psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q"
export VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=$($SB status -o env 2>/dev/null | sed -n 's/^PUBLISHABLE_KEY="\(.*\)"$/\1/p'); export VITE_SUPABASE_ANON_KEY
SERVICIO=$($SB status -o env 2>/dev/null | sed -n 's/^SECRET_KEY="\(.*\)"$/\1/p'); export SERVICIO   # clave del entorno local, no del proyecto en línea
for f in datos_iniciales local/preparar_supabase_local local/seed_demo; do $SQL < supabase/$f.sql >/dev/null; done
$SQL -c "drop trigger demo_completar_usuario on auth.users"
curl -s -X DELETE http://127.0.0.1:54324/api/v1/messages >/dev/null   # el buzón de prueba conserva correos de corridas anteriores
node e2e/supabase.mjs
npx vite build --outDir dist-supabase >/dev/null
node node_modules/vite/bin/vite.js preview --outDir dist-supabase --port 4174 --strictPort --host 127.0.0.1 --bypass-lock >/dev/null & VISTA=$!
trap 'kill $VISTA' EXIT
sleep 2
BASE=http://127.0.0.1:4174/ CORREO=http://127.0.0.1:54324 node e2e/flujos.mjs
