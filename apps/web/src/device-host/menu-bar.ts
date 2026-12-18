/**
 * The height of the bar that `DeviceHost` keeps free under the portrait stage for the menu button
 * (DM-23, ADR 0031 point 3), in CSS px.
 *
 * It is the button of `MenuButton.module.css` by meaning: the button is `--control-md` (44 px) high and
 * sits `--space-3` (12 px) from the bottom edge, so the bar holds the button and the same 12 px above it.
 * The button keeps its corner position (12 px from the left and bottom) on every page; the bar only makes
 * the area above it free of the stage. A test compares this value with the two tokens.
 */
export const PORTRAIT_MENU_BAR_PX = 68;
