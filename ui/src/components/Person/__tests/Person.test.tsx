import { render, screen } from '@testing-library/react';
import { AvatarStack, nameInitials, OwnerList, Person } from '../Person.js';

describe('Person', () => {
  it('derives initials from names', () => {
    expect(nameInitials('Antonio Tralice')).toBe('AT');
    expect(nameInitials('Ana María de la Cruz')).toBe('AC');
    expect(nameInitials('Claude')).toBe('CL');
    expect(nameInitials('maria-rossi')).toBe('MR');
    expect(nameInitials('  ')).toBe('?');
    expect(nameInitials('𝔄nna Smith')).toBe('𝔄S');
    expect(nameInitials('😀')).toBe('😀');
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

describe('OwnerList', () => {
  it('lists people keyed by id, so equal names both render', () => {
    // React reports duplicate keys through console.error and still renders both.
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<OwnerList people={[{ id: 'ana-p', name: 'Ana', role: 'Design' }, { id: 'ana-g', name: 'Ana' }]} />);
    expect(screen.getAllByText('Ana')).toHaveLength(2);
    expect(screen.queryByText('Design')).toBeNull();
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
  it('shows roles when asked', () => {
    render(<OwnerList people={[{ id: 'a', name: 'Ana', role: 'Design' }]} showRoles />);
    expect(screen.getByText('Design')).toBeInTheDocument();
  });
  it('shows "no owner yet" for an empty list', () => {
    render(<OwnerList people={[]} />);
    expect(screen.getByText('no owner yet').closest('[data-missing]')).toHaveAttribute('data-missing', 'true');
  });
});
