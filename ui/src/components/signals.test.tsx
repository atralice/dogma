import { render, screen } from '@testing-library/react';
import { BusFactor } from './BusFactor/BusFactor.js';
import { pulseLevel, ChangePulse } from './ChangePulse/ChangePulse.js';
import { Coverage } from './Coverage/Coverage.js';
import { DecisionGate } from './DecisionGate/DecisionGate.js';
import { edgePath, MapNode } from './Map/Map.js';
import { initials, Owner } from './Owner/Owner.js';
import { PackBudget } from './PackBudget/PackBudget.js';
import { sparkHeight, Sparkline, SPARK_HEIGHT } from './Sparkline/Sparkline.js';
import { StatusGlyph } from './StatusGlyph/StatusGlyph.js';
import { SubjectId } from './SubjectId/SubjectId.js';

describe('pulseLevel', () => {
  it.each([
    [0, 0], [1, 1], [2, 2], [3, 2], [4, 3], [7, 3], [8, 4], [40, 4],
  ])('%i commits → level %i', (n, level) => expect(pulseLevel(n)).toBe(level));

  it('renders one cell per day with its level', () => {
    render(<ChangePulse rows={[{ label: 'cli', counts: [0, 1, 5] }]} />);
    const cells = screen.getAllByRole('cell');
    expect(cells.map((c) => c.getAttribute('data-level'))).toEqual(['0', '1', '3']);
    expect(screen.getByRole('rowheader')).toHaveTextContent('cli');
  });
});

describe('SubjectId', () => {
  it('splits kind and id, and handles bare subjects', () => {
    render(
      <>
        <SubjectId subject="feature:map-pack" />
        <SubjectId subject="workspace" href="/w" />
      </>,
    );
    expect(screen.getByText('feature:').parentElement).toHaveTextContent('feature:map-pack');
    expect(screen.getByRole('link')).toHaveTextContent(/^workspace$/);
  });
});

describe('Owner', () => {
  it('derives initials from logins', () => {
    expect(initials('atralice')).toBe('AT');
    expect(initials('maria-rossi')).toBe('MR');
  });
  it('shows the missing state without a login', () => {
    render(<Owner login={null} />);
    expect(screen.getByText('no backup')).toBeInTheDocument();
  });
});

describe('BusFactor', () => {
  it('fills one pip per person and caps the label', () => {
    const { container, rerender } = render(<BusFactor count={1} risk />);
    expect(container.querySelectorAll('[data-filled]')).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Bus factor 1' })).toHaveAttribute('data-risk', 'true');
    rerender(<BusFactor count={5} />);
    expect(screen.getByRole('img', { name: 'Bus factor 3+' })).toBeInTheDocument();
  });
});

describe('Coverage', () => {
  it('prints the fraction and clamps bar widths', () => {
    const { container } = render(<Coverage explained={2} touched={9} total={5} />);
    expect(screen.getByText('2/5')).toBeInTheDocument();
    // StyleX passes dynamic widths as an inline custom property.
    expect(container.querySelector('[data-part="touched"]')!.getAttribute('style')).toContain('100%');
    expect(container.querySelector('[data-part="explained"]')!.getAttribute('style')).toContain('40%');
  });
  it('shows a dash when not applicable', () => {
    render(<Coverage explained={0} touched={0} total={0} />);
    expect(screen.getByRole('img', { name: 'Not applicable' })).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

describe('StatusGlyph', () => {
  it('keeps the status readable when the label is hidden', () => {
    render(<StatusGlyph status="building" hideLabel />);
    const root = screen.getByTitle('building');
    expect(root).toHaveAttribute('data-status', 'building');
    expect(root).toHaveTextContent('building');
  });
});

describe('PackBudget', () => {
  const segments = [
    { label: 'feature+surface', tokens: 620 },
    { label: 'decisions', tokens: 1490 },
  ];
  it('totals segments against the budget', () => {
    render(<PackBudget budget={8000} segments={segments} command="map pack feature:map-pack" />);
    expect(screen.getByText('2,110 / 8,000 tok')).toBeInTheDocument();
    expect(screen.getByText('26% of budget')).toBeInTheDocument();
    expect(screen.getByText('map pack feature:map-pack')).toBeInTheDocument();
  });
  it('flags an over-budget pack', () => {
    const { container } = render(<PackBudget budget={2000} segments={segments} />);
    expect(screen.getByText('110 over budget')).toBeInTheDocument();
    expect(container.firstChild).toHaveAttribute('data-over', 'true');
  });
});

describe('DecisionGate', () => {
  it('maps schema status to the gate state', () => {
    const { rerender } = render(<DecisionGate title="Use tokens" status="inferred" />);
    expect(screen.getByText('awaiting owner')).toBeInTheDocument();
    rerender(<DecisionGate title="Use tokens" status="inferred" blocking />);
    expect(screen.getByText('blocking merge')).toBeInTheDocument();
    rerender(<DecisionGate title="Use tokens" status="confirmed" rejected="story points" />);
    expect(screen.getByText('confirmed')).toBeInTheDocument();
    expect(screen.getByText('story points').tagName).toBe('S');
  });
});

describe('edgePath', () => {
  it('draws a horizontal cubic between points', () => {
    expect(edgePath({ x: 0, y: 10 }, { x: 100, y: 50 })).toBe('M0 10 C50 10 50 50 100 50');
  });
});

describe('Sparkline', () => {
  it('scales bars to the busiest day, with a stub for zero', () => {
    expect(sparkHeight(0, 5)).toBe(2);
    expect(sparkHeight(5, 5)).toBe(SPARK_HEIGHT);
    expect(sparkHeight(1, 40)).toBe(4);
  });

  it('lights only non-zero bars among the most recent days', () => {
    const { container } = render(<Sparkline values={[3, 0, 0, 2, 0, 1]} recent={3} />);
    const bars = [...container.querySelectorAll('i')];
    expect(bars.map((b) => b.hasAttribute('data-hot'))).toEqual([false, false, false, true, false, true]);
    expect(screen.getByRole('img', { name: '6 commits in 6 days' })).toBeInTheDocument();
  });
});

describe('MapNode', () => {
  it('is a plain node without onSelect', () => {
    render(<MapNode kind="zone" title="map-files" meta="package" x={0} y={0} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('map-files').closest('[data-kind]')).toHaveAttribute('data-kind', 'zone');
  });

  it('is a toggle button with onSelect and reports selection', async () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <MapNode kind="feature" title="Map Pack" subject="feature:map-pack" status="building" criticality="critical" x={0} y={0} onSelect={onSelect} />,
    );
    const node = screen.getByRole('button', { name: /Map Pack/ });
    expect(node).toHaveAttribute('aria-pressed', 'false');
    expect(node).toHaveTextContent('critical');
    expect(node).toHaveTextContent('building');
    node.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    rerender(<MapNode kind="feature" title="Map Pack" x={0} y={0} onSelect={onSelect} selected />);
    expect(screen.getByRole('button', { name: /Map Pack/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
