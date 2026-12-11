import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDatabaseClient } from './client.js';

const DEFAULT_LOCAL_DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/game_board_arena';

export function getMigrationsFolder(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(currentDir, '../../drizzle');
}

export async function runMigrations(
  databaseUrl: string = process.env['DATABASE_URL'] ?? DEFAULT_LOCAL_DATABASE_URL,
): Promise<void> {
  const { pool, db } = createDatabaseClient(databaseUrl);
  try {
    await migrate(db, { migrationsFolder: getMigrationsFolder() });
  } finally {
    await pool.end();
  }
}

const isEntryPoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('migrate.ts') || process.argv[1].endsWith('migrate.js'));

if (isEntryPoint) {
  runMigrations()
    .then(() => {
      console.log('Database migrations applied successfully.');
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Failed to apply database migrations: ${message}`);
      process.exit(1);
    });
}
