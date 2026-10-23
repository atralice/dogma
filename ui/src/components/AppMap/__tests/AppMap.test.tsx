import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppMapNode, cardHeight } from '../AppMapNode.js';
import { DoorIcon, doorLabel } from '../DoorIcon.js';
import { ArcLabel, arcPath, arcWidth, MapArcs, pointAlong } from '../MapArcs.js';
import { LayersControl, ViewSelector, ZoomSteps } from '../MapControls.js';
import { ActionDot, MapFrame } from '../MapPieces.js';

describe('DoorIcon', () => {
  it('says the state of the door in words and in data attributes', () => {
    render(<DoorIcon main locked singleUse />);
    const icon = screen.getByRole('img', { name: 'main door, locked, single use' });
    expect(icon).toHaveAttribute('data-door', 'locked');
    expect(icon).toHaveAttribute('data-main', 'true');
    expect(icon).toHaveAttribute('data-single-use', 'true');
    expect(doorLabel({ clock: true })).toBe('clock door');
    expect(doorLabel({})).toBe('door, open');
  });
});

describe('AppMapNode', () => {
  it('selects on click, opens on double-click, and shows details only when selected', async () => {
    const onSelect = vi.fn();
    const onOpen = vi.fn();
    const onDetails = vi.fn();
    const { rerender } = render(<AppMapNode kind="screen" title="Billing" meta="/billing" x={0} y={0} label="Screen Billing" stack={3} onSelect={onSelect} onOpen={onOpen} onDetails={onDetails} />);
    const card = screen.getByRole('button', { name: 'Screen Billing' });
    await userEvent.click(card);
    expect(onSelect).toHaveBeenCalledTimes(1);
    fireEvent.doubleClick(card);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('3 states')).toHaveTextContent('3');
    expect(screen.queryByRole('button', { name: 'Details' })).toBeNull();
    rerender(<AppMapNode kind="screen" title="Billing" x={0} y={0} label="Screen Billing" stack={3} selected onSelect={onSelect} onDetails={onDetails} />);
    // The details icon does not hide the count of states.
    expect(screen.getByLabelText('3 states')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(onDetails).toHaveBeenCalled();
    expect(card).toHaveAttribute('aria-pressed', 'true');
  });

  it('exposes lit or dark and error as data, and says error with no address', () => {
    render(<AppMapNode kind="state" error title="Card declined" x={0} y={0} label="State Card declined" lit={false} />);
    const root = screen.getByText('Card declined').closest('[data-kind]')!;
    expect(root).toHaveAttribute('data-kind', 'state');
    expect(root).toHaveAttribute('data-lit', 'false');
    expect(root).toHaveAttribute('data-error', 'true');
    expect(screen.getByText('error')).toBeInTheDocument();
    expect(cardHeight(100)).toBe(62);
  });

  it('shows its screenshot, and its wireframe again when the screenshot does not load', () => {
    const { container } = render(<AppMapNode kind="screen" title="Login" picture="/shots/login.png" x={0} y={0} label="Screen Login" />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('src', '/shots/login.png');
    expect(container.querySelector('button svg')).toBeNull();
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('button svg')).not.toBeNull();
  });
});

describe('arcs', () => {
  it('gets wider with the weight of the control', () => {
    expect(arcWidth(10)).toBeGreaterThan(arcWidth(6));
    expect(arcWidth(6)).toBeGreaterThan(arcWidth(1.5));
    expect(arcWidth(null)).toBe(2);
  });

  it('draws two points as a cubic and more as a spline that ends in their direction', () => {
    expect(arcPath([{ x: 0, y: 0 }, { x: 100, y: 20 }])).toMatchObject({ d: 'M0 0 C50 0 50 20 100 20', angle: 0 });
    const down = arcPath([{ x: 0, y: 0 }, { x: 10, y: 100 }]);
    expect(down.angle).toBeCloseTo(Math.PI / 2);
    const spline = arcPath([{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 50 }]);
    expect(spline.d.match(/C/g)).toHaveLength(2);
    expect(spline.angle).toBeCloseTo(0);
    expect(pointAlong([{ x: 0, y: 0 }, { x: 100, y: 0 }], 0.25)).toEqual({ x: 25, y: 0 });
  });

  it('selects an arc on its line, and draws its tone and dash as data', async () => {
    const onSelect = vi.fn();
    const { container } = render(<MapArcs width={200} height={100} onSelect={onSelect} arcs={[{ id: 'a', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], width: 3, tone: 'crit', dash: 'dashed' }]} />);
    const g = container.querySelector('[data-arc="a"]')!;
    expect(g).toHaveAttribute('data-tone', 'crit');
    expect(g).toHaveAttribute('data-dash', 'dashed');
    fireEvent.click(g.querySelectorAll('path')[2]);
    expect(onSelect).toHaveBeenCalledWith('a');
  });

  it('labels an arc in the look of its control; a second click on a selected label opens the details', async () => {
    const onSelect = vi.fn();
    const onDetails = vi.fn();
    const { rerender } = render(<ArcLabel name="Create account" control="cta" inputs={['name', 'email', 'password']} x={0} y={0} label="Create account" onSelect={onSelect} onDetails={onDetails} />);
    const label = screen.getByRole('button', { name: 'Create account' });
    expect(label).toHaveAttribute('data-control', 'cta');
    await userEvent.click(label);
    expect(onSelect).toHaveBeenCalled();
    rerender(<ArcLabel name="Create account" control="cta" x={0} y={0} label="Create account" selected locked onSelect={onSelect} onDetails={onDetails} />);
    expect(label).toHaveAttribute('data-locked', 'true');
    await userEvent.click(label);
    expect(onDetails).toHaveBeenCalled();
  });

  it('shows the screenshot of its control, and its name again when the screenshot does not load', () => {
    render(<ArcLabel name="Entrenar" control="button" picture="/shots/entrenar.png" x={0} y={0} label="Entrenar" />);
    const label = screen.getByRole('button', { name: 'Entrenar' });
    fireEvent.error(label.querySelector('img')!);
    expect(label.querySelector('img')).toBeNull();
    expect(label).toHaveTextContent('Entrenar');
  });
});

describe('pieces', () => {
  it('opens an action dot on double-click, and on Shift+Enter', async () => {
    const onOpen = vi.fn();
    render(<ActionDot x={0} y={0} label="Action Log in" onOpen={onOpen} />);
    const dot = screen.getByRole('button', { name: 'Action Log in' });
    fireEvent.doubleClick(dot);
    fireEvent.keyDown(dot, { key: 'Enter', shiftKey: true });
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('tags a frame', () => {
    render(<MapFrame variant="zone" label="Tickets" x={0} y={0} width={10} height={10} />);
    expect(screen.getByText('Tickets').closest('[data-frame]')).toHaveAttribute('data-frame', 'zone');
  });
});

describe('controls', () => {
  it('lists the lantern, the whole map and every flow', async () => {
    const onChange = vi.fn();
    render(<ViewSelector value="lantern" flows={[{ id: 'join', title: 'Join' }]} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(screen.getAllByRole('menuitemradio').map(i => i.textContent)).toEqual(['✓Lantern', 'Whole map', 'Join']);
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Join' }));
    expect(onChange).toHaveBeenCalledWith('flow:join');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('counts the layers that are on, switches one, and picks one role at a time', async () => {
    const onToggle = vi.fn();
    const onRole = vi.fn();
    render(
      <LayersControl
        layers={[{ id: 'errors', label: 'Errors', on: true }, { id: 'menu', label: 'Menu arcs', on: false }]}
        onToggle={onToggle}
        roles={[{ id: 'member', title: 'Member' }, { id: 'owner', title: 'Owner' }]}
        role="member"
        onRole={onRole}
      />
    );
    expect(screen.getByLabelText('1 on')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Layers/ }));
    expect(screen.getByRole('switch', { name: 'Errors' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('switch', { name: 'Menu arcs' }));
    expect(onToggle).toHaveBeenCalledWith('menu');
    await userEvent.click(screen.getByRole('radio', { name: 'Owner' }));
    expect(onRole).toHaveBeenCalledWith('owner');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Layers' })).toBeNull();
  });

  it('zooms in steps and stops at both ends', async () => {
    const onChange = vi.fn();
    render(<ZoomSteps step={0} steps={['Surfaces', 'Zones']} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(onChange).toHaveBeenCalledWith(1);
  });
});

describe('geometry', () => {
  it('joins two cards side to side, bows out in one column, and spreads labels apart', async () => {
    const { arcPoints, spreadLabels } = await import('../geometry.js');
    const a = { x: 0, y: 0, w: 100, h: 60, shape: 'card' as const };
    expect(arcPoints(a, { ...a, x: 300 })).toEqual([{ x: 100, y: 30 }, { x: 300, y: 30 }]);
    const down = arcPoints(a, { ...a, y: 400 });
    expect(down).toHaveLength(3);
    expect(down[1].x).toBeGreaterThan(100);
    // Back bows over both cards: under a card are its name, its address and the pointer.
    const back = arcPoints({ ...a, x: 300 }, a);
    expect(back[0]).toEqual({ x: 350, y: 0 });
    expect(back[2]).toEqual({ x: 50, y: 0 });
    expect(back[1].y).toBeLessThan(0);
    // From a dot back to the card just before it: into its lower right side, so the line forks at the dot.
    const fork = arcPoints({ x: 230, y: 30, w: 0, h: 0, shape: 'dot' }, a);
    expect(fork).toHaveLength(2);
    expect(fork[1].x).toBe(100);
    expect(fork[1].y).toBeGreaterThan(30);
    // One under the other: from the bottom of the upper card into the top of the lower one.
    const { isVertical } = await import('../geometry.js');
    const under = arcPoints(a, { ...a, x: 60, y: 300 });
    expect(under[0].y).toBe(60);
    expect(under[1].y).toBe(300);
    expect(isVertical(under)).toBe(true);
    const spread = spreadLabels([{ at: { x: 50, y: 50 }, text: 'Start free' }, { at: { x: 50, y: 50 }, text: 'See pricing' }]);
    expect(spread[1].at.y).toBeGreaterThan(spread[0].at.y);
  });
});
