import { render, screen } from '@testing-library/react';
import { ChangePulse, pulseLevel } from '../ChangePulse.js';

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
