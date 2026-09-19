export interface AppMapConfig {
  version: number;
  name: string;
  github: string | null;
  modes: string[];
}

export interface Flow {
  id: string;
  title: string;
  what: string;
  why: string;
  criticality?: string;
  owners?: string[];
  steps?: string[];
  regions?: string[];
}

export interface Decision {
  id: string;
  flow: string;
  status: 'confirmed' | 'inferred' | 'rejected';
  chosen?: string;
  rejected?: string;
  why_chosen?: string;
  why_rejected?: string;
  assumption?: {
    text: string;
    status: 'confirmed' | 'inferred';
  };
  evidence?: Array<{
    type: string;
    ref: string;
  }>;
}

export interface Region {
  id: string;
  kind: 'service' | 'db' | '3p' | 'package';
  title?: string;
  paths?: string[];
  deps?: string[];
}

export interface Ownership {
  subject: string;
  owners: string[];
  backup?: string[];
}

export interface Criticality {
  subject: string;
  level: 'critical' | 'standard' | 'experimental';
}

export interface CapabilityConfig {
  roles: Record<string, string[]>;
}

export interface CLI {
  name: string;
  kind: 'cli' | 'script';
  requires_caps: string[];
  install_hint?: string;
}

export interface AppMapData {
  config: AppMapConfig;
  flows: Map<string, Flow>;
  decisions: Map<string, Decision>;
  regions: Map<string, Region>;
  ownership: Ownership[];
  criticality: Criticality[];
  caps: CapabilityConfig;
  clis: CLI[];
}
