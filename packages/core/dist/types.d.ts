export interface AppMapConfig {
    schema_version: number;
    name: string;
    github: string | null;
    modes: string[];
}
export interface Surface {
    id: string;
    title: string;
    what: string;
    owners: string[];
    status?: 'active' | 'planned' | 'deprecated';
}
export interface Feature {
    id: string;
    surface: string;
    title: string;
    what: string;
    why?: string;
    status: 'candidate' | 'building' | 'shipped' | 'deprecated';
    phases?: string[];
    depends_on?: string[];
    owners: string[];
    linear_links?: string[];
    journey?: {
        steps?: string[];
    };
    zones?: string[];
}
export interface Zone {
    id: string;
    kind: 'service' | 'package' | 'db' | '3p';
    title: string;
    paths?: string[];
    deps?: string[];
}
export interface Decision {
    id: string;
    subjects: string[];
    status: 'confirmed' | 'inferred' | 'superseded';
    chosen: string;
    rejected: string;
    why_chosen: string;
    why_rejected: string;
    assumption?: {
        text: string;
        status: string;
    };
    evidence?: Array<{
        type: string;
        ref: string;
    }>;
}
export interface OwnershipEntry {
    subject: string;
    owners: string[];
    backup?: string[];
}
export interface CriticalityEntry {
    subject: string;
    level: 'critical' | 'standard' | 'experimental';
}
export interface PackedFeature {
    feature: Feature;
    surface: Surface;
    zones: Zone[];
    decisions: Decision[];
    ownership: OwnershipEntry | undefined;
    criticality: CriticalityEntry | undefined;
}
export interface PackedSurface {
    surface: Surface;
    features: Feature[];
    zones: Zone[];
    decisions: Decision[];
    ownership: OwnershipEntry[];
    criticality: CriticalityEntry[];
}
export type PackResult = {
    schema_version: number;
    type: 'feature';
    data: PackedFeature;
} | {
    schema_version: number;
    type: 'surface';
    data: PackedSurface;
} | {
    schema_version: number;
    type: 'multi-feature';
    data: PackedFeature[];
};
export interface LoadedFile<T> {
    file: string;
    data: T;
}
export interface LoadError {
    file: string;
    error: string;
    fatal: boolean;
}
export interface AppMap {
    config: AppMapConfig;
    surfaces: LoadedFile<Surface>[];
    features: LoadedFile<Feature>[];
    zones: LoadedFile<Zone>[];
    decisions: LoadedFile<Decision>[];
    ownership: OwnershipEntry[];
    criticality: CriticalityEntry[];
    errors: LoadError[];
}
export interface WhoOwnsResult {
    subject: string;
    ownership?: {
        owners: string[];
        backup?: string[];
    };
    criticality: {
        level: 'critical' | 'standard' | 'experimental';
    } | null;
    metadata?: {
        title?: string;
        what?: string;
        status?: string;
    };
}
export interface VirtualFS {
    readFile(path: string): Promise<string | null>;
    exists(path: string): Promise<boolean>;
    readDir(path: string): Promise<string[]>;
}
