import 'server-only';
import type { Pool } from 'pg';
import type { Db } from './db';
import { migrate } from './migrations';

// The AppMap database (spec 4d): Postgres on Railway, one per deployment. It holds IDs, counts and times only:
// state derived from git and GitHub, plus operational state. The repo stays the source of truth, and
// `npm run db:rebuild --workspace=@appmap/web` deletes the database and rebuilds it from git and GitHub.
// Never text derived from the client's code, and never a secret value.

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
 * The deployment's database, migrated on first use. Null when `DATABASE_URL` is not set or the database does not
 * answer: every page that works from plain files still works, and the pages that need it say so.
 */
export async function tryDb(): Promise<Db | null> {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  try {
    shared ??= (async () => {
      const db = pgDb(url);
      await migrate(db);
      return db;
    })();
    return await shared;
  } catch (error) {
    // The next request tries again: the database may come up after the web app.
    shared = undefined;
    console.warn(`Database: ${(error as Error).message}`);
    return null;
  }
}
