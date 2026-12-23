import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

// Global connection variable to prevent multiple instances during hot reloads in development
const globalForDb = globalThis as unknown as {
  postgresClient: postgres.Sql | undefined;
};

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error('Set DATABASE_URL before using database routes');
  return (globalForDb.postgresClient ??= postgres(url, { prepare: false, max: 10 }));
}

export const db = drizzle(connect(), { schema });
