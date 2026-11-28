#!/usr/bin/env bash
set -euo pipefail

export PATH="/home/kayra/.nvm/versions/node/v26.13.1/bin:$PATH"
APP="/home/kayra/lexicore"

pm2 delete lexicore >/dev/null 2>&1 || true
pm2 start "$APP/server/index.mjs" --name lexicore --cwd "$APP"
pm2 save >/dev/null 2>&1 || true
sleep 2

echo "=== HEALTH ==="
curl -fsS http://127.0.0.1:3002/api/health
echo ""

echo "=== SECURITY HEADERS ==="
curl -fsSI http://127.0.0.1:3002/ | grep -iE 'content-security-policy|x-frame-options|x-content-type-options|referrer-policy|cross-origin'

echo "=== LISTEN CHECK (must be 127.0.0.1:3002 only) ==="
ss -tulpn | grep 3002

echo "=== BACKUP TEST ==="
"$APP/deploy/backup-vps.sh"
ls -la /home/kayra/backups/lexicore

echo "=== FILE PERMISSIONS ==="
chmod 600 "$APP/.env" "$APP/data/lexicore.db"
stat -c '%a %n' "$APP/.env" "$APP/data" "$APP/data/lexicore.db"

echo "=== SSHD AUDIT ==="
grep -iE '^(PermitRootLogin|PasswordAuthentication|PubkeyAuthentication|Port|X11Forwarding)' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null || true

echo "=== CRONTAB ==="
crontab -l
