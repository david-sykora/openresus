import { ENERGY_VALUE_TOP, SHOCKS_VALUE_TOP } from "./therapy-layout.js";

/**
 * The positions and sizes inside the AED window (06, OQ-2455): the spec gives them only as "about",
 * so each one is a named constant. Offsets are from the top of the window (166 px high in both
 * layouts); the window frame, the type classes and the tokens are those of `therapy-layout.ts`,
 * whose prompt slot, right column and charge bar the AED window shares.
 */

/** The right column of the AED window: `Shocks:` above `Energy:`, the reverse of the Manual Defib order (D3-AED-015). */
export const AED_SHOCKS_VALUE_TOP = ENERGY_VALUE_TOP;
export const AED_ENERGY_VALUE_TOP = SHOCKS_VALUE_TOP;

/** Cap tops of a single centred prompt line: `Connect Pads Cable`, `Apply Pads`, `No Shock Advised!`, `Monitoring`. */
export const AED_SINGLE_TOP = 26;

/** Cap tops of `Shock Advised!` and `Charging to <E> J`, and the top and height of the charge bar inside its outline (D3-AED-017). */
export const AED_ADVISED_FIRST_TOP = 17;
export const AED_ADVISED_SECOND_TOP = 66;
export const AED_ADVISED_BAR_TOP = 105;
export const AED_ADVISED_BAR_HEIGHT = 28;

/** Cap tops of the two lines of the CPR status and of the countdown under them (D3-AED-018). */
export const AED_CPR_FIRST_TOP = 9;
export const AED_CPR_SECOND_TOP = 51;
export const AED_COUNTDOWN_TOP = 95;

/** The box of the pictograms `cable`, `pads` and `cpr` below the `AED` label: 172 x 112 px at x 4 to 175, window top + 45 to + 156 (D3-AED-013). */
export const PICTOGRAM_LEFT = 4;
export const PICTOGRAM_TOP = 45;
export const PICTOGRAM_WIDTH = 172;
export const PICTOGRAM_HEIGHT = 112;
