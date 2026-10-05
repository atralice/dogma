// The AppMap database (spec 4d). Run from the repo root:
//   npm run db:migrate --workspace=@appmap/web                      apply new migrations
//   npm run db:rebuild --workspace=@appmap/web -- --yes [owner/repo...]
//                                                                   delete and rebuild from GitHub: every repo, or only the named ones
// Both read DATABASE_URL; the rebuild reads GitHub as the GitHub App (GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY).
import { pgDb } from '@/lib/db/client';
import { migrate } from '@/lib/db/migrations';
import { rebuild } from '@/lib/db/rebuild';
import { appReader } from '@/lib/db/github-reader';

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Set DATABASE_URL first (Railway: the Postgres service of project appmap).');
  const db = pgDb(url);
  try {
    if (command === 'migrate') {
      const applied = await migrate(db);
      console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'The database is up to date.');
    } else if (command === 'rebuild') {
      // A rebuild deletes sessions, read state, local check results and database-only events. Ask for --yes.
      if (!rest.includes('--yes')) {
        throw new Error('A rebuild deletes the AppMap data (every table, or only the repos that you name), then reads GitHub again. Sessions, read state, local check results and events that only the database has start fresh. Run it again with --yes.');
      }
      const repos = rest.filter((a) => !a.startsWith('--'));
      const counts = await rebuild(db, appReader(), repos);
      for (const [repo, steps] of Object.entries(counts)) {
        console.log(`${repo}: ${Object.entries(steps).map(([step, n]) => `${n} ${step}`).join(', ')}`);
      }
      console.log(`Rebuilt ${Object.keys(counts).length} repos.`);
    } else {
      throw new Error('Usage: db.ts migrate | rebuild --yes [owner/repo...]');
    }
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
