#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

sha=${1:?commit SHA required}
[[ $sha =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid commit SHA" >&2; exit 2; }
[[ $# -le 2 ]] || { echo "Unexpected deployment arguments" >&2; exit 2; }
rotate_entry=0
if [[ ${2:-} == --rotate-admin-entry ]]; then
  rotate_entry=1
elif [[ -n ${2:-} ]]; then
  echo "Unexpected deployment option" >&2
  exit 2
fi

root=/opt/favorit
images="$root/deploy-staging/favorit-images-${sha}.tar.gz"
prebuilt_file="$root/compose.prebuilt.yaml"
env_file="$root/.env"
rollback_dir="$root/.deploy-rollback-$sha"
changed=0
status_file=
db_backup_tmp=

cd "$root"
test -x ./compose.sh
test -s "$images"

rollback() {
  status=$?
  trap - EXIT
  set +e
  if (( status != 0 && changed )); then
    install -m 600 "$rollback_dir/compose.prebuilt.yaml" "$prebuilt_file.rollback"
    install -m 600 "$rollback_dir/.env" "$env_file.rollback"
    install -m 600 "$rollback_dir/RELEASE_COMMIT" "$root/RELEASE_COMMIT.rollback"
    mv "$prebuilt_file.rollback" "$prebuilt_file"
    mv "$env_file.rollback" "$env_file"
    mv "$root/RELEASE_COMMIT.rollback" "$root/RELEASE_COMMIT"
    ./compose.sh up -d --no-build --wait --wait-timeout 150 backend frontend caddy || true
    ./compose.sh exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile || true
    echo "Deployment failed; previous app image references were restored. Additive migrations are left in place." >&2
  fi
  rm -f "$images" "$prebuilt_file.new" "$env_file.new" \
    "$prebuilt_file.rollback" "$env_file.rollback" \
    "$root/RELEASE_COMMIT.new" "$root/RELEASE_COMMIT.rollback"
  if [[ -n "$status_file" ]]; then rm -f "$status_file"; fi
  if [[ -n "$db_backup_tmp" ]]; then rm -f "$db_backup_tmp"; fi
  exit "$status"
}
trap rollback EXIT

gzip -dc "$images" | docker image load
docker image inspect "favorit-backend:${sha}-amd64" "favorit-frontend:${sha}-amd64" >/dev/null

site_domain=$(sed -n 's/^SITE_DOMAIN=//p' .env)
test -n "$site_domain"
old_slug=$(sed -n 's/^ADMIN_ENTRY_SLUG=//p' .env)
printf %s "$old_slug" | grep -Eq '^a-[0-9a-f]{24,64}$'
env_slug_count=$(grep -c '^ADMIN_ENTRY_SLUG=' "$env_file" || true)
[[ $env_slug_count == 1 ]] || { echo "Expected one ADMIN_ENTRY_SLUG in production .env" >&2; exit 1; }
jwt_count=$(grep -c '^ADMIN_JWT_SECRET=' "$env_file" || true)
[[ $jwt_count == 1 ]] || { echo "Expected one ADMIN_JWT_SECRET in production .env" >&2; exit 1; }
jwt_before=$(sed -n 's/^ADMIN_JWT_SECRET=//p' "$env_file")
bootstrap_before=$(curl -fsS --max-time 10 --resolve "$site_domain:443:127.0.0.1" "https://$site_domain/api/admin/bootstrap")
printf %s "$bootstrap_before" | grep -Eq '"available"[[:space:]]*:[[:space:]]*false'
db_container_before=$(./compose.sh ps -q db)
test -n "$db_container_before"
db_volume_before=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' "$db_container_before")
test "$db_volume_before" = favorit-production_postgres_data
primary_before=$(./compose.sh exec -T db psql -X -A -t -U favorit -d favorit -c "SELECT count(*) FROM \"AdminAccount\" WHERE id = 'primary';")
test "$primary_before" = 1
mkdir -m 700 -p "$rollback_dir"
install -m 600 "$prebuilt_file" "$rollback_dir/compose.prebuilt.yaml"
install -m 600 "$env_file" "$rollback_dir/.env"
install -m 600 "$root/RELEASE_COMMIT" "$rollback_dir/RELEASE_COMMIT"

backend_count=$(grep -Ec '^[[:space:]]*image:[[:space:]]*favorit-backend:' "$prebuilt_file" || true)
frontend_count=$(grep -Ec '^[[:space:]]*image:[[:space:]]*favorit-frontend:' "$prebuilt_file" || true)
[[ $backend_count == 1 && $frontend_count == 1 ]] || {
  echo "Expected one backend and one frontend image in compose.prebuilt.yaml" >&2
  exit 1
}

sed -E \
  -e "s#^([[:space:]]*image:[[:space:]]*favorit-backend:).*#\\1${sha}-amd64#" \
  -e "s#^([[:space:]]*image:[[:space:]]*favorit-frontend:).*#\\1${sha}-amd64#" \
  "$prebuilt_file" > "$prebuilt_file.new"
backend_tag_count=$(grep -Ec "^[[:space:]]*image:[[:space:]]*favorit-backend:${sha}-amd64$" "$prebuilt_file.new" || true)
frontend_tag_count=$(grep -Ec "^[[:space:]]*image:[[:space:]]*favorit-frontend:${sha}-amd64$" "$prebuilt_file.new" || true)
[[ $backend_tag_count == 1 && $frontend_tag_count == 1 ]] || {
  echo "Updated prebuilt Compose image references are malformed" >&2
  exit 1
}
changed=1
mv "$prebuilt_file.new" "$prebuilt_file"

if (( rotate_entry )); then
  new_slug="a-$(openssl rand -hex 32)"
  printf %s "$new_slug" | grep -Eq '^a-[0-9a-f]{64}$'
  awk -v slug="$new_slug" '/^ADMIN_ENTRY_SLUG=/ { print "ADMIN_ENTRY_SLUG=" slug; next } { print }' \
    "$env_file" > "$env_file.new"
  chmod --reference="$env_file" "$env_file.new"
  mv "$env_file.new" "$env_file"
else
  new_slug=$old_slug
fi
test "$(sed -n 's/^ADMIN_JWT_SECRET=//p' "$env_file")" = "$jwt_before"

./compose.sh config --quiet

status_file=$(mktemp)
if ./compose.sh run --rm --no-deps backend ./node_modules/.bin/prisma migrate status >"$status_file" 2>&1; then
  echo "Database migrations are already current."
elif grep -qi 'not yet been applied' "$status_file"; then
  backup="$root/backups/pre-migration-${sha}.dump"
  db_backup_tmp="$backup.tmp"
  install -d -m 700 "$root/backups"
  ./compose.sh exec -T db pg_dump -U favorit -d favorit -Fc > "$db_backup_tmp"
  test -s "$db_backup_tmp"
  mv "$db_backup_tmp" "$backup"
  db_backup_tmp=
  echo "Saved pre-migration PostgreSQL dump: $backup"
  ./compose.sh run --rm --no-deps backend ./node_modules/.bin/prisma migrate deploy
else
  cat "$status_file" >&2
  rm -f "$status_file"
  exit 1
fi
rm -f "$status_file"
owner_after=$(./compose.sh exec -T db psql -X -A -t -U favorit -d favorit -c "SELECT count(*) FROM \"AdminAccount\" WHERE id = 'primary' AND role = 'owner';")
test "$owner_after" = 1

./compose.sh up -d --no-build --wait --wait-timeout 150 backend frontend caddy
./compose.sh exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
curl -fsS --max-time 10 --resolve "$site_domain:443:127.0.0.1" "https://$site_domain/health"
echo
bootstrap_after=$(curl -fsS --max-time 10 --resolve "$site_domain:443:127.0.0.1" "https://$site_domain/api/admin/bootstrap")
printf %s "$bootstrap_after" | grep -Eq '"available"[[:space:]]*:[[:space:]]*false'
public_root="https://$site_domain"
curl_args=(--silent --show-error --max-time 10 --resolve "$site_domain:443:127.0.0.1")
if (( rotate_entry )); then
  test "$(curl "${curl_args[@]}" -o /dev/null -w '%{http_code}' "$public_root/$old_slug")" = 404
  test "$(curl "${curl_args[@]}" -o /dev/null -w '%{http_code}' "$public_root/$old_slug/register")" = 404
fi
test "$(curl "${curl_args[@]}" -o /dev/null -w '%{http_code}' "$public_root/admin")" = 404
test "$(curl "${curl_args[@]}" -o /dev/null -w '%{http_code}' "$public_root/$new_slug")" = 200
new_entry_robots=$(curl -ksSI --resolve "$site_domain:443:127.0.0.1" "$public_root/$new_slug" | awk 'BEGIN{IGNORECASE=1} /^X-Robots-Tag:/ {print tolower($0)}' | tr -d '\r')
test "$new_entry_robots" = 'x-robots-tag: noindex, nofollow, noarchive'
frontend_slug=$(./compose.sh exec -T frontend printenv ADMIN_ENTRY_SLUG)
test "$frontend_slug" = "$new_slug"
test "$(sed -n 's/^ADMIN_JWT_SECRET=//p' "$env_file")" = "$jwt_before"
db_container_after=$(./compose.sh ps -q db)
db_volume_after=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' "$db_container_after")
test "$db_container_after" = "$db_container_before"
test "$db_volume_after" = "$db_volume_before"
./compose.sh ps
printf '%s\n' "$sha" > "$root/RELEASE_COMMIT.new"
mv "$root/RELEASE_COMMIT.new" "$root/RELEASE_COMMIT"
changed=0
rm -f "$rollback_dir/.env" || true
echo "Deployed $sha; admin entry and legacy /admin checks passed."
