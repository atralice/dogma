import { render } from '@testing-library/react';
import { AppMap } from '../AppMap.js';
import { layoutAppMap } from '../layout.js';
import { CARD_W, PAD, type AppMapGraphArc, type AppMapGraphNode } from '../model.js';

const node = (id: string, extra: Partial<AppMapGraphNode> = {}): AppMapGraphNode => ({
  id, kind: 'screen', title: id, states: [], roles: [], error: false, main: false, entry: [], modules: [], surface: 'web', ...extra,
});
const arc = (from: string, to: string): AppMapGraphArc => ({ id: `${from}>0`, from, to, name: 'Go', control: 'cta', weight: 10, kind: 'move', error: false, lock: [], inputs: [], menu: false });

describe('AppMap in a flow', () => {
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('draws a state that is a step at its own place on the line, not in the stack of its screen', () => {
    const view = layoutAppMap({
      nodes: [node('home', { main: true }), node('signup', { states: ['signup.sent'] }), node('signup.sent', { kind: 'state', screen: 'signup' })],
      arcs: [arc('home', 'signup.sent')],
      mainDoors: ['home'],
      surfaceDoors: { web: 'home' },
      start: 'home',
      surfaces: [{ id: 'web', title: 'Web' }],
      zones: [],
      flows: [{ id: 'f', title: 'F', steps: ['home', 'signup.sent'], segments: [{ from: 'home', to: 'signup.sent', arcs: ['home>0'] }] }],
      roles: [],
      modules: [],
      sources: [],
      details: {},
      tech: {},
    });
    const { container } = render(<AppMap view={view} initialView="flow:f" height={400} />);
    const d = container.querySelector('[data-arc="home>0"] path')!.getAttribute('d')!;
    // The second step starts one card and one gap to the right of the first.
    expect(d.split(' ').slice(-2)[0]).toBe(String(PAD + CARD_W + 180));
  });
});
