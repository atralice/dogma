import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { layoutAppMap } from '../layout.js';
import type { AppMapGraphArc, AppMapGraphNode } from '../model.js';
import { MapTry } from '../MapTry.js';

const node = (id: string, extra: Partial<AppMapGraphNode> = {}): AppMapGraphNode => ({ id, kind: 'screen', title: id, states: [], roles: [], error: false, main: false, surface: 'web', ...extra });
let n = 0;
const arc = (from: string, to: string, extra: Partial<AppMapGraphArc> = {}): AppMapGraphArc => ({ id: `${from}>${n++}`, from, to, name: 'Go', control: 'button', weight: 2, kind: 'move', error: false, lock: [], inputs: [], menu: false, ...extra });
const arcs = [arc('Hoy', 'save', { name: 'Entrenar' }), arc('save', 'Día', { name: undefined }), arc('save', 'Error', { error: true, name: undefined }), arc('Hoy', 'Error', { name: 'Ayuda' })];
const view = layoutAppMap({
  nodes: [node('Hoy'), node('save', { kind: 'action', title: 'Save the day' }), node('Día'), node('Error', { error: true })],
  arcs,
  mainDoors: ['Hoy'], surfaceDoors: { web: 'Hoy' }, start: 'Hoy', surfaces: [{ id: 'web', title: 'Web' }], zones: [],
  flows: [{ id: 'train', title: 'Train a day', steps: ['Hoy', 'Día'], segments: [{ from: 'Hoy', to: 'Día', arcs: [arcs[0].id, arcs[1].id] }] }],
  roles: [], details: {},
});

describe('MapTry', () => {
  it('shows what a person can do on a screen, and a click goes where it leads, with a way back', async () => {
    const onShow = vi.fn();
    render(<MapTry view={view} start="Hoy" role="" onRole={() => {}} onClose={() => {}} onShow={onShow} />);
    expect(screen.getByText('Entrenar')).toBeInTheDocument();
    expect(screen.getByText(/Runs “Save the day”/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /When it fails: Error/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /✓ Día/ }));
    expect(screen.getByRole('heading', { name: 'Día' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '← Back' }));
    expect(screen.getByRole('heading', { name: 'Hoy' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show on the map' }));
    expect(onShow).toHaveBeenCalledWith('Hoy');
  });

  it('follows a flow: it marks the way to the next step, and says which step it is', async () => {
    render(<MapTry view={view} start="Error" flow="train" role="" onRole={() => {}} onClose={() => {}} onShow={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Train a day · step 1 of 2. Next: Día.');
    const next = document.querySelector('[data-next]')!;
    expect(next).toHaveTextContent('Entrenar');
    expect(next).toHaveTextContent('Next step of the flow');
    await userEvent.click(screen.getByRole('button', { name: /✓ Día/ }));
    expect(screen.getByRole('status')).toHaveTextContent('step 2 of 2. This is the last step.');
  });
});
