import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

export type ServerDatabase = NodePgDatabase<typeof schema>;

export interface DatabaseConnection {
  pool: Pool;
  db: ServerDatabase;
}

export function createDatabaseClient(databaseUrl: string): DatabaseConnection {
  const pool = new Pool({
    connectionString: databaseUrl,
  });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export async function verifyDatabaseConnection(pool: Pool): Promise<void> {
  await pool.query('SELECT 1');
}
