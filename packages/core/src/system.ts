import type { AppMap } from './types.js';
import { moduleHas, normalizePath } from './paths.js';

// The System page (D-68): what the apps of a repo run on. Its nodes are the apps (surfaces), the modules and the data
// sources and services (sources/); its arcs say who uses whom. Modules show by title only: no file paths go to the
// browser (D-69). It is pure and has no layout, like the app map's graph.

export type SystemNodeKind = 'app' | 'module' | 'data' | 'service';

export interface SystemNode {
  /** `app:<surface>`, `module:<id>` or `source:<id>`. */
  id: string;
  kind: SystemNodeKind;
  title: string;
  what?: string;
  /** A data source or service: ours, or a third party's. */
  owner?: 'ours' | 'third-party';
}

/** uses: an app or a module uses a module. reads, writes, reads-writes: a module and a data source. calls: a module and a service. */
export type SystemArcKind = 'uses' | 'reads' | 'writes' | 'reads-writes' | 'calls';

export interface SystemArc {
  from: string;
  to: string;
  kind: SystemArcKind;
}

export interface SystemGraph {
  nodes: SystemNode[];
  arcs: SystemArc[];
}

/**
 * The system graph of a map. An app uses the modules of its features and the modules that hold its entry files. A module
 * uses its deps, reads and writes its data sources, and calls its services. An arc to an id the map does not have is
 * left out: `map validate` reports it.
 */
export function systemMap(map: AppMap): SystemGraph {
  const surfaces = map.surfaces.map(s => s.data).filter(s => !s.deprecated);
  const modules = map.modules.map(m => m.data);
  const sources = (map.sources ?? []).map(s => s.data);
  const features = map.features.map(f => f.data).filter(f => !f.deprecated);

  const nodes: SystemNode[] = [
    ...surfaces.map((s): SystemNode => ({ id: `app:${s.id}`, kind: 'app', title: s.title, what: s.what })),
    ...modules.map((m): SystemNode => ({ id: `module:${m.id}`, kind: 'module', title: m.title })),
    ...sources.map((s): SystemNode => ({
      id: `source:${s.id}`,
      kind: s.kind,
      title: s.title,
      ...(s.what ? { what: s.what } : {}),
      owner: s.owner ?? (s.kind === 'data' ? 'ours' : 'third-party'),
    })),
  ];
  const has = new Set(nodes.map(n => n.id));
  const arcs: SystemArc[] = [];
  const seen = new Set<string>();
  const add = (from: string, to: string, kind: SystemArcKind) => {
    const key = `${from}>${to}`;
    if (from === to || seen.has(key) || !has.has(from) || !has.has(to)) return;
    seen.add(key);
    arcs.push({ from, to, kind });
  };

  for (const s of surfaces) {
    const used = new Set(features.filter(f => f.surface === s.id).flatMap(f => f.modules ?? []));
    // An entry is a file or a directory: a directory is in a module when a file in it would be.
    for (const e of s.entry ?? []) {
      const p = normalizePath(e);
      for (const m of modules) if (moduleHas(m, p) || moduleHas(m, `${p}/index.ts`)) used.add(m.id);
    }
    for (const id of used) add(`app:${s.id}`, `module:${id}`, 'uses');
  }
  for (const m of modules) {
    for (const d of m.deps ?? []) add(`module:${m.id}`, `module:${d}`, 'uses');
    const reads = new Set(m.reads ?? []);
    const writes = new Set(m.writes ?? []);
    for (const id of new Set([...reads, ...writes])) add(`module:${m.id}`, `source:${id}`, reads.has(id) && writes.has(id) ? 'reads-writes' : reads.has(id) ? 'reads' : 'writes');
    for (const id of m.calls ?? []) add(`module:${m.id}`, `source:${id}`, 'calls');
  }
  return { nodes, arcs };
}
