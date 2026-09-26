import { render, screen } from '@testing-library/react';
import { Readout, ReadoutStrip } from '../Readout.js';

describe('ReadoutStrip', () => {
  it('divides every readout from the one before it, not the first', () => {
    const { container } = render(
      <ReadoutStrip>
        <Readout label="Features" value={7} />
        <Readout label="Owned" value={15} unit="/ 15" />
        <Readout label="Bus factor" value={1} tone="crit" />
      </ReadoutStrip>,
    );
    const readouts = [...container.querySelectorAll('section > div')];
    expect(readouts.map((r) => r.hasAttribute('data-divided'))).toEqual([false, true, true]);
  });
});

describe('Readout', () => {
  it('names its composition bar only when segments carry labels', () => {
    const { rerender } = render(
      <Readout label="Features" value={7} segments={[{ value: 1, tone: 'confirmed', label: '1 shipped' }, { value: 3, label: '3 building' }]} />,
    );
    expect(screen.getByRole('img', { name: '1 shipped, 3 building' })).toBeInTheDocument();
    rerender(<Readout label="Pack" value="2.1k" segments={[{ value: 21, tone: 'accent' }, { value: 79 }]} />);
    expect(screen.queryByRole('img')).toBeNull();
  });
});
