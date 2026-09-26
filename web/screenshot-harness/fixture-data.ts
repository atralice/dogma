// Test fixture data for screenshot harness - NOT SHIPPED IN PRODUCTION
import type { Surface, Feature, Zone, CriticalityEntry, OwnershipEntry } from '@appmap/core';

export const fixtureMapData = {
  config: {
    schema_version: 3,
    name: 'example-app',
    github: 'exampleorg/example-app',
    modes: ['eng']
  },
  surfaces: [
    {
      id: 'web',
      title: 'Web Application',
      what: 'Customer-facing web interface',
      owners: ['frontend-team'],
      status: 'active'
    },
    {
      id: 'api',
      title: 'REST API',
      what: 'Core backend API service',
      owners: ['backend-team'],
      status: 'active'
    }
  ] as Surface[],
  features: [
    {
      id: 'user-auth',
      surface: 'web',
      title: 'User Authentication',
      what: 'Login and registration flow',
      why: 'Required for personalized experience',
      status: 'shipped',
      owners: ['security-team', 'frontend-team'],
      zones: ['auth-service', 'web-ui']
    },
    {
      id: 'dashboard',
      surface: 'web',
      title: 'Dashboard',
      what: 'Main user dashboard with metrics',
      status: 'building',
      owners: ['frontend-team'],
      zones: ['web-ui', 'analytics']
    },
    {
      id: 'data-api',
      surface: 'api',
      title: 'Data API',
      what: 'RESTful data access endpoints',
      status: 'shipped',
      owners: ['backend-team'],
      zones: ['api-server']
    }
  ] as Feature[],
  zones: [
    {
      id: 'web-ui',
      kind: 'package',
      title: 'Web UI',
      paths: ['src/components/**', 'src/pages/**']
    },
    {
      id: 'auth-service',
      kind: 'service',
      title: 'Auth Service',
      paths: ['services/auth/**']
    },
    {
      id: 'api-server',
      kind: 'package',
      title: 'API Server',
      paths: ['src/api/**', 'src/routes/**']
    },
    {
      id: 'analytics',
      kind: 'package',
      title: 'Analytics',
      paths: ['src/analytics/**']
    }
  ] as Zone[],
  decisions: [],
  ownership: [
    {
      subject: 'feature:user-auth',
      owners: ['security-team', 'frontend-team']
    },
    {
      subject: 'feature:dashboard',
      owners: ['frontend-team']
    },
    {
      subject: 'zone:auth-service',
      owners: ['security-team']
    }
  ] as OwnershipEntry[],
  criticality: [
    {
      subject: 'feature:user-auth',
      level: 'critical' as const
    },
    {
      subject: 'feature:data-api',
      level: 'critical' as const
    }
  ] as CriticalityEntry[],
  errors: [
    {
      file: '.map/features/draft.yaml',
      error: 'Missing required field: status'
    }
  ]
};

export const fixtureRepos = [
  { owner: 'exampleorg', repo: 'example-app', fullName: 'exampleorg/example-app', hasMap: true },
  { owner: 'exampleorg', repo: 'frontend', fullName: 'exampleorg/frontend', hasMap: true },
  { owner: 'exampleorg', repo: 'backend', fullName: 'exampleorg/backend', hasMap: false },
  { owner: 'exampleorg', repo: 'docs', fullName: 'exampleorg/docs', hasMap: true }
];

export const fixtureSession = {
  user: {
    name: 'Jane Developer',
    email: 'jane@example.com',
    image: null
  },
  expires: '2026-12-31'
};
