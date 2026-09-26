// Fixture data for screenshots

export const fixtureRepos = [
  { owner: 'acme', repo: 'api-server', fullName: 'acme/api-server', hasMap: true },
  { owner: 'acme', repo: 'web-frontend', fullName: 'acme/web-frontend', hasMap: true },
  { owner: 'acme', repo: 'auth-service', fullName: 'acme/auth-service', hasMap: false },
  { owner: 'acme', repo: 'data-pipeline', fullName: 'acme/data-pipeline', hasMap: true },
];

export const fixtureMapData = {
  config: {
    schema: 'v3',
    name: 'acme-api',
    repo: 'acme/api-server',
  },
  surfaces: [
    { id: 'api', name: 'API', description: 'REST API endpoints' },
    { id: 'auth', name: 'Authentication', description: 'User auth & sessions' },
    { id: 'data', name: 'Data Layer', description: 'Database models' },
  ],
  features: [
    { id: 'user-api', name: 'User API', surface: 'api', description: 'User CRUD operations' },
    { id: 'auth-flow', name: 'OAuth Flow', surface: 'auth', description: 'OAuth2 authentication' },
    { id: 'session-mgmt', name: 'Session Management', surface: 'auth', description: 'Session lifecycle' },
    { id: 'user-model', name: 'User Model', surface: 'data', description: 'User data schema' },
    { id: 'api-keys', name: 'API Keys', surface: 'api', description: 'API key management' },
  ],
  zones: [
    { id: 'controllers', name: 'Controllers', path: 'src/controllers', description: 'HTTP request handlers' },
    { id: 'models', name: 'Models', path: 'src/models', description: 'Data models' },
    { id: 'middleware', name: 'Middleware', path: 'src/middleware', description: 'Express middleware' },
    { id: 'utils', name: 'Utilities', path: 'src/utils', description: 'Helper functions' },
  ],
  ownership: [
    { subject: { surface: 'api' }, owner: '@platform-team', criticality: 'high' },
    { subject: { surface: 'auth' }, owner: '@security-team', criticality: 'critical' },
    { subject: { feature: 'user-api' }, owner: '@api-team', criticality: 'high' },
  ],
  errors: [
    { file: 'src/api/users.ts', error: 'Missing feature reference for getUsers function' },
    { file: 'src/auth/oauth.ts', error: 'Zone middleware not mapped to any feature' },
  ],
};

export const fixturePackData = {
  feature: {
    id: 'user-api',
    name: 'User API',
    surface: 'api',
    description: 'User CRUD operations',
  },
  ownership: {
    owner: '@api-team',
    criticality: 'high',
  },
  zones: [
    'src/controllers/user-controller.ts',
    'src/models/user.ts',
    'src/utils/validation.ts',
  ],
  yaml: `surfaces:
  - id: api
    name: API
    features:
      - id: user-api
        name: User API
        description: User CRUD operations

zones:
  - id: controllers
    name: Controllers
    path: src/controllers
  - id: models
    name: Models
    path: src/models

ownership:
  - subject:
      feature: user-api
    owner: "@api-team"
    criticality: high`,
};
