/**
 * Moves the highlight of the main menu or a submenu by one detent; both wrap at their ends
 * (UI16, UI19, C3-OPT-029, OQ-770).
 *
 * @param index - The highlighted entry.
 * @param delta - The detent: `1` clockwise (down), `-1` counter-clockwise (up).
 * @param length - The number of entries, at least 1.
 * @returns The new index.
 */
export function wrapIndex(index: number, delta: 1 | -1, length: number): number {
  return length <= 0 ? 0 : (index + delta + length) % length;
}

/** The main menu and its submenu as the jog dial walks through them (UI05, UI17, UI21). */
export interface OpenListMenu {
  /** The highlighted item of the main menu. */
  readonly item: number;
  /** The highlighted entry of the submenu; `undefined` while the submenu is closed. */
  readonly entry: number | undefined;
}
