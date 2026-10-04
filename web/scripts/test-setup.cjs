// Server modules import `server-only`, which throws outside a React server build. Tests run them in plain Node.
require.cache[require.resolve('server-only')] = { exports: {}, loaded: true };
