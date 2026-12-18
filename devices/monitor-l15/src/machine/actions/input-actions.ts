import { assertEvent } from "xstate";

import { profileAfterCommand } from "../../immediate-setup.js";
import { base } from "../base-setup.js";
import { conditionEventsOf } from "../patient-conditions.js";

/** Actions of the top level that store what the outside tells the device (TOP15, TOP16, UI43). */
export const inputActions = {
  /**
   * L15-SET-001: while the device is on, the immediate fields apply at once and
   * every other field waits. While it is off, the profile only waits.
   */
  storePendingSetup: base.assign(({ context, event }) => {
    assertEvent(event, "setup.changed");
    return profileAfterCommand(
      {
        setup: context.setup,
        settings: context.settings,
        alarmVolume: context.alarmVolume,
        deviceOn: context.mode !== undefined,
      },
      { profileId: event.profileId, profile: event.profile },
    );
  }),

  /** The therapy cable is connected and sound again (`cableOk`); the adapter tells `patient.cableOn` on a change. */
  storeCableOk: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({ cableOk: true });
    if (!context.cableOk) {
      enqueue.raise({ type: "patient.cableOn" });
    }
  }),

  /** The therapy cable is faulty (not `cableOk`); the adapter tells `patient.cableOff` on a change. */
  storeCableFault: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({ cableOk: false });
    if (context.cableOk) {
      enqueue.raise({ type: "patient.cableOff" });
    }
  }),

  /** The instructor overrides the next shock advisory decision (L15-AED-045). */
  storeDecisionOverride: base.assign(({ event }) => {
    assertEvent(event, "server.forceDecision");
    return { decisionOverride: event.decision };
  }),

  /**
   * Keeps the last snapshot of the simulated patient and tells the regions what changed in it: the
   * pads (`patient.padsOn`, `patient.padsOff`), the NIBP cuff coming off (`patient.cuffOff`, NB14)
   * and the motion flag (`patient.motionStart`, `patient.motionStop`).
   */
  storePatient: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.updated");
    enqueue.assign({ patient: event.snapshot });
    for (const condition of conditionEventsOf(context.patient, event.snapshot)) {
      enqueue.raise(condition);
    }
  }),

  /** A region changed the settings that a power on within 30 s restores (L15-PWR-004). */
  storeSettings: base.assign(({ event }) => {
    assertEvent(event, "settings.update");
    return { settings: event.settings };
  }),

  /** The therapy region changed the shock counter (L15-PWR-004). */
  storeShockCount: base.assign(({ event }) => {
    assertEvent(event, "therapy.shockCount");
    return { shockCount: event.count };
  }),
};
