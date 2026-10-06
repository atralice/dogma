import { PGlite } from '@electric-sql/pglite';
import type { Db } from '../db/db';
import { migrate, MIGRATIONS, type Migration } from '../db/migrations';

/** A real Postgres in this process, empty and migrated: the tests need no database server. */
export async function testDb(migrations: readonly Migration[] = MIGRATIONS): Promise<Db & { pg: PGlite }> {
  const pg = new PGlite();
  const db = {
    pg,
    query: async (sql: string, params?: unknown[]) => ({ rows: (await pg.query<any>(sql, params as any[])).rows }),
    exec: async (sql: string) => {
      await pg.exec(sql);
    },
  };
  await migrate(db, migrations);
  return db;
}
