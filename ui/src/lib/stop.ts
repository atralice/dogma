/** An event handler that stops the event here and then runs f: a click on a part of the map is not a click on the map under it. */
export const stop = (f?: () => void) => (e: { stopPropagation(): void }) => {
  e.stopPropagation();
  f?.();
};
