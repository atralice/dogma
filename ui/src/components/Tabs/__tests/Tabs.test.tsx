import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Tabs } from '../Tabs.js';

const items = [
  { id: 'surface', label: 'by surface' },
  { id: 'zone', label: 'by zone' },
  { id: 'owner', label: 'by owner', count: 3 },
];

function TabsHarness() {
  const [value, setValue] = useState('surface');
  return <Tabs items={items} value={value} onChange={setValue} aria-label="Group by" />;
}

describe('Tabs', () => {
  it('uses a roving tabindex and arrow keys, wrapping at the ends', async () => {
    render(<TabsHarness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    await userEvent.click(tabs[0]);
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('by owner3');
    expect(document.activeElement).toBe(tabs[2]);
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('by surface');
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('by zone');
  });
});
