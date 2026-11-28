#!/usr/bin/env bash
set -euo pipefail

NODE_BIN="/home/kayra/.nvm/versions/node/v26.13.1/bin/node"
APP_DIR="/home/kayra/lexicore"
BACKUP_DIR="/home/kayra/backups/lexicore"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

DATA_DIR="$APP_DIR/data" DB_PATH="$APP_DIR/data/lexicore.db" BACKUP_DIR="$BACKUP_DIR" BACKUP_KEEP_DAYS=14 \
  "$NODE_BIN" "$APP_DIR/server/backup.mjs"

chmod 600 "$BACKUP_DIR"/lexicore-*.db 2>/dev/null || true
