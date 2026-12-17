#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
: "${ITSM_BUCKET:?Configura ITSM_BUCKET}" "${AWS_REGION:?Configura AWS_REGION}"
export AWS_RETRY_MODE=standard AWS_MAX_ATTEMPTS=4
dc=(docker compose -p "${ITSM_PROJECT:-itsm-prod}" --env-file .env.prod -f compose.yaml -f compose.prod.yaml)
exec 9>>.env.prod.backup.lock
flock -n 9 || { echo 'Ya hay un respaldo activo' >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/attachments"
index_files() {
    "${dc[@]}" exec -T mysql sh -ec 'export MYSQL_PWD="$MYSQL_PASSWORD"
        exec mysql -BN -u "$MYSQL_USER" "$MYSQL_DATABASE" -e "SELECT storage_name,size_bytes FROM ticket_attachments ORDER BY storage_name"'
}
index_files > "$work/files.tsv"
"${dc[@]}" exec -T mysql sh -ec 'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
    exec mysqldump -uroot --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --routines --events --triggers --hex-blob --default-character-set=utf8mb4 "$MYSQL_DATABASE"' |
    gzip -1 > "$work/mysql.sql.gz"
gzip -t "$work/mysql.sql.gz"
if [[ -s "$work/files.tsv" ]]; then
    awk -F '\t' 'NF!=2 || $1 !~ /^[0-9a-fA-F-]+\.(png|jpg|jpeg|webp|pdf)$/ || $2 !~ /^[0-9]+$/ {exit 1} {print $1}' "$work/files.tsv" > "$work/names"
    "${dc[@]}" exec -T api tar -C /data/attachments -cf - -T - < "$work/names" |
        tar --no-same-owner -xf - -C "$work/attachments"
fi
index_files | cmp - "$work/files.tsv" || { echo 'Cambiaron los adjuntos durante el respaldo. Reintentar.' >&2; exit 1; }
cd "$work"
while IFS=$'\t' read -r name bytes; do
    f="attachments/$name"
    [[ -f "$f" && ! -L "$f" && $(stat -c%s "$f") == "$bytes" ]] || { echo "Adjunto inválido: $name" >&2; exit 1; }
done < files.tsv
sha256sum mysql.sql.gz files.tsv > SHA256SUMS
find attachments -type f -exec sha256sum {} + >> SHA256SUMS
tar -cf backup.tar mysql.sql.gz files.tsv attachments SHA256SUMS
(( $(stat -c%s backup.tar) < 5000000000 )) || { echo 'Se requiere carga multiparte' >&2; exit 1; }
digest=$(openssl dgst -sha256 -binary backup.tar | openssl base64 -A)
key="itsm/$(date -u +%Y/%m/%d/%Y%m%dT%H%M%SZ)-$(openssl rand -hex 6).tar"
remote=$(aws s3api put-object --region "$AWS_REGION" --bucket "$ITSM_BUCKET" --key "$key" \
    --body backup.tar --server-side-encryption AES256 --checksum-sha256 "$digest" \
    --query ChecksumSHA256 --output text)
[[ "$remote" == "$digest" ]] || { echo 'Checksum S3 incorrecto' >&2; exit 1; }
echo "OK s3://$ITSM_BUCKET/$key adjuntos=$(wc -l < files.tsv) SHA256(base64)=$digest"
