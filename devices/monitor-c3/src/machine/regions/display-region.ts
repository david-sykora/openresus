import { machineSetup } from "../machine-setup.js";

/**
 * The region `display` (DS01, UI33, DS02): the palette. `dark` is the setup value `inverted`
 * (the default of every built-in profile), `light` the setup value `default`. Holding Monitor for
 * 3 s toggles it for the mission; the setup field waits for the next switch-on, and a toggle is not
 * stored (C3-SCR-081, C3-PWR-070).
 */
export const displayRegion = machineSetup.createStateConfig({
  initial: "start",
  states: {
    start: {
      always: [{ guard: "darkPalette", target: "dark" }, { target: "light" }],
    },
    dark: { on: { "timer.hold.monitor": { target: "light" } } },
    light: { on: { "timer.hold.monitor": { target: "dark" } } },
  },
});
