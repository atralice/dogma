// Server modules import `server-only`, which throws outside a React server build. Tests and scripts/db.ts run them in plain Node.
require.cache[require.resolve('server-only')] = { exports: {}, loaded: true };
