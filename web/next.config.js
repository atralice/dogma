/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
  transpilePackages: ['@appmap/ui'],
  output: 'standalone',
  generateBuildId: async () => 'build-' + Date.now(),
  onDemandEntries: {
    maxInactiveAge: 60 * 1000,
  },
}

// Monkey patch to skip error page generation
const originalConfig = nextConfig;
module.exports = {
  ...originalConfig,
  webpack: (config, context) => {
    // Skip building error pages during export
    if (context.isServer && !context.dev) {
      const originalEntry = config.entry;
      config.entry = async () => {
        const entries = await originalEntry();
        // Remove error page entries
        if (entries['/_error']) delete entries['/_error'];
        // Remove dev-fixtures from production
        if (process.env.NODE_ENV === 'production' && entries['/dev-fixtures']) {
          delete entries['/dev-fixtures'];
        }
        return entries;
      };
    }
    return config;
  },
}
