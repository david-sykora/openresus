import type { SetupProfile } from "../setup-profile.js";
import type { StartMode } from "./context.js";
import type { StartEvent } from "./events.js";

/**
 * Chooses the mode the device starts in (L15-PWR-010): `manualDirect` gives
 * Manual mode; any `aed...` value gives AED mode when channel 1 starts on
 * `paddles` and advisory monitoring when it starts on an ECG lead.
 *
 * @param profile - The setup profile in force.
 * @returns The start mode.
 */
export function startModeOf(profile: SetupProfile): StartMode {
  if (profile.manual.manualAccess === "manualDirect") {
    return "manual";
  }
  return profile.monitoring.channel1Default === "paddles" ? "aed" : "advisory";
}

/**
 * Reads the mode a start event stands for.
 *
 * @param event - `start.manual`, `start.aed` or `start.advisory`.
 * @returns The mode.
 */
export function modeOfStartEvent(event: StartEvent): StartMode {
  switch (event.type) {
    case "start.manual":
      return "manual";
    case "start.aed":
      return "aed";
    case "start.advisory":
      return "advisory";
  }
}
