#!/usr/bin/env bash
# Verificar únicamente archivos descargados del bucket propio.
set -euo pipefail
umask 077
archive=${1:?Indica el archivo tar}
expected=${2:?Indica el SHA256 en base64 del registro}
if command -v cygpath >/dev/null 2>&1; then
    archive=$(cygpath -u "$archive")
fi
[[ -f "$archive" && -r "$archive" ]] || { echo "No se puede leer $archive" >&2; exit 1; }
work=$(mktemp -d)
cid=''
cleanup() {
    if [[ -n "$cid" ]]; then docker rm -fv "$cid" >/dev/null || echo "Revisar contenedor $cid" >&2; fi
    rm -rf -- "$work"
}
trap cleanup EXIT
actual=$(openssl dgst -sha256 -binary < "$archive" | openssl base64 -A)
[[ "$actual" == "$expected" ]] || { echo 'SHA256 externo incorrecto' >&2; exit 1; }
tar --no-same-owner -xf - -C "$work" < "$archive"
cd "$work"
sha256sum -c SHA256SUMS
export MYSQL_ROOT_PASSWORD=$(openssl rand -hex 32)
cid=$(docker run -d --network none -e MYSQL_ROOT_PASSWORD -e MYSQL_DATABASE=mesa_ayuda mysql:8.4)
query() {
    docker exec -i "$cid" sh -ec 'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
        exec mysql -uroot -BN mesa_ayuda "$@"' sh "$@"
}
for i in {1..90}; do
    if query -h127.0.0.1 -e 'SELECT 1' </dev/null >/dev/null 2>&1; then break; fi
    sleep 2
done
query -h127.0.0.1 -e 'SELECT 1' >/dev/null
gzip -dc mysql.sql.gz | query
query -e 'SELECT storage_name,size_bytes FROM ticket_attachments ORDER BY storage_name' | cmp - files.tsv
while IFS=$'\t' read -r name bytes; do
    [[ -f "attachments/$name" && $(stat -c%s "attachments/$name") == "$bytes" ]]
done < files.tsv
query -e 'SELECT "usuarios",COUNT(*) FROM users UNION ALL SELECT "tickets",COUNT(*) FROM tickets UNION ALL SELECT "comentarios",COUNT(*) FROM ticket_comments UNION ALL SELECT "adjuntos",COUNT(*) FROM ticket_attachments'
echo 'Restauración aislada verificada'
