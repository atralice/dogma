import type { Db } from './db';

// Names imported from GitHub Actions (spec 5e). Names only.

export interface ProviderName {
  name: string;
  kind: 'secret' | 'variable';
}

export const ACTIONS = 'github-actions';

/**
 * The names in the GitHub API answers for secrets and variables. A variable comes with its value: only the name is
 * kept, and the value goes out of scope here.
 */
export function actionsNamesFrom(secrets: { secrets?: Array<{ name?: unknown }> } | null, variables: { variables?: Array<{ name?: unknown }> } | null): ProviderName[] {
  const names = (list: Array<{ name?: unknown }> | undefined, kind: ProviderName['kind']) =>
    (list ?? []).flatMap((x) => (typeof x?.name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(x.name) ? [{ name: x.name, kind }] : []));
  return [...names(secrets?.secrets, 'secret'), ...names(variables?.variables, 'variable')];
}

/** Replaces the names of one provider for a repo. */
export async function saveNames(db: Db, repo: number, source: string, names: readonly ProviderName[], at: Date = new Date()): Promise<void> {
  await db.query('DELETE FROM appmap.secret_names WHERE repo_id = $1 AND source = $2', [repo, source]);
  for (const n of names) {
    await db.query(
      'INSERT INTO appmap.secret_names (repo_id, source, kind, name, imported_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING',
      [repo, source, n.kind, n.name, at],
    );
  }
  await db.query(
    `INSERT INTO appmap.name_imports (repo_id, source, imported_at, count) VALUES ($1, $2, $3, $4)
     ON CONFLICT (repo_id, source) DO UPDATE SET imported_at = EXCLUDED.imported_at, count = EXCLUDED.count`,
    [repo, source, at, names.length],
  );
}

export async function importedNames(db: Db, repo: number, source: string = ACTIONS): Promise<{ names: ProviderName[]; importedAt: string | null }> {
  const { rows } = await db.query<{ name: string; kind: ProviderName['kind']; imported_at: Date }>(
    'SELECT name, kind, imported_at FROM appmap.secret_names WHERE repo_id = $1 AND source = $2 ORDER BY name, kind',
    [repo, source],
  );
  const last = await db.query<{ imported_at: Date }>('SELECT imported_at FROM appmap.name_imports WHERE repo_id = $1 AND source = $2', [repo, source]);
  return { names: rows.map((r) => ({ name: r.name, kind: r.kind })), importedAt: last.rows[0] ? new Date(last.rows[0].imported_at).toISOString() : null };
}
