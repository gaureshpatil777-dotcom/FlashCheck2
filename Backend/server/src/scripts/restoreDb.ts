import fs from 'node:fs';
import path from 'node:path';
import { closeDatabase, initializeDatabase } from '../config/prisma.js';
import {
  listLocalBackups,
  restoreLocalBackup,
  restoreSnapshotDocument,
  type SnapshotDocument,
} from '../services/backup.service.js';

async function run(): Promise<void> {
  const fileArg = process.argv.find((arg) => arg.startsWith('--file='));
  const confirmed = process.argv.includes('--confirm');

  if (!fileArg || !confirmed) {
    const available = listLocalBackups();
    console.error('Usage: npm run db:restore -- --file=<snapshot.json> --confirm');
    console.error('Available snapshots:', available.map((b) => b.filename));
    process.exit(1);
  }

  await initializeDatabase();
  const fileValue = fileArg.slice('--file='.length).trim();

  if (path.isAbsolute(fileValue) || fileValue.includes('/') || fileValue.includes('\\')) {
    const parsed = JSON.parse(fs.readFileSync(fileValue, 'utf8')) as SnapshotDocument;
    const result = await restoreSnapshotDocument(parsed, path.basename(fileValue));
    console.log('Database restored from snapshot:', JSON.stringify(result, null, 2));
  } else {
    const result = await restoreLocalBackup(fileValue);
    console.log('Database restored from snapshot:', JSON.stringify(result, null, 2));
  }

  await closeDatabase();
}

run().catch(async (error) => {
  console.error('Snapshot restore failed:', error);
  await closeDatabase();
  process.exit(1);
});
