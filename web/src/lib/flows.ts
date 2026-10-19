import type { AppMap, Feature } from '@appmap/core';
import { featureFlows, labelsFor } from '@appmap/core';

// Where a feature sits in each grouping (#42). Flows have no page: the map draws them (D-181-1).
// A flow is an ordered path a user follows to a goal, across surfaces: `.map/flows/<id>.yaml`.
// A role is a kind of user of the mapped app: the `audiences` in appmap.yaml.
// Core loads and checks flows (D-30).

/** Where a feature sits in each grouping: its flows (with the step), roles and apps. */
export interface FeatureGroupings {
  flows: Array<{ id: string; title: string; step: number; steps: number; optional: boolean }>;
  roles: Array<{ id: string; title: string }>;
  apps: Array<{ id: string; title: string }>;
}

export function featureGroupings(map: AppMap, feature: Feature): FeatureGroupings {
  return { flows: featureFlows(map, feature.id), roles: labelsFor(map, feature, 'audiences'), apps: labelsFor(map, feature, 'appears_in') };
}
