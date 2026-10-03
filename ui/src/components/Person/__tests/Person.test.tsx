import { render, screen } from '@testing-library/react';
import { AvatarStack, nameInitials, Person } from '../Person.js';

describe('Person', () => {
  it('derives initials from names', () => {
    expect(nameInitials('Antonio Tralice')).toBe('AT');
    expect(nameInitials('Ana María de la Cruz')).toBe('AC');
    expect(nameInitials('Claude')).toBe('CL');
    expect(nameInitials('maria-rossi')).toBe('MR');
    expect(nameInitials('  ')).toBe('?');
  });
  it('marks agents', () => {
    const { container } = render(<Person person={{ name: 'Claude', agent: true }} />);
    expect(screen.getByText('agent')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-agent]')).toHaveLength(2);
  });
  it('shows the role only when asked', () => {
    const { rerender } = render(<Person person={{ name: 'Agos', role: 'Stakeholder' }} />);
    expect(screen.queryByText('Stakeholder')).toBeNull();
    rerender(<Person person={{ name: 'Agos', role: 'Stakeholder' }} showRole />);
    expect(screen.getByText('Stakeholder')).toBeInTheDocument();
  });
  it('collapses the rest of a stack into +N', () => {
    render(<AvatarStack max={2} people={[{ name: 'A B' }, { name: 'C D' }, { name: 'E F' }]} />);
    expect(screen.getByRole('img', { name: 'A B, C D, E F' })).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
  });
});
