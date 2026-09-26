// Dogfood data: AppMap-on-AppMap, from the repo's own .map/ (Sep 2026).
// Commit counts come from git history; coverage and pack sizes are illustrative until those exist.
import type { CriticalityLevel, FeatureStatus, SurfaceStatus } from '../src/index.js';

export interface FeatureRow {
  id: string;
  title: string;
  surface: string;
  surfaceStatus: SurfaceStatus;
  status: FeatureStatus;
  criticality: CriticalityLevel;
  owner: string;
  backups: number;
  explained: number;
  touched: number;
  total: number;
  zones: string[];
  week: number[];
}

export const features: FeatureRow[] = [
  { id: 'map-validate', title: 'Map Validate', surface: 'cli', surfaceStatus: 'active', status: 'building', criticality: 'critical', owner: 'atralice', backups: 0, explained: 0, touched: 1, total: 1, zones: ['cli', 'map-files'], week: [0, 0, 0, 0, 2, 1, 0] },
  { id: 'map-pack', title: 'Map Pack', surface: 'cli', surfaceStatus: 'active', status: 'building', criticality: 'critical', owner: 'atralice', backups: 0, explained: 0, touched: 1, total: 1, zones: ['cli', 'map-files'], week: [0, 0, 0, 0, 2, 0, 0] },
  { id: 'map-whoowns', title: 'Map WhoOwns', surface: 'cli', surfaceStatus: 'active', status: 'candidate', criticality: 'standard', owner: 'atralice', backups: 0, explained: 1, touched: 1, total: 1, zones: ['cli', 'map-files'], week: [0, 0, 0, 0, 0, 1, 0] },
  { id: 'surface-feature-model', title: 'Surface & Feature Model', surface: 'map-authoring', surfaceStatus: 'active', status: 'shipped', criticality: 'standard', owner: 'atralice', backups: 0, explained: 1, touched: 1, total: 1, zones: ['docs', 'map-files'], week: [1, 0, 0, 0, 1, 0, 0] },
  { id: 'zone-model', title: 'Zone Model', surface: 'map-authoring', surfaceStatus: 'active', status: 'building', criticality: 'standard', owner: 'atralice', backups: 0, explained: 1, touched: 2, total: 2, zones: ['docs', 'map-files'], week: [0, 0, 0, 0, 2, 1, 0] },
  { id: 'jev-gates', title: 'JEV Quality Gates', surface: 'control', surfaceStatus: 'active', status: 'candidate', criticality: 'standard', owner: 'atralice', backups: 0, explained: 0, touched: 0, total: 0, zones: ['docs'], week: [0, 0, 0, 0, 0, 0, 0] },
  { id: 'github-sync', title: 'GitHub Sync', surface: 'integrations', surfaceStatus: 'planned', status: 'candidate', criticality: 'standard', owner: 'atralice', backups: 0, explained: 0, touched: 0, total: 0, zones: ['github'], week: [0, 0, 0, 0, 0, 0, 0] },
];

/** Commits per zone per day, Sep 12 → Sep 25. */
export const pulse = [
  { label: 'cli', counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0] },
  { label: 'map-files', counts: [0, 0, 0, 0, 0, 0, 1, 0, 0, 2, 1, 0, 0, 0] },
  { label: 'docs', counts: [0, 0, 0, 0, 0, 0, 2, 2, 0, 3, 1, 0, 0, 0] },
  { label: 'github', counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
];
export const pulseAxis = ['12', null, null, '15', null, null, '18', null, null, '21', null, null, null, '25'];

export const packSegments = [
  { label: 'feature+surface', tokens: 620 },
  { label: 'decisions', tokens: 540 },
  { label: 'zones+paths', tokens: 710 },
  { label: 'owners+crit', tokens: 240 },
];
