import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BranchSwitcher } from '../BranchSwitcher.js';

const branches = [
  { name: 'main', hint: 'production' },
  { name: 'claude/map-any-branch', hint: '#50' },
  { name: 'feature/tickets', hint: '#48' },
  { name: 'alpha' },
];

describe('BranchSwitcher', () => {
  it('opens a search, filters the branches, and picks one with the keyboard', async () => {
    const onSelect = vi.fn();
    render(<BranchSwitcher current="main" branches={branches} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: 'Branch: main' }));
    expect(screen.getAllByRole('option')).toHaveLength(4);

    await userEvent.keyboard('tick');
    expect(screen.getAllByRole('option').map((o) => o.dataset.value)).toEqual(['feature/tickets']);
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith('feature/tickets');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says when nothing matches, and closes on Escape without picking', async () => {
    const onSelect = vi.fn();
    render(<BranchSwitcher current="main" branches={branches} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: 'Branch: main' }));
    await userEvent.keyboard('zzz');
    expect(screen.getByText('No branch matches')).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('picking the current branch does nothing, and a click outside closes', async () => {
    const onSelect = vi.fn();
    render(<BranchSwitcher current="main" branches={branches} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: 'Branch: main' }));
    await userEvent.click(screen.getByRole('option', { name: /main/ }));
    expect(onSelect).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Branch: main' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await userEvent.click(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
