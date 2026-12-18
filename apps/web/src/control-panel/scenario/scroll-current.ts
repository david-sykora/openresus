/**
 * Moves the sideways scroll of the row, and only of the row, so the current phase button is whole
 * in view (SV-01, MX-11). The page is not scrolled.
 */
export function scrollCurrentIntoView(row: HTMLElement): void {
  const current = row.querySelector<HTMLElement>('[aria-current="step"]');
  if (current === null) {
    return;
  }
  // The row is the offset parent of its items (`position: relative`).
  const start = current.offsetLeft;
  const end = start + current.offsetWidth;
  if (start < row.scrollLeft) {
    row.scrollLeft = start;
  } else if (end > row.scrollLeft + row.clientWidth) {
    row.scrollLeft = end - row.clientWidth;
  }
}
