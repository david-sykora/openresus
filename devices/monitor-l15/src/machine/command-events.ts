import type { MonitorL15DeviceCommand } from "@openresus/protocol";

import type { MachineEvent } from "./events.js";

/**
 * Maps a command of the server to the event of the machine (13-statechart, "Events",
 * the `server.*` family): `setBattery` to `server.setBattery`, `setAuxPower` to
 * `server.setAux`, `setTherapyCable` to `server.cableOk` or `server.cableFault` and
 * `setNextAnalysisOverride` to `server.forceDecision`, `setNextNibpFailure` to `server.nibpFailNext`
 * and `failNibpNow` to `server.nibpFailNow` (NB15, NB08). `applySetupProfile` is not a condition: it
 * maps to `undefined`.
 *
 * @param command - A validated command of the server.
 * @returns The machine event to send, or `undefined` when the command has none.
 */
export function eventOfCommand(command: MonitorL15DeviceCommand): MachineEvent | undefined {
  switch (command.type) {
    case "setBattery":
      return { type: "server.setBattery", well: command.well, level: command.levelPercent };
    case "setAuxPower":
      return { type: "server.setAux", on: command.on };
    case "setTherapyCable":
      return { type: command.connected ? "server.cableOk" : "server.cableFault" };
    case "setNextAnalysisOverride":
      return { type: "server.forceDecision", decision: command.decision };
    case "setNextNibpFailure":
      return { type: "server.nibpFailNext", kind: command.kind };
    case "failNibpNow":
      return { type: "server.nibpFailNow", kind: command.kind };
    case "applySetupProfile":
      return undefined;
  }
}
