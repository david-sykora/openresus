import type { MonitorD3DeviceCommand } from "@openresus/protocol";

import type { MonitorD3Event } from "./events.js";

/** The only battery well of MonitorD3 (D3-PWR-040); the server refuses the others. */
const ONLY_WELL = 1;

/**
 * Maps a command of the server to the event of the machine: `setBattery` with well 1 to
 * `server.setBattery`, `setAuxPower` to `server.setMains`, `setTherapyCable` to
 * `server.setTherapyCable` and `applySetupProfile` to `setup.changed` (D3-PWR-040, D3-SET-001,
 * D3-SET-042), `setNextNibpFailure` to `nibp.armFailure` and `failNibpNow` to `nibp.failNow`
 * (D3-NBP-040) and `setNextAnalysisOverride` to `server.forceDecision` (D3-AED-034).
 *
 * @param command - A command the host validated against the command schema of the model.
 * @returns The event, or `undefined` for a command the device does not handle yet.
 */
export function eventOfCommand(command: MonitorD3DeviceCommand): MonitorD3Event | undefined {
  switch (command.type) {
    case "setBattery":
      return command.well === ONLY_WELL
        ? { type: "server.setBattery", level: command.levelPercent, source: "instructor" }
        : undefined;
    case "setAuxPower":
      return { type: "server.setMains", on: command.on, source: "instructor" };
    case "setTherapyCable":
      return { type: "server.setTherapyCable", connected: command.connected, source: "instructor" };
    case "applySetupProfile":
      return { type: "setup.changed", profileId: command.profileId, profile: command.profile };
    case "setNextNibpFailure":
      return { type: "nibp.armFailure", kind: command.kind };
    case "failNibpNow":
      return { type: "nibp.failNow", kind: command.kind };
    case "setNextAnalysisOverride":
      return { type: "server.forceDecision", decision: command.decision };
  }
}
