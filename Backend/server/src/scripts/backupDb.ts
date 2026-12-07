import { closeDatabase, initializeDatabase } from '../config/prisma.js';
import { createLocalBackup } from '../services/backup.service.js';

async function run(): Promise<void> {
  await initializeDatabase();
  const { snapshot: _snapshot, ...metadata } = await createLocalBackup();
  console.log('PostgreSQL JSON snapshot created successfully:');
  console.log(JSON.stringify(metadata, null, 2));
  await closeDatabase();
}

run().catch(async (error) => {
  console.error('Snapshot backup failed:', error);
  await closeDatabase();
  process.exit(1);
});
