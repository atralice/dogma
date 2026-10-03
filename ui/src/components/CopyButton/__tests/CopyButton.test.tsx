import { act, fireEvent, render, screen } from '@testing-library/react';
import { CopyButton } from '../CopyButton.js';

describe('CopyButton', () => {
  it('copies and flips its label back', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<CopyButton text="map pack" label="Copy prompt" />);
    await act(async () => fireEvent.click(screen.getByRole('button')));
    expect(writeText).toHaveBeenCalledWith('map pack');
    expect(screen.getByRole('button')).toHaveTextContent('Copied');
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole('button')).toHaveTextContent('Copy prompt');
    vi.useRealTimers();
  });
});
