import 'server-only';
import type { Pool } from 'pg';
import { migrate } from './migrations';

// The AppMap database (spec 4d): Postgres on Railway, one per deployment. It holds IDs, counts and times only:
// state derived from git and GitHub, plus operational state. The repo stays the source of truth, and
// `npm run db:rebuild --workspace=@appmap/web` deletes the database and rebuilds it from git and GitHub.
// Never text derived from the client's code, and never a secret value.

/** The small part of a Postgres client that AppMap uses. `pg` and PGlite (in tests) both fit it. */
export interface Db {
  query<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Runs one or more statements with no parameters, e.g. a migration. */
  exec(sql: string): Promise<void>;
}

/**
 * A pooled connection to `url`. `pg` loads on the first query, so modules that only name the types (and the tests,
 * which use PGlite) do not load it.
 */
export function pgDb(url: string): Db & { end(): Promise<void> } {
  let pool: Promise<Pool> | undefined;
  const get = () => (pool ??= import('pg').then(({ default: pg }) => new pg.Pool({ connectionString: url, max: 5 })));
  return {
    query: async (sql, params) => ({ rows: (await (await get()).query(sql, params as any[])).rows }),
    exec: async (sql) => {
      await (await get()).query(sql);
    },
    end: async () => {
      if (pool) await (await pool).end();
    },
  };
}

let shared: Promise<Db | null> | undefined;

/**
 * The deployment's database, migrated on first use, or null when `DATABASE_URL` is not set. Without a database, every
 * page that works from plain files still works; the pages that need it say so.
 */
export function getDb(): Promise<Db | null> {
  const url = process.env.DATABASE_URL;
  if (!url) return Promise.resolve(null);
  shared ??= (async () => {
    const db = pgDb(url);
    await migrate(db);
    return db;
  })().catch((error) => {
    // The next request tries again: the database may come up after the web app.
    shared = undefined;
    throw error;
  });
  return shared;
}

/** The database, or null when it is not set or does not answer. A page then shows what works from plain files. */
export async function tryDb(): Promise<Db | null> {
  try {
    return await getDb();
  } catch (error) {
    console.warn(`Database: ${(error as Error).message}`);
    return null;
  }
}

/** The id of a repo row, made on first use. `fullName` is `owner/repo`, kept in lower case. */
export async function repoId(db: Db, fullName: string): Promise<number> {
  const name = fullName.toLowerCase();
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO appmap.repos (full_name) VALUES ($1)
     ON CONFLICT (full_name) DO UPDATE SET full_name = EXCLUDED.full_name
     RETURNING id`,
    [name],
  );
  return rows[0].id;
}
