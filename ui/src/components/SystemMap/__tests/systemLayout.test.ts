import { layoutSystem, neighboursOf, reachOf, systemArcPoints, type SystemData } from '../systemLayout.js';

// An app on a page module, which uses a library, which uses the database client, which reads the database. A second
// app uses the client too, and a service hangs off the library.
const data: SystemData = {
  nodes: [
    { id: 'app:web', kind: 'app', title: 'Web' },
    { id: 'app:admin', kind: 'app', title: 'Admin' },
    { id: 'module:pages', kind: 'module', title: 'Pages' },
    { id: 'module:lib', kind: 'module', title: 'Library' },
    { id: 'module:client', kind: 'module', title: 'Client' },
    { id: 'source:db', kind: 'data', title: 'Database' },
    { id: 'source:mail', kind: 'service', title: 'Mail' },
  ],
  arcs: [
    { from: 'app:web', to: 'module:pages', kind: 'uses' },
    { from: 'module:pages', to: 'module:lib', kind: 'uses' },
    { from: 'module:lib', to: 'module:client', kind: 'uses' },
    { from: 'app:admin', to: 'module:client', kind: 'uses' },
    { from: 'module:client', to: 'source:db', kind: 'reads-writes' },
    { from: 'module:lib', to: 'source:mail', kind: 'calls' },
  ],
};

describe('the System page layout (D-68)', () => {
  it('puts the apps first, each module one column after the nearest box that uses it, and the sources last', () => {
    const { boxes } = layoutSystem(data);
    const col = (id: string) => boxes.get(id)!.col;
    // Admin uses the client itself, so the client is one column after the apps.
    expect([col('app:web'), col('module:pages'), col('module:lib'), col('module:client'), col('source:db')]).toEqual([0, 1, 2, 1, 3]);
    expect(col('source:mail')).toBe(3);
  });

  it('runs a line that skips columns through their gaps, never under a box', () => {
    const layout = layoutSystem(data);
    // From the client (column 1) to the database (column 3), past the library in column 2.
    const pts = systemArcPoints(layout, 'module:client', 'source:db');
    const under = (p: { x: number; y: number }) => [...layout.boxes.values()].some((b) => p.x >= b.x && p.x <= b.x + b.w && p.y > b.y && p.y < b.y + b.h);
    expect(pts.length).toBe(4);
    expect(pts.slice(1, -1).some(under)).toBe(false);
  });

  it('lights a box and its neighbours, and says what data and services it reaches', () => {
    expect([...neighboursOf(data, 'module:lib')].sort()).toEqual(['module:client', 'module:lib', 'module:pages', 'source:mail']);
    expect(reachOf(data, 'app:web').sort()).toEqual(['source:db', 'source:mail']);
    expect(reachOf(data, 'app:admin')).toEqual(['source:db']);
  });

  it('puts a module in the column after the nearest box that uses it, so a loop in the code makes no new column', () => {
    const loop: SystemData = { ...data, arcs: [...data.arcs, { from: 'module:client', to: 'module:lib', kind: 'uses' }] };
    const { boxes } = layoutSystem(loop);
    expect(boxes.get('module:lib')!.col).toBe(2);
    expect(Math.max(...[...boxes.values()].map((b) => b.col))).toBe(3);
  });
});
