import { machineSetup } from "../machine-setup.js";

/**
 * The `display` region (DS01, DS02, L15-SCR-006, L15-CTL-036): the display
 * mode button toggles full colour and high contrast, with no other effect.
 * The region lives under the `on` state, so every power on starts in full
 * colour (OQ-189). DS03, the display option of the setup profile, is not
 * built because the profile has no such field (OQ-229).
 */
export const displayRegion = machineSetup.createStateConfig({
  initial: "fullColour",
  states: {
    fullColour: { on: { "press.brightness": "highContrast" } },
    highContrast: { on: { "press.brightness": "fullColour" } },
  },
});
