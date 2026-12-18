import { machineSetup } from "../machine-setup.js";

/**
 * The region `alarms` (AL01 to AL04): a placeholder with the single state `off` so that the
 * region set stays stable when the alarm system is planned. Every physiological alarm is off,
 * there is no alarm tone and no alarm light (MD-2, C3-SND-014).
 */
export const alarmsRegion = machineSetup.createStateConfig({
  initial: "off",
  states: { off: {} },
});
