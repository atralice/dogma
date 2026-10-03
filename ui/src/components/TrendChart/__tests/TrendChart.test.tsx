import { fireEvent, render, screen } from '@testing-library/react';
import { TrendChart } from '../TrendChart.js';

const points = [
  { at: '2026-09-18T10:00:00Z', value: 2 },
  { at: '2026-09-25T10:00:00Z', value: 5 },
  { at: '2026-10-02T10:00:00Z', value: 9 },
];

describe('TrendChart', () => {
  it('names the series, its values and its range', () => {
    render(<TrendChart points={points} label="Features" />);
    expect(screen.getByRole('img', { name: 'Features: 2, 5, 9, from Sep 18 to Oct 2' })).toBeInTheDocument();
    expect(screen.getByText('since Sep 18')).toBeInTheDocument();
  });

  it('marks the current point until a point is picked', () => {
    const { container } = render(<TrendChart points={points} label="Features" />);
    expect(container.querySelector('[data-dot]')?.getAttribute('data-dot')).toBe('2');
    expect(container.querySelector('[data-crosshair]')).toBeNull();
  });

  it('arrow keys move the crosshair and the readout', () => {
    const { container } = render(<TrendChart points={points} label="Features" />);
    const chart = screen.getByRole('img');
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(container.querySelector('[data-dot]')?.getAttribute('data-dot')).toBe('1');
    expect(container.querySelector('[data-crosshair]')).not.toBeNull();
    expect(screen.getByText('Sep 25')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    fireEvent.keyDown(chart, { key: 'Home' });
    expect(screen.getByText('Sep 18')).toBeInTheDocument();
  });

  it('renders nothing with no points', () => {
    const { container } = render(<TrendChart points={[]} label="Features" />);
    expect(container).toBeEmptyDOMElement();
  });
});
