/**
 * Widths of the run screen below `--split`. The style sheets use container queries with the same
 * numbers; scripts read them here.
 */
export const PANEL_WIDTHS_PX = {
  /** Below it the dock leaves out the hint under "+ Event". */
  phone: 500,
  /** From it the header shows the name, the code and the theme toggle; sheets are centred. */
  tablet: 700,
} as const;
