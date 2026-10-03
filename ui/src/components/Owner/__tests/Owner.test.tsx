import { render, screen } from '@testing-library/react';
import { initials, Owner, OwnerList } from '../Owner.js';

describe('Owner', () => {
  it('derives initials from first and last name', () => {
    expect(initials('Antonio Tralice')).toBe('AT');
    expect(initials('María del Carmen Rossi')).toBe('MR');
    expect(initials('Antonio')).toBe('AN');
    expect(initials('𝔄nna Smith')).toBe('𝔄S');
    expect(initials('😀')).toBe('😀');
  });
  it('shows the name, its initials and the role', () => {
    render(<Owner name="Antonio Tralice" role="Developer" />);
    expect(screen.getByText('AT')).toBeInTheDocument();
    expect(screen.getByText('Antonio Tralice', { exact: false })).not.toHaveAttribute('data-missing');
    expect(screen.getByText('· Developer')).toBeInTheDocument();
  });
  it('shows "no owner yet" without a name', () => {
    render(<Owner name={null} />);
    expect(screen.getByText('no owner yet').closest('[data-missing]')).toHaveAttribute('data-missing', 'true');
  });
});

describe('OwnerList', () => {
  it('lists people with roles, keyed by id so equal names both render', () => {
    render(<OwnerList people={[{ id: 'ana-p', name: 'Ana', role: 'Design' }, { id: 'ana-g', name: 'Ana' }]} />);
    expect(screen.getAllByText('Ana')).toHaveLength(2);
    expect(screen.getByText('· Design')).toBeInTheDocument();
  });
  it('hides roles on request', () => {
    render(<OwnerList people={[{ id: 'a', name: 'Ana', role: 'Design' }]} roles={false} />);
    expect(screen.queryByText('· Design')).toBeNull();
  });
  it('shows "no owner yet" for an empty list', () => {
    render(<OwnerList people={[]} />);
    expect(screen.getByText('no owner yet').closest('[data-missing]')).toHaveAttribute('data-missing', 'true');
  });
});
