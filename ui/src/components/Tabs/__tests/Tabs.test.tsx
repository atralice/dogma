import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { NavTabs, Tabs } from '../Tabs.js';

const items = [
  { id: 'surface', label: 'by surface' },
  { id: 'module', label: 'by module' },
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
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('by module');
  });
});

describe('NavTabs', () => {
  // The row scrolls sideways on narrow screens (jsdom has no layout; Playwright checks the width).
  // Every tab must stay a link in the Tab order, so the hidden ones are still reachable.
  it('keeps every tab reachable with the Tab key, in order, and scrolls each into view', async () => {
    // jsdom has no scrollIntoView: record the calls instead.
    const scrolled: (string | null)[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.textContent);
    };
    try {
      const labels = ['Product', 'Map', 'Implementation', 'Decisions', 'Tickets', 'Control'];
      render(<NavTabs aria-label="Repo" current="control" items={labels.map((l) => ({ id: l.toLowerCase(), label: l, href: `/${l}` }))} />);
      for (const _ of labels) await userEvent.tab();
      expect(scrolled).toEqual(labels);
      expect(document.activeElement).toHaveAttribute('aria-current', 'page');
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });
});
