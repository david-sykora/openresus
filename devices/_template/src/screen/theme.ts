/**
 * The colours of the screen (UI-05): the one place for every colour, in full
 * colour and in high contrast. The template has no display-mode setting, so the
 * view always uses `fullColour`; a device with a high-contrast mode selects the
 * palette from its state.
 */

/** The display mode of the screen. */
export type ScreenMode = "fullColour" | "highContrast";

/** The colours of the screen in one display mode. */
export interface ScreenPalette {
  /** Background while the device is off. */
  readonly off: string;
  /** Background while the device is on. */
  readonly on: string;
}

/** The palette of every display mode. */
export const SCREEN_THEME: Readonly<Record<ScreenMode, ScreenPalette>> = {
  fullColour: { off: "#202020", on: "#2e7d32" },
  highContrast: { off: "#000000", on: "#ffffff" },
};
