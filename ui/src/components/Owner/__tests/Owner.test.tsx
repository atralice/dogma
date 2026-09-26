import { render, screen } from '@testing-library/react';
import { initials, Owner } from '../Owner.js';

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
