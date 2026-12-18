/** Widths of the three control-panel breakpoints, in CSS pixels (ADR 0013). */
export interface BreakpointWidths {
  /** The navigation rail and the run log are shown beside the content (ADR 0021). */
  readonly split: number;
  /** Wide layouts. */
  readonly wide: number;
  /** Large screens. The root font size does not change here (DS-04). */
  readonly large: number;
}

/** The breakpoint widths. A test checks that `tokens.css` uses these same numbers. */
export const BREAKPOINTS_PX: BreakpointWidths = {
  split: 1100,
  wide: 1360,
  large: 1600,
};

/**
 * The `min-width` query of one breakpoint, the same text the custom media use.
 *
 * @param widthPx - Width in CSS pixels.
 * @returns The media query without the `@media` wrapper.
 */
export function minWidthQuery(widthPx: number): string {
  return `(min-width: ${String(widthPx)}px)`;
}
