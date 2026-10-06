// The database interface and the helpers every index uses. No server-only import: the tests and the local preview
// use them with PGlite.

/** The small part of a Postgres client that AppMap uses. `pg` and PGlite (in tests) both fit it. */
export interface Db {
  query<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Runs one or more statements with no parameters, e.g. a migration. */
  exec(sql: string): Promise<void>;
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
