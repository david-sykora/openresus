import type { MonitorC3DeviceCommand } from "@openresus/protocol";

import type { MachineEvent } from "./machine-event.js";

/**
 * Maps a command of the server to the event of the machine: `setBattery` to `server.setBattery`,
 * `setAuxPower` to `server.setMains` and `applySetupProfile` to `setup.changed` (C3-PWR-064,
 * C3-SET-001), `setNextNibpFailure` to `server.nibpFailNext` and `failNibpNow` to
 * `server.nibpFailNow` (C3-NBP-022), and `setTherapyCable` to `patient.cableOn` or
 * `patient.cableOff` (13 Events; for this device the cable off means that the pads are unplugged
 * from the device, MD-11). The command of the AED (`setNextAnalysisOverride`) becomes `server.forceDecision`
 * (C3-AED-085).
 *
 * @param command - A command the host validated against the command schema of the model.
 * @returns The event, or `undefined` for a command the device does not handle.
 */
export function eventOfCommand(command: MonitorC3DeviceCommand): MachineEvent | undefined {
  switch (command.type) {
    case "setBattery":
      return {
        type: "server.setBattery",
        slot: command.well,
        levelPercent: command.levelPercent,
      };
    case "setAuxPower":
      return { type: "server.setMains", on: command.on };
    case "applySetupProfile":
      return { type: "setup.changed", profileId: command.profileId, profile: command.profile };
    case "setNextNibpFailure":
      return { type: "server.nibpFailNext", kind: command.kind };
    case "failNibpNow":
      return { type: "server.nibpFailNow", kind: command.kind };
    case "setTherapyCable":
      return { type: command.connected ? "patient.cableOn" : "patient.cableOff" };
    case "setNextAnalysisOverride":
      return { type: "server.forceDecision", decision: command.decision };
  }
}
