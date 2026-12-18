import { temperatureRig } from "../alarm/audio-rig.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

/**
 * A device with `T1 high` (medium) active and the `Audible & Visual` tab of `Alarms Setup` open, for the
 * tests of the audio controls (B8-ALM-132, B8-ALM-133, B8-ALM-150).
 *
 * @returns The rig.
 */
export function audioRigWithPanel(): MachineRig {
  const rig = temperatureRig();
  rig.send({ type: "panel.open", menu: "alarmsSetup", tab: "audibleVisual" });
  rig.take();
  return rig;
}
