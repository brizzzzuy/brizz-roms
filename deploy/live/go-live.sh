#!/usr/bin/env bash
# brizz.uz go-live: portfolio at /, ROM site at /ports.
# Run as root on the server. Backs everything up first; if nginx rejects
# the change it restores the old config and stops.
set -euo pipefail

REPO=https://github.com/brizzzzuy/brizz-roms.git
BRANCH=feat/ports-split
APP=/srv/brizz/app
PORTFOLIO=/srv/brizz/portfolio
SNIPPET=/etc/nginx/snippets/brizz-split.conf
STAMP=$(date +%Y%m%d-%H%M%S)
BACKUP=/srv/brizz/backup-$STAMP

say() { printf '\n=== %s\n' "$*"; }

[ "$(id -u)" = 0 ] || { echo "Run this as root."; exit 1; }
[ -d "$APP/.git" ] || { echo "$APP is not a git checkout; stopping."; exit 1; }
OWNER=$(stat -c %U "$APP")
as_owner() { sudo -u "$OWNER" -H "$@"; }

say "Backup to $BACKUP"
mkdir -p "$BACKUP"
tar -czf "$BACKUP/app.tgz" -C /srv/brizz --exclude=app/venv --exclude=app/media --exclude=app/staticfiles app
PREV_HEAD=$(as_owner git -C "$APP" rev-parse HEAD)
echo "$PREV_HEAD" > "$BACKUP/prev-head"
NGINX_FILES=$(grep -lE "server_name[[:space:]]+([^;]*[[:space:]])?(www\.)?brizz\.uz([[:space:]][^;]*)?;" /etc/nginx/sites-enabled/* 2>/dev/null | xargs -r readlink -f | sort -u || true)
[ -n "$NGINX_FILES" ] || { echo "No nginx file with server_name brizz.uz found; stopping before any change."; exit 1; }
for f in $NGINX_FILES; do cp -a "$f" "$BACKUP/$(basename "$f").nginx"; echo "nginx file: $f"; done

say "ROM site: switch to $BRANCH"
as_owner git -C "$APP" fetch -q "$REPO" "$BRANCH"
as_owner git -C "$APP" checkout -q -f -B "$BRANCH" FETCH_HEAD
as_owner git -C "$APP" log --oneline -1
as_owner "$APP/venv/bin/python" "$APP/manage.py" collectstatic --noinput -v 0
as_owner "$APP/venv/bin/python" "$APP/manage.py" check --deploy 2>&1 | tail -1 || true

say "Portfolio to $PORTFOLIO"
mkdir -p "$PORTFOLIO"
cp "$APP"/portfolio/index.html "$APP"/portfolio/boards.js "$APP"/portfolio/motion.js "$PORTFOLIO"/
chmod 755 "$PORTFOLIO"; chmod 644 "$PORTFOLIO"/*

say "Restart the site"
if systemctl is-enabled -q brizz.service 2>/dev/null; then
  systemctl restart brizz.service; sleep 3; systemctl is-active brizz.service
else
  MASTER=$(pgrep -o -f "bind 127.0.0.1:8001" || true)
  [ -n "$MASTER" ] && kill -HUP "$MASTER" && sleep 4 && echo "gunicorn reloaded (pid $MASTER)"
fi

say "nginx"
mkdir -p "$(dirname "$SNIPPET")"
cp "$APP/deploy/live/brizz-split.conf" "$SNIPPET"
for f in $NGINX_FILES; do
  grep -q "include $SNIPPET;" "$f" || sed -i -E "/server_name[[:space:]]+([^;]*[[:space:]])?(www\.)?brizz\.uz([[:space:]][^;]*)?;/a\\    include $SNIPPET;" "$f"
done
if nginx -t 2>&1; then
  systemctl reload nginx
else
  echo "nginx rejected the change: restoring the old config."
  for f in $NGINX_FILES; do cp -a "$BACKUP/$(basename "$f").nginx" "$f"; done
  rm -f "$SNIPPET"; nginx -t && systemctl reload nginx
  exit 1
fi

cat > "$BACKUP/rollback.sh" <<RB
#!/usr/bin/env bash
set -e
$(for f in $NGINX_FILES; do echo "cp -a '$BACKUP/$(basename "$f").nginx' '$f'"; done)
rm -f '$SNIPPET'
nginx -t && systemctl reload nginx
sudo -u '$OWNER' -H git -C '$APP' checkout -q -f '$PREV_HEAD'
sudo -u '$OWNER' -H '$APP/venv/bin/python' '$APP/manage.py' collectstatic --noinput -v 0
systemctl restart brizz.service 2>/dev/null || kill -HUP \$(pgrep -o -f 'bind 127.0.0.1:8001')
echo "Rolled back."
RB
chmod +x "$BACKUP/rollback.sh"

say "Checks"
sleep 2
code() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "https://brizz.uz$1"; }
for p in / /ports/ /ports/devices/ /ports/tweaks/ /ports/blog/ /ports/about/ /devices/ /admin/login/; do
  printf '%-18s %s\n' "$p" "$(code "$p")"
done
curl -s https://brizz.uz/ | grep -q "brizz, from Tashkent" && echo "portfolio: OK" || echo "portfolio: NOT FOUND"

say "Done. To undo everything: bash $BACKUP/rollback.sh"
