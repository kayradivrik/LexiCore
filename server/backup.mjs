import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Safe online SQLite backup utility (uses VACUUM INTO so WAL writes never corrupt backups).
 * Usage on VPS cron (e.g. daily at 03:00):
 *   node server/backup.mjs
 */
const dataDir = process.env.DATA_DIR || path.resolve('data');
const dbPath = process.env.DB_PATH || path.join(dataDir, 'lexicore.db');
const backupDir = process.env.BACKUP_DIR || path.join(dataDir, 'backups');
const keepDays = Number(process.env.BACKUP_KEEP_DAYS || 14);

if (!fs.existsSync(dbPath)) {
  console.error(`Veritabanı bulunamadı: ${dbPath}`);
  process.exit(1);
}

fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const targetPath = path.join(backupDir, `lexicore-${stamp}.db`);

const db = new DatabaseSync(dbPath);
const escaped = targetPath.replace(/'/g, "''");
db.exec(`VACUUM INTO '${escaped}';`);
db.close();

// Prune backups older than keepDays
const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
for (const file of fs.readdirSync(backupDir)) {
  if (!file.startsWith('lexicore-') || !file.endsWith('.db')) continue;
  const full = path.join(backupDir, file);
  const stat = fs.statSync(full);
  if (stat.mtimeMs < cutoff) {
    fs.unlinkSync(full);
  }
}

console.log(`SQLite yedeği alındı: ${targetPath}`);
