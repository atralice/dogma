import { fireEvent, render, screen, within } from '@testing-library/react';
import { ActivityCalendar, type ActivityDay } from '../ActivityCalendar.js';

/** `n` days ending on `last`, with counts from `count(i)`. */
function daysUntil(last: string, n: number, count: (i: number) => number): ActivityDay[] {
  const end = new Date(`${last}T00:00:00Z`).getTime();
  return Array.from({ length: n }, (_, i) => ({ date: new Date(end - (n - 1 - i) * 86400000).toISOString().slice(0, 10), count: count(i) }));
}

const cell = (container: HTMLElement, date: string) => container.querySelector<HTMLElement>(`[data-date="${date}"]`)!;

describe('ActivityCalendar', () => {
  // 2026-09-02 is a Wednesday: three lead days (Sun, Mon, Tue) before it.
  const days = daysUntil('2026-10-03', 32, (i) => (i === 30 ? 5 : i % 10 === 0 ? 1 : 0));

  it('renders one cell per day with its level and an accessible count', () => {
    const { container } = render(<ActivityCalendar days={days} />);
    expect(screen.getAllByRole('gridcell')).toHaveLength(32);
    expect(cell(container, '2026-10-02')).toHaveAttribute('data-level', '3');
    expect(cell(container, '2026-10-02')).toHaveAccessibleName('5 commits on Oct 2, 2026');
    expect(cell(container, '2026-09-03')).toHaveAccessibleName('0 commits on Sep 3, 2026');
  });

  it('puts every day in the row of its weekday', () => {
    render(<ActivityCalendar days={days} />);
    const rows = screen.getAllByRole('row');
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    // Oct 2, 2026 is a Friday; Sep 2 is a Wednesday.
    expect(within(rows[5]).getByRole('gridcell', { name: '5 commits on Oct 2, 2026' })).toBeInTheDocument();
    expect(within(rows[3]).getAllByRole('gridcell')[0]).toHaveAttribute('data-date', '2026-09-02');
    expect(rows.flatMap((r) => within(r).queryAllByRole('gridcell'))).toHaveLength(32);
  });

  it('shows the total, then the day under the pointer', () => {
    const { container } = render(<ActivityCalendar days={days} />);
    expect(screen.getByText('8 commits in the last 5 weeks')).toBeInTheDocument();
    fireEvent.pointerEnter(cell(container, '2026-10-02'));
    expect(screen.getByText('5 commits on Oct 2, 2026')).toBeInTheDocument();
  });

  it('arrow keys move focus by a week and by a day', () => {
    const { container } = render(<ActivityCalendar days={days} />);
    const today = cell(container, '2026-10-03');
    expect(today).toHaveAttribute('tabindex', '0');
    today.focus();
    fireEvent.keyDown(today, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(cell(container, '2026-09-26'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(cell(container, '2026-09-25'));
    expect(cell(container, '2026-09-25')).toHaveAttribute('tabindex', '0');
  });

  it('arrow keys move from the focused day, not the hovered one', () => {
    const { container } = render(<ActivityCalendar days={days} />);
    const today = cell(container, '2026-10-03');
    today.focus();
    fireEvent.pointerEnter(cell(container, '2026-09-05'));
    fireEvent.keyDown(today, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(cell(container, '2026-09-26'));
  });

  it('the readout shows the focused day when the pointer leaves', () => {
    const { container } = render(<ActivityCalendar days={days} />);
    cell(container, '2026-10-02').focus();
    fireEvent.pointerEnter(cell(container, '2026-09-05'));
    fireEvent.pointerLeave(cell(container, '2026-09-05'));
    expect(screen.getByText('5 commits on Oct 2, 2026')).toBeInTheDocument();
  });

  it('says one commit and one week in the singular', () => {
    render(<ActivityCalendar days={daysUntil('2026-10-03', 1, () => 1)} />);
    expect(screen.getByText('1 commit in the last 1 week')).toBeInTheDocument();
  });
});
