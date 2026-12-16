#!/usr/bin/env bash
# Read-only look at the server before the /ports deploy. Changes nothing.
echo "=== whoami: $(whoami) on $(hostname)"
echo "=== /srv/brizz"; ls -la /srv/brizz
echo "=== app git"; cd /srv/brizz/app 2>/dev/null && { git remote -v | head -2; git branch --show-current; git log --oneline -3; echo "-- status"; git status --short | head -30; }
echo "=== service"; systemctl is-active brizz.service; systemctl cat brizz.service 2>/dev/null | grep -E "User|ExecStart"
echo "=== nginx enabled"; ls -la /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null
for f in /etc/nginx/sites-enabled/* /etc/nginx/conf.d/*.conf; do
  [ -f "$f" ] || continue
  if grep -q "brizz" "$f"; then echo "=== NGINX FILE: $(readlink -f "$f")"; cat "$f"; fi
done
echo "=== tools"; which node python3 git | head
echo "=== DONE"
