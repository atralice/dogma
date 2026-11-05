// storybook/test for a scene's play steps, without Storybook: Testing Library and a spy.
import userEvent from "@testing-library/user-event";
export { within, screen, waitFor } from "@testing-library/dom";
export { userEvent };
export function fn(impl?: (...args: any[]) => any) {
  const spy: any = (...args: any[]) => {
    spy.mock.calls.push(args);
    return impl?.(...args);
  };
  spy.mock = { calls: [] as any[][] };
  spy.mockName = () => spy;
  return spy;
}
export const expect = (value: any) => ({
  toBeVisible() {
    if (!value) throw new Error("Not visible");
  },
  toBe(other: any) {
    if (value !== other) throw new Error(`${value} is not ${other}`);
  },
});
