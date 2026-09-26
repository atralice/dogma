import { act, fireEvent, render, screen } from '@testing-library/react';
import { placeTooltip, Tooltip } from '../Tooltip.js';

const trigger = () => screen.getByRole('button', { name: 'Copy pack' });

describe('Tooltip', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows after the hover delay and describes the trigger', () => {
    render(
      <Tooltip content="Copies the map pack command" shortcut="P" delay={400}>
        <button>Copy pack</button>
      </Tooltip>,
    );
    fireEvent.mouseEnter(trigger().parentElement!);
    act(() => vi.advanceTimersByTime(399));
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('Copies the map pack command');
    expect(trigger()).toHaveAttribute('aria-describedby', tip.id);
    expect(trigger()).toHaveAccessibleDescription('Copies the map pack command');

    fireEvent.mouseLeave(trigger().parentElement!);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(trigger()).not.toHaveAttribute('aria-describedby');
  });

  it('shows immediately on keyboard focus and hides on Escape and blur', () => {
    render(
      <Tooltip content="Bus factor: people able to own this">
        <button>Copy pack</button>
      </Tooltip>,
    );
    act(() => trigger().focus());
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => trigger().blur());
    act(() => trigger().focus());
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    act(() => trigger().blur());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('cancels a pending hover when the pointer leaves early', () => {
    render(
      <Tooltip content="x">
        <button>Copy pack</button>
      </Tooltip>,
    );
    fireEvent.mouseEnter(trigger().parentElement!);
    act(() => vi.advanceTimersByTime(200));
    fireEvent.mouseLeave(trigger().parentElement!);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('keeps an existing aria-describedby', () => {
    render(
      <Tooltip content="x">
        <button aria-describedby="hint">Copy pack</button>
      </Tooltip>,
    );
    act(() => trigger().focus());
    expect(trigger().getAttribute('aria-describedby')).toBe(`hint ${screen.getByRole('tooltip').id}`);
  });
});

describe('placeTooltip', () => {
  const viewport = { width: 1000, height: 800 };
  const tip = { width: 100, height: 30 };
  const rect = (left: number, top: number, width = 40, height = 20) =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

  it('centres on the preferred side', () => {
    expect(placeTooltip(rect(400, 300), tip, 'top', viewport)).toEqual({ top: 264, left: 370, side: 'top' });
  });
  it('flips when the preferred side does not fit', () => {
    expect(placeTooltip(rect(400, 10), tip, 'top', viewport).side).toBe('bottom');
    expect(placeTooltip(rect(960, 300), tip, 'right', viewport).side).toBe('left');
  });
  it('clamps to the viewport edge', () => {
    expect(placeTooltip(rect(0, 300), tip, 'top', viewport).left).toBe(8);
  });
});
