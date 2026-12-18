import type { MonitorB8DeviceCommand } from "@openresus/protocol";

import type { MonitorB8Event } from "./events.js";

/**
 * Maps a command of the server to the event of the machine: `setAuxPower` to `server.setMains`
 * (the instructor's condition, B8-PWR-040), `applySetupProfile` to `setup.changed` (PW17),
 * `setNextNibpFailure` to `nibp.armFailure` and `failNibpNow` to `nibp.failNow` (B8-NBP-060).
 *
 * @param command - A command the host validated against the command schema of the model.
 * @returns The event.
 */
export function eventOfCommand(command: MonitorB8DeviceCommand): MonitorB8Event {
  switch (command.type) {
    case "setAuxPower":
      return { type: "server.setMains", on: command.on, source: "instructor" };
    case "applySetupProfile":
      return { type: "setup.changed", profileId: command.profileId, profile: command.profile };
    case "setNextNibpFailure":
      return { type: "nibp.armFailure", kind: command.kind };
    case "failNibpNow":
      return { type: "nibp.failNow", kind: command.kind };
  }
}
