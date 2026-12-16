#!/usr/bin/env bash
# Deploy brizz.uz with the portfolio at / and the ROM site at /ports.
# Run on the server as root, from /srv/brizz:  bash app/deploy/deploy.sh
# The nginx change is applied by hand the first time (see README.md);
# this script never edits nginx files.
set -euo pipefail

APP=/srv/brizz/app
PORTFOLIO=/srv/brizz/portfolio
BRANCH=${BRANCH:-feat/ports-split}

echo "== portfolio =="
# Copy the built portfolio folder here first, e.g. from your PC:
#   scp index.html boards.js motion.js root@SERVER:/srv/brizz/portfolio-new/
if [ -d /srv/brizz/portfolio-new ]; then
  rm -rf "$PORTFOLIO.old"
  [ -d "$PORTFOLIO" ] && mv "$PORTFOLIO" "$PORTFOLIO.old"
  mv /srv/brizz/portfolio-new "$PORTFOLIO"
  chown -R brizz:brizz "$PORTFOLIO"
fi
test -f "$PORTFOLIO/index.html" || { echo "portfolio missing"; exit 1; }

echo "== ROM site =="
sudo -u brizz git -C "$APP" fetch origin
sudo -u brizz git -C "$APP" checkout "$BRANCH"
sudo -u brizz git -C "$APP" pull --ff-only origin "$BRANCH"
sudo -u brizz "$APP/venv/bin/pip" install -q -r "$APP/requirements.txt"
sudo -u brizz "$APP/venv/bin/python" "$APP/manage.py" migrate --noinput
sudo -u brizz "$APP/venv/bin/python" "$APP/manage.py" collectstatic --noinput
systemctl restart brizz.service
sleep 3
systemctl is-active brizz.service

echo "== checks (through gunicorn) =="
code() { curl -s -o /dev/null -w '%{http_code}' -H 'Host: brizz.uz' "http://127.0.0.1:8001$1"; }
for p in /ports/ /ports/devices/ /ports/tweaks/ /ports/blog/ /ports/about/ /admin/login/; do
  echo "$p $(code $p)"
done
