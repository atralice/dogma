import { render, screen } from '@testing-library/react';
import { sparkHeight, Sparkline, SPARK_HEIGHT } from '../Sparkline.js';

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
