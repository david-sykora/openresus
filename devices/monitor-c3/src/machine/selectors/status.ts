import type {
  MonitorC3NibpStatus,
  MonitorC3PacerStatus,
  MonitorC3Status,
} from "@openresus/protocol";

import { isMeasuring } from "../../nibp/nibp-model.js";
import { isStopped } from "../../pacer/pacer-model.js";

import type { NibpState } from "../../nibp/nibp-model.js";
import type { PacerState } from "../../pacer/pacer-model.js";
import type { MachineSnapshot } from "../snapshot.js";

/**
 * NIBP as the status reports it (C3-NBP-021): whether a measurement runs, and the interval in
 * minutes while the interval mode is selected, otherwise `null` (OQ-766).
 */
function nibpStatusOf(nibp: NibpState): MonitorC3NibpStatus {
  return {
    measuring: isMeasuring(nibp),
    intervalMin: nibp.interval === "off" ? null : nibp.intervalMin,
  };
}

/**
 * The pacer as the status reports it (C3-PAC-097 to C3-PAC-099): active with a set intensity above
 * 0 mA, the set values, and `paused` with `pauseKind: "stopped"` while the active pacer does not
 * stimulate. OVERDRIVE is the mode `demand` with `overdrive` set.
 */
function pacerStatusOf(pacer: PacerState): MonitorC3PacerStatus {
  const stopped = isStopped(pacer.therapy);
  return {
    on: pacer.therapy !== "inactive",
    rateBpm: pacer.frequency,
    currentMa: pacer.intensityMa,
    mode: pacer.mode === "fix" ? "fix" : "demand",
    overdrive: pacer.mode === "overdrive",
    paused: stopped,
    ...(stopped ? { pauseKind: "stopped" as const } : {}),
  };
}

/**
 * The device status for the instructor (C3-PWR-065): `powered` is true from the switch-on press to
 * the end of the shutdown image, the three battery slots and mains are always present, the active
 * and the pending setup profile, and while it is on the mode, `nibp { measuring, intervalMin }`, the
 * shock count, the stored sync mode (C3-SYN-015; it stays in AED mode, C3-AED-008) and, in
 * manual and AED mode, the selected energy (C3-MAN-045, C3-AED-064; in every AED state, also
 * without the therapy cable, whose `0 J` is display only) and the pacer (C3-PAC-097).
 *
 * @param snapshot - The state of the machine.
 * @returns The status for the server.
 */
export function statusOf(snapshot: MachineSnapshot): MonitorC3Status {
  const { context } = snapshot;
  const base = {
    powered: !snapshot.matches("off"),
    setupProfileId: context.setupProfileId,
    batteries: context.slots,
    mains: context.mains,
  };
  const pending =
    context.pending === undefined ? {} : { pendingSetupProfileId: context.pending.profileId };
  const { energyJ, aedEnergyJ } = context.therapy;
  const energyOfMode = context.mode === "aed" ? aedEnergyJ : energyJ;
  const selectedEnergy =
    (context.mode === "manual" || context.mode === "aed") && energyOfMode !== undefined
      ? { selectedEnergyJ: energyOfMode }
      : {};
  const running = snapshot.matches("on")
    ? {
        mode: context.mode,
        ...selectedEnergy,
        shockCount: context.therapy.shockCount,
        sync: context.sync.mode,
        nibp: nibpStatusOf(context.nibp),
        pacer: pacerStatusOf(context.pacer),
      }
    : {};
  return { ...base, ...pending, ...running };
}
