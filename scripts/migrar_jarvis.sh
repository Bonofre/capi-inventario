#!/usr/bin/env bash
# Copia los eventos de la base de jarvis a Capi. Se puede correr más de una vez: no duplica.
# Las grabaciones que no tengan evento en jarvis las registra solo el servicio `camara`.
# Uso (en el servidor, desde la carpeta del proyecto): ./scripts/migrar_jarvis.sh
set -euo pipefail

CONTENEDOR_JARVIS=${CONTENEDOR_JARVIS:-controlautosano_db}
USUARIO_JARVIS=${USUARIO_JARVIS:-controlautosano}
BASE_JARVIS=${BASE_JARVIS:-jarvis_seguridad}

docker exec "$CONTENEDOR_JARVIS" psql -U "$USUARIO_JARVIS" -d "$BASE_JARVIS" -qAt \
  -c "\copy (SELECT tipo, confianza, video_file FROM events WHERE video_file IS NOT NULL) TO STDOUT WITH CSV" \
| docker compose exec -T db psql -U capi -d capi -v ON_ERROR_STOP=1 -q \
  -c "CREATE TEMP TABLE jarvis (tipo text, confianza double precision, video_file text)" \
  -c "\copy jarvis FROM pstdin WITH CSV" \
  -c "INSERT INTO eventos_seguridad (momento, tipo, confianza, archivo)
      SELECT to_timestamp(substring(nombre FROM '^(\d{8}_\d{6})'), 'YYYYMMDD_HH24MISS')::timestamp AT TIME ZONE 'UTC',
             coalesce(tipo, 'movimiento'), confianza, nombre
      FROM (SELECT tipo, confianza, substring(video_file FROM '(\d{8}_\d{6}\.mp4)$') AS nombre FROM jarvis) j
      WHERE nombre IS NOT NULL
      ON CONFLICT (archivo) DO NOTHING" \
  -c "SELECT count(*) AS eventos_en_capi FROM eventos_seguridad"
