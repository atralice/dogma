import { fireEvent, render, screen } from '@testing-library/react';
import { ActivityCalendar, type ActivityDay } from '../ActivityCalendar.js';

/** `n` days ending on `last`, with counts from `count(i)`. */
function daysUntil(last: string, n: number, count: (i: number) => number): ActivityDay[] {
  const end = new Date(`${last}T00:00:00Z`).getTime();
  return Array.from({ length: n }, (_, i) => ({ date: new Date(end - (n - 1 - i) * 86400000).toISOString().slice(0, 10), count: count(i) }));
}

describe('ActivityCalendar', () => {
  // 2026-09-02 is a Wednesday: three lead days (Sun, Mon, Tue) before it.
  const days = daysUntil('2026-10-03', 32, (i) => (i === 30 ? 5 : i % 10 === 0 ? 1 : 0));

  it('renders one cell per day with its level and an accessible count', () => {
    render(<ActivityCalendar days={days} />);
    const cells = screen.getAllByRole('gridcell');
    expect(cells).toHaveLength(32);
    expect(cells[30]).toHaveAttribute('data-level', '3');
    expect(cells[30]).toHaveAccessibleName('5 commits on Oct 2, 2026');
    expect(cells[1]).toHaveAccessibleName('0 commits on Sep 3, 2026');
  });

  it('shows the total, then the day under the pointer', () => {
    render(<ActivityCalendar days={days} />);
    expect(screen.getByText('8 commits in the last 5 weeks')).toBeInTheDocument();
    fireEvent.pointerEnter(screen.getAllByRole('gridcell')[30]);
    expect(screen.getByText('5 commits on Oct 2, 2026')).toBeInTheDocument();
  });

  it('arrow keys move focus by a week and by a day', () => {
    render(<ActivityCalendar days={days} />);
    const cells = screen.getAllByRole('gridcell');
    expect(cells[31]).toHaveAttribute('tabindex', '0');
    cells[31].focus();
    fireEvent.keyDown(cells[31], { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(cells[24]);
    fireEvent.keyDown(cells[24], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(cells[23]);
  });

  it('uses the given unit', () => {
    render(<ActivityCalendar days={daysUntil('2026-10-03', 1, () => 1)} unit="change" />);
    expect(screen.getByText('1 change in the last 1 week')).toBeInTheDocument();
  });
});
