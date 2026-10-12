import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  CommandCliItem,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPalette,
  matches,
} from '../CommandPalette.js';

const subjects = [
  { value: 'feature:map-pack', label: 'Map Pack' },
  { value: 'feature:map-validate', label: 'Map Validate' },
  { value: 'module:docs', label: 'docs' },
];
const commands = [{ value: 'cmd:pack', label: 'map pack feature:map-pack' }];

function Harness({ onSelect, onClose }: { onSelect: (value: string) => void; onClose?: () => void }) {
  const [query, setQuery] = useState('');
  const shown = <T extends { value: string; label: string }>(items: T[]) => items.filter((it) => matches(`${it.label} ${it.value}`, query));
  return (
    <CommandPalette query={query} onQueryChange={setQuery} onSelect={onSelect} onClose={onClose}>
      <CommandInput />
      <CommandList>
        <CommandEmpty />
        <CommandGroup label="Subjects">
          {shown(subjects).map((it) => (
            <CommandItem key={it.value} value={it.value}>{it.label}</CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup label="Commands">
          {shown(commands).map((it) => (
            <CommandCliItem key={it.value} value={it.value}>{it.label}</CommandCliItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandPalette>
  );
}

describe('CommandPalette', () => {
  it('shows what the caller renders and highlights query terms', async () => {
    render(<Harness onSelect={() => {}} />);
    await userEvent.type(screen.getByRole('combobox'), 'map pack');
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.dataset.value)).toEqual(['feature:map-pack', 'cmd:pack']);
    expect(options[0].querySelectorAll('mark')).toHaveLength(2);
    expect(screen.queryByRole('group', { name: 'Subjects' })).toBeInTheDocument();
  });

  it('moves with arrow keys in rendered order, wraps, and selects with Enter', async () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    const input = screen.getByRole('combobox');
    await userEvent.click(input);
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Map Pack');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('docs');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { selected: true }).id);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Map Pack');
    await userEvent.keyboard('{ArrowUp}{Enter}');
    expect(onSelect).toHaveBeenCalledWith('cmd:pack');
  });

  it('selects on click', async () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    await userEvent.click(screen.getByText('docs'));
    expect(onSelect).toHaveBeenCalledWith('module:docs');
  });

  it('resets the active item when the query changes, and closes on Escape', async () => {
    const onClose = vi.fn();
    render(<Harness onSelect={() => {}} onClose={onClose} />);
    await userEvent.type(screen.getByRole('combobox'), '{ArrowDown}valid');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Map Validate');
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the empty state and hides empty groups', async () => {
    render(<Harness onSelect={() => {}} />);
    const input = screen.getByRole('combobox');
    await userEvent.type(input, 'nothing-here');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(screen.getByText('No matches')).toBeInTheDocument();
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('matches every term against the given text', () => {
    expect(matches('Map Pack feature:map-pack', 'map-pack')).toBe(true);
    expect(matches('Map Pack', 'pack map')).toBe(true);
    expect(matches('Map Pack', 'module')).toBe(false);
  });

  it('fails loudly when a part is used outside the palette', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<CommandInput />)).toThrow('<CommandInput> must be inside <CommandPalette>');
  });
});
