import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { CommandPalette, matches, type CommandGroup, type CommandItem } from '../CommandPalette.js';

const groups: CommandGroup[] = [
  {
    label: 'Subjects',
    items: [
      { id: 'feature:map-pack', label: 'Map Pack', keywords: 'map-pack' },
      { id: 'feature:map-validate', label: 'Map Validate' },
      { id: 'zone:docs', label: 'docs' },
    ],
  },
  { label: 'Commands', items: [{ id: 'cmd:pack', label: 'map pack feature:map-pack', mono: true }] },
];

function Harness({ onSelect, onClose }: { onSelect: (i: CommandItem) => void; onClose?: () => void }) {
  const [query, setQuery] = useState('');
  return <CommandPalette groups={groups} query={query} onQueryChange={setQuery} onSelect={onSelect} onClose={onClose} />;
}

describe('CommandPalette', () => {
  it('filters by every query term and highlights matches', async () => {
    render(<Harness onSelect={() => {}} />);
    await userEvent.type(screen.getByRole('combobox'), 'map pack');
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.id.split('-opt-')[1])).toEqual(['feature:map-pack', 'cmd:pack']);
    expect(options[0].querySelectorAll('mark')).toHaveLength(2);
  });

  it('moves with arrow keys, wraps, and selects with Enter', async () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    const input = screen.getByRole('combobox');
    await userEvent.click(input);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('docs');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { selected: true }).id);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Map Pack');
    await userEvent.keyboard('{ArrowUp}{Enter}');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'cmd:pack' }));
  });

  it('resets the active item when the query changes, and closes on Escape', async () => {
    const onClose = vi.fn();
    render(<Harness onSelect={() => {}} onClose={onClose} />);
    await userEvent.type(screen.getByRole('combobox'), '{ArrowDown}valid');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Map Validate');
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the empty state', async () => {
    render(<Harness onSelect={() => {}} />);
    await userEvent.type(screen.getByRole('combobox'), 'nothing-here');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });

  it('matches hidden keywords', () => {
    expect(matches({ id: 'x', label: 'Map Pack', keywords: 'map-pack' }, 'map-pack')).toBe(true);
    expect(matches({ id: 'x', label: 'Map Pack' }, 'zone')).toBe(false);
  });
});
