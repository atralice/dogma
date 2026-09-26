import { render, screen } from '@testing-library/react';
import { edgePath, MapNode } from '../Map.js';

describe('edgePath', () => {
  it('draws a horizontal cubic between points', () => {
    expect(edgePath({ x: 0, y: 10 }, { x: 100, y: 50 })).toBe('M0 10 C50 10 50 50 100 50');
  });
});

describe('MapNode', () => {
  it('is a plain node without onSelect', () => {
    render(<MapNode kind="zone" title="map-files" meta="package" x={0} y={0} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('map-files').closest('[data-kind]')).toHaveAttribute('data-kind', 'zone');
  });

  it('is a toggle button with onSelect and reports selection', async () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <MapNode kind="feature" title="Map Pack" subject="feature:map-pack" status="building" criticality="critical" x={0} y={0} onSelect={onSelect} />,
    );
    const node = screen.getByRole('button', { name: /Map Pack/ });
    expect(node).toHaveAttribute('aria-pressed', 'false');
    expect(node).toHaveTextContent('critical');
    expect(node).toHaveTextContent('building');
    node.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    rerender(<MapNode kind="feature" title="Map Pack" x={0} y={0} onSelect={onSelect} selected />);
    expect(screen.getByRole('button', { name: /Map Pack/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
