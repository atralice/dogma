import type { Db } from './db';

// The database schema, as ordered migrations. Every table lives in the `appmap` schema, so a rebuild drops one schema.
//
// Rules for a new migration:
// - Add it at the end. Never change one that has run: a deploy skips ids it has already applied.
// - Make every statement safe to run twice (IF NOT EXISTS): two web processes can start at the same time.
// - Store IDs, counts and times only (spec 4d): a GitHub login, a pull request number, a commit sha, a branch name, a
//   decision uid or a map id such as `feature:sign-in`. Never a title, a body, a commit message, a summary or a
//   secret value: pages read text from GitHub when they show it. The test "every text column is an id" checks this.

export interface Migration {
  id: string;
  sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    id: '001_init',
    sql: `
      -- A repository the App reads: owner/repo in lower case.
      CREATE TABLE IF NOT EXISTS appmap.repos (
        id serial PRIMARY KEY,
        full_name text NOT NULL UNIQUE
      );

      -- People who signed in, by GitHub login. Login identities live only here, never in the repo (spec 4d).
      CREATE TABLE IF NOT EXISTS appmap.users (
        login text PRIMARY KEY,
        first_seen_at timestamptz NOT NULL DEFAULT now(),
        last_seen_at timestamptz NOT NULL DEFAULT now()
      );

      -- When a person last opened a page of a repo: "what changed since your last visit". Read state: reset by a rebuild.
      CREATE TABLE IF NOT EXISTS appmap.visits (
        login text NOT NULL,
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        page text NOT NULL,
        last_at timestamptz NOT NULL,
        previous_at timestamptz,
        PRIMARY KEY (login, repo_id, page)
      );


      -- The event log, as IDs, counts and times: GitHub webhooks, usage events from the harnesses, and AppMap's own
      -- events (ticket picks, step-ins). \`delivery\` makes a webhook delivery count once.
      CREATE TABLE IF NOT EXISTS appmap.events (
        id bigserial PRIMARY KEY,
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        source text NOT NULL CHECK (source IN ('github', 'plugin', 'appmap')),
        kind text NOT NULL,
        at timestamptz NOT NULL,
        actor text,
        ticket int,
        pr int,
        sha text,
        session text,
        count int,
        tokens bigint,
        ms bigint,
        delivery text UNIQUE
      );
      CREATE INDEX IF NOT EXISTS events_repo_kind_at ON appmap.events (repo_id, kind, at);

      -- Pull requests, from GitHub: the source of the metrics that a rebuild must bring back the same.
      -- has_proof and has_summary say whether the description has the AppMap blocks; the text stays on GitHub.
      CREATE TABLE IF NOT EXISTS appmap.pull_requests (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        number int NOT NULL,
        state text NOT NULL CHECK (state IN ('open', 'closed', 'merged')),
        draft boolean NOT NULL DEFAULT false,
        author text,
        head_ref text NOT NULL,
        head_sha text NOT NULL,
        base_ref text NOT NULL,
        created_at timestamptz NOT NULL,
        closed_at timestamptz,
        merged_at timestamptz,
        closes int[] NOT NULL DEFAULT '{}',
        has_proof boolean NOT NULL DEFAULT false,
        has_summary boolean NOT NULL DEFAULT false,
        PRIMARY KEY (repo_id, number)
      );

      -- Who did what in AppMap, and when.
      CREATE TABLE IF NOT EXISTS appmap.audit_log (
        id bigserial PRIMARY KEY,
        at timestamptz NOT NULL DEFAULT now(),
        actor text,
        action text NOT NULL,
        repo_id int REFERENCES appmap.repos(id) ON DELETE CASCADE,
        ref text
      );
    `,
  },
  {
    id: '002_change_index',
    sql: `
      -- Commits on the default branch. \`pr\` is the pull request that brought the commit, or null: a change outside
      -- the proof loop. "No proof attached" is derived: no pull request, or one with no proof bundle.
      CREATE TABLE IF NOT EXISTS appmap.commits (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        sha text NOT NULL,
        at timestamptz NOT NULL,
        author text,
        pr int,
        PRIMARY KEY (repo_id, sha)
      );
      CREATE INDEX IF NOT EXISTS commits_repo_at ON appmap.commits (repo_id, at);

      -- The parts and zones each pull request touched, as map ids (feature:sign-in, zone:web), from its files.
      CREATE TABLE IF NOT EXISTS appmap.pr_subjects (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        pr int NOT NULL,
        subject text NOT NULL,
        PRIMARY KEY (repo_id, pr, subject)
      );
      CREATE INDEX IF NOT EXISTS pr_subjects_subject ON appmap.pr_subjects (repo_id, subject);

      -- The parts and zones of each commit outside the proof loop. A commit from a pull request has its pull request's.
      CREATE TABLE IF NOT EXISTS appmap.commit_subjects (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        sha text NOT NULL,
        subject text NOT NULL,
        PRIMARY KEY (repo_id, sha, subject)
      );

      -- Reviews of pull requests: who and when, and the state. For rework and first-pass rate.
      CREATE TABLE IF NOT EXISTS appmap.reviews (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        id bigint NOT NULL,
        pr int NOT NULL,
        state text NOT NULL,
        actor text,
        at timestamptz NOT NULL,
        PRIMARY KEY (repo_id, id)
      );
    `,
  },
  {
    id: '003_decisions_inbox',
    sql: `
      -- The decisions inbox (spec 5g): each decision that an open pull request adds or changes and that has no answer
      -- (D-21), by uid. The text stays in the decision file on the branch. A row goes when the decision gets an answer
      -- on the branch, or when the pull request merges or closes: the item resolves.
      CREATE TABLE IF NOT EXISTS appmap.inbox_items (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        pr int NOT NULL,
        uid text NOT NULL,
        decision_id text NOT NULL,
        branch text NOT NULL,
        head_sha text NOT NULL,
        -- The person who answers it (a person id from the map), and since when it waits: its proposal date, else the PR's.
        assignee text,
        since timestamptz NOT NULL,
        PRIMARY KEY (repo_id, pr, uid)
      );
    `,
  },
  {
    id: '004_appmap_events',
    sql: `
      -- AppMap's own events (spec 5f). A ticket pick (copying the ticket prompt) starts the ticket clock; \`count\` is the
      -- number of tickets picked together, and \`important\` marks a ticket the developer wants to be involved in.
      ALTER TABLE appmap.events ADD COLUMN IF NOT EXISTS important boolean;
    `,
  },
  {
    id: '005_secret_names',
    sql: `
      -- Secret and variable names imported from a provider (spec 5e): GitHub Actions for now. Names only: a value that
      -- the provider returns is dropped in memory and never reaches this table, a log or a page.
      CREATE TABLE IF NOT EXISTS appmap.secret_names (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        source text NOT NULL,
        kind text NOT NULL CHECK (kind IN ('secret', 'variable')),
        name text NOT NULL,
        imported_at timestamptz NOT NULL,
        PRIMARY KEY (repo_id, source, kind, name)
      );
      -- When each provider was last read, also when it had no names.
      CREATE TABLE IF NOT EXISTS appmap.name_imports (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        source text NOT NULL,
        imported_at timestamptz NOT NULL,
        count int NOT NULL,
        PRIMARY KEY (repo_id, source)
      );
    `,
  },
  {
    id: '006_first_commit',
    sql: `
      -- When the first commit of a pull request was made: when the agent started (spec 5f, ticket to merge).
      ALTER TABLE appmap.pull_requests ADD COLUMN IF NOT EXISTS first_commit_at timestamptz;
    `,
  },
  {
    id: '007_local_checks',
    sql: `
      -- The last local check of each environment requirement on each machine (spec 5e, 5j): present, missing,
      -- wrong-version or unknown. The machine is a hash of its host name. Never a value. A rebuild resets them: the
      -- companion runs them again.
      CREATE TABLE IF NOT EXISTS appmap.local_checks (
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        machine text NOT NULL,
        requirement text NOT NULL,
        status text NOT NULL CHECK (status IN ('present', 'missing', 'wrong-version', 'unknown')),
        checked_at timestamptz NOT NULL,
        PRIMARY KEY (repo_id, machine, requirement)
      );
    `,
  },
  {
    id: '008_live_open_pulls',
    sql: `
      -- Open pull requests are read live from GitHub (in flight, the decisions inbox). The database keeps finished work only.
      DROP TABLE IF EXISTS appmap.inbox_items;
    `,
  },
  {
    id: '009_usage_schema',
    sql: `
      -- Usage events from the harnesses, from every session: also outside a GitHub repo (\`folder\` is a hash of the
      -- folder then) and from any harness. They live in their own schema, by repo name, not repo id: a rebuild drops
      -- the appmap schema and gives repos new ids, and these events have no other copy.
      CREATE SCHEMA IF NOT EXISTS appmap_usage;
      CREATE TABLE IF NOT EXISTS appmap_usage.events (
        id bigserial PRIMARY KEY,
        harness text NOT NULL,
        repo text,
        folder text,
        session text NOT NULL,
        kind text NOT NULL,
        at timestamptz NOT NULL,
        ticket int,
        tokens bigint,
        ms bigint,
        CHECK (repo IS NOT NULL OR folder IS NOT NULL)
      );
      CREATE INDEX IF NOT EXISTS usage_repo_at ON appmap_usage.events (repo, at);
      INSERT INTO appmap_usage.events (harness, repo, session, kind, at, ticket, tokens, ms)
        SELECT 'claude-code', r.full_name, e.session, e.kind, e.at, e.ticket, e.tokens, e.ms
        FROM appmap.events e JOIN appmap.repos r ON r.id = e.repo_id
        WHERE e.source = 'plugin' AND e.session IS NOT NULL;
      DELETE FROM appmap.events WHERE source = 'plugin';
    `,
  },
  {
    id: '010_usage_token_kinds',
    sql: `
      -- The four kinds of tokens, each on its own. \`tokens\` is the new tokens: input, output and cache writes. Cache
      -- reads grow with each request of a long session, far past the work done, so they are kept apart.
      ALTER TABLE appmap_usage.events ADD COLUMN IF NOT EXISTS input_tokens bigint;
      ALTER TABLE appmap_usage.events ADD COLUMN IF NOT EXISTS output_tokens bigint;
      ALTER TABLE appmap_usage.events ADD COLUMN IF NOT EXISTS cache_write_tokens bigint;
      ALTER TABLE appmap_usage.events ADD COLUMN IF NOT EXISTS cache_read_tokens bigint;
      -- Events from before the split counted cache reads in \`tokens\`: that number is wrong, so it is cleared. An event
      -- with the split always has cache_read_tokens, so this never clears one, also when a rebuild runs it again.
      UPDATE appmap_usage.events SET tokens = NULL WHERE tokens IS NOT NULL AND cache_read_tokens IS NULL;
    `,
  },
  {
    id: '011_invited_people',
    sql: `
      -- People with no GitHub account who sign in by invitation (spec 4d, #93). A row is a login identity: it lives only
      -- here, never in the repo. person_id names the person in .map/appmap.yaml; repo_id is the one repo the person can
      -- open. A rebuild drops these rows, so people are invited again.
      CREATE TABLE IF NOT EXISTS appmap.invited_people (
        id bigserial PRIMARY KEY,
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        person_id text NOT NULL,
        invited_by text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        last_seen_at timestamptz,
        UNIQUE (repo_id, person_id)
      );

      -- One-time invitation links. code_hash is the SHA-256 of the code in the link; the code itself is never stored.
      CREATE TABLE IF NOT EXISTS appmap.invites (
        code_hash text PRIMARY KEY,
        repo_id int NOT NULL REFERENCES appmap.repos(id) ON DELETE CASCADE,
        person_id text NOT NULL,
        invited_by text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        used_at timestamptz
      );
    `,
  },
  {
    id: '012_module_subjects',
    sql: `
      -- Schema v5 calls the areas of the code modules (D-40): the map id zone:web is module:web now. Rename the ids that
      -- the sync already stored, so What changed and feature pages still find them. Safe to run twice.
      INSERT INTO appmap.pr_subjects (repo_id, pr, subject)
        SELECT repo_id, pr, 'module:' || substr(subject, 6) FROM appmap.pr_subjects WHERE subject LIKE 'zone:%'
        ON CONFLICT DO NOTHING;
      DELETE FROM appmap.pr_subjects WHERE subject LIKE 'zone:%';
      INSERT INTO appmap.commit_subjects (repo_id, sha, subject)
        SELECT repo_id, sha, 'module:' || substr(subject, 6) FROM appmap.commit_subjects WHERE subject LIKE 'zone:%'
        ON CONFLICT DO NOTHING;
      DELETE FROM appmap.commit_subjects WHERE subject LIKE 'zone:%';
    `,
  },
  {
    id: '013_usage_split',
    sql: `
      -- The new tokens so far in a session, by workflow step and by model (#107): [{ step?, model?, tokens }].
      -- Ids and counts only, like the other columns.
      ALTER TABLE appmap_usage.events ADD COLUMN IF NOT EXISTS split jsonb;
    `,
  },
  {
    id: '014_drop_local_checks',
    sql: `
      -- map connect left (D-48). Its check results have no reader.
      DROP TABLE IF EXISTS appmap.local_checks;
    `,
  },
  {
    id: '015_drop_usage',
    sql: `
      -- Usage collection left (D-175-2), and its tables go (D-175-4). The old usage events are gone for good.
      DROP SCHEMA IF EXISTS appmap_usage CASCADE;
    `,
  },
  {
    id: '016_drop_secret_names',
    sql: `
      -- The setup requirements and the names imported from GitHub Actions left (D-183-1). The imported names go for good.
      DROP TABLE IF EXISTS appmap.secret_names;
      DROP TABLE IF EXISTS appmap.name_imports;
    `,
  },
];

// Any number that is the same in every process: two processes that migrate at once take turns.
const LOCK = 7_811_078;

/** Applies the migrations that have not run yet, in order. Safe to call from several processes at once. */
export async function migrate(db: Db, migrations: readonly Migration[] = MIGRATIONS): Promise<string[]> {
  await db.exec(`
    BEGIN;
    SELECT pg_advisory_xact_lock(${LOCK});
    CREATE SCHEMA IF NOT EXISTS appmap;
    CREATE TABLE IF NOT EXISTS appmap.schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
    COMMIT;
  `);
  const done = new Set((await db.query<{ id: string }>('SELECT id FROM appmap.schema_migrations')).rows.map((r) => r.id));
  const applied: string[] = [];
  for (const m of migrations) {
    if (done.has(m.id)) continue;
    if (!/^[0-9]{3}_[a-z0-9_]+$/.test(m.id)) throw new Error(`Bad migration id: ${m.id}`);
    // Another process may apply it while this one waits for the lock: the statements are safe to run twice.
    await db.exec(`
      BEGIN;
      SELECT pg_advisory_xact_lock(${LOCK});
      ${m.sql}
      INSERT INTO appmap.schema_migrations (id) VALUES ('${m.id}') ON CONFLICT (id) DO NOTHING;
      COMMIT;
    `);
    applied.push(m.id);
  }
  return applied;
}
