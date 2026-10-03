import { render, screen } from '@testing-library/react';
import { Breadcrumb, PageHeader } from '../Page.js';
import { NavTabs } from '../../Tabs/Tabs.js';

describe('Breadcrumb', () => {
  it('links every crumb but the current page', () => {
    render(<Breadcrumb items={[{ label: 'Overview', href: '/' }, { label: 'CLI', href: '/s/cli' }, { label: 'Map pack' }]} />);
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Overview', 'CLI']);
    expect(screen.getByText('Map pack')).toHaveAttribute('aria-current', 'page');
  });
});

describe('PageHeader', () => {
  it('renders one h1', () => {
    render(<PageHeader title="Decisions" description="3 answered" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Decisions' })).toBeInTheDocument();
  });
});

describe('NavTabs', () => {
  it('marks the current page', () => {
    render(<NavTabs aria-label="Repo" current="map" items={[{ id: 'home', label: 'Overview', href: '/' }, { id: 'map', label: 'Map', href: '/map' }]} />);
    expect(screen.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
  });
});
