import { render, screen } from '@testing-library/react';
import { initials, Owner } from '../Owner.js';

describe('Owner', () => {
  it('derives initials from first and last name', () => {
    expect(initials('Antonio Tralice')).toBe('AT');
    expect(initials('María del Carmen Rossi')).toBe('MR');
    expect(initials('Antonio')).toBe('AN');
  });
  it('shows the name, its initials and the role', () => {
    render(<Owner name="Antonio Tralice" role="Developer" />);
    expect(screen.getByText('AT')).toBeInTheDocument();
    expect(screen.getByText('Antonio Tralice', { exact: false })).not.toHaveAttribute('data-missing');
    expect(screen.getByText('· Developer')).toBeInTheDocument();
  });
  it('shows "no owner yet" without a name', () => {
    render(<Owner name={null} />);
    expect(screen.getByText('no owner yet')).toHaveAttribute('data-missing', 'true');
  });
});
