#!/usr/bin/env bash
# Carga las migraciones y el seed en un PostgreSQL 16 real (no PGlite) para detectar
# diferencias entre motores. Uso: PGPORT=54329 ./scripts/pg16.sh
set -euo pipefail
cd "$(dirname "$0")/.."
P="psql -h 127.0.0.1 -p ${PGPORT:-54329} -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists slb" -c "create database slb"
for f in supabase/local/shim.sql supabase/migrations/000[1-5]_*.sql supabase/migrations/000[89]_*.sql supabase/migrations/0010_*.sql supabase/datos_iniciales.sql supabase/local/seed_demo.sql; do
  echo "== $f"; $P -d slb -f "$f" >/dev/null
done
$P -d slb -At -c "select 'becados', count(*) from scholarships union all select 'postulaciones', count(*) from applications union all select 'alertas abiertas', count(*) from risk_alerts where resolved_at is null union all select 'auditoria', count(*) from audit_logs"
