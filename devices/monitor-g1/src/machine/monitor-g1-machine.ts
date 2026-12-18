import { assertEvent, assign, setup } from "xstate";

import { initialContext } from "./context.js";
import { shockActionOf, syncActionOf } from "./defibrillation-actions.js";
import {
  CHARGE_STEP_MS,
  SYNC_SCAN_MS,
  chargeRemoved,
  disarmed,
  energyStepped,
  shockDelivered,
  startedCharge,
  steppedCharge,
  syncToggled,
  waitExpired,
  waitScanned,
  waitStarted,
} from "./defibrillation-state.js";
import { machineTypes } from "./machine-types.js";
import { nibpActions } from "./nibp-machine-actions.js";
import { NIBP_STEP_MS, steppedNibp } from "./nibp-state.js";
import { pacingActions } from "./pacing-machine-actions.js";
import { pacingWakeDelayMs } from "./pacing-pulses.js";
import { steppedCurrent, steppedRate } from "./pacing-state.js";
import { cuffAttachedIn, padsAttachedIn } from "./selectors.js";
import { sessionTimeOf } from "./session-time.js";
import { syncScanOf } from "./sync-wait.js";

import type { MachineContext } from "./context.js";
import type { SnapshotFrom } from "xstate";

/**
 * The statechart of MonitorG1 (ADR 0008). The device is always on (G1-PWR-001): the machine starts
 * in `on` and has no other state. `on` has one parallel region for each area (monitoring, NIBP,
 * defibrillation, pacing), each with its idle state. The monitoring region handles the lead buttons
 * (G1-ECG-002). The NIBP region is `idle` while no measurement runs (the phase `idle`, `done` or
 * `failed` is in the context) and `measuring` from the press of the button to the end of the cycle,
 * whose steps are delayed transitions on the injected clock (G1-NBP-004, G1-NBP-005). The
 * defibrillation region is `idle`, `charging` (the steps of the charge are delayed transitions,
 * G1-DEF-005), `charged` and `waiting` (a synchronised shock that scans for the next QRS, G1-SYN-005).
 * The pacing region is `idle` while pacing is off and `running` from the press of the start button to
 * the press of the stop button or the removal of the pads (G1-PAC-011); the next pulse is a delayed
 * transition on the injected clock whose delay is the time the pulse is due, which a sensed QRS moves
 * on (G1-PAC-008).
 *
 * Create it with `createActor(monitorG1Machine, { clock, input })`; the injected session clock is the
 * only source of time.
 */
export const monitorG1Machine = setup({
  types: machineTypes(),
  guards: {
    /** G1-ECG-002: the pressed source differs from the one in use. */
    leadChanges: ({ context, event }) =>
      event.type === "lead.select" && event.source !== context.ecgSource,
    /** G1-NBP-003: a measurement starts only with the cuff attached (G1-NBP-014). */
    cuffAttached: ({ context }) => cuffAttachedIn(context),
    /** G1-NBP-015: the new snapshot has the cuff detached. */
    cuffDetached: ({ event }) =>
      event.type === "patient.updated" && !event.snapshot.attachments.nibpCuff,
    /** G1-NBP-004, G1-NBP-005: the deflation is not complete after the next step. */
    cycleContinues: ({ context }) => steppedNibp(context.nibp) !== undefined,
    /** G1-DEF-004, G1-DEF-012, G1-PAC-005: a charge and pacing start only with the pads attached. */
    padsAttached: ({ context }) => padsAttachedIn(context),
    /** G1-DEF-013: the new snapshot has the pads detached while a charge grows, is held or a shock waits. */
    padsLostWhileCharged: ({ context, event }) =>
      event.type === "patient.updated" &&
      context.defibrillation.phase !== "idle" &&
      !event.snapshot.attachments.pads,
    /** G1-PAC-011: the new snapshot has the pads detached. */
    padsDetached: ({ event }) =>
      event.type === "patient.updated" && !event.snapshot.attachments.pads,
    /** G1-DEF-005: the charge is not complete after the next step. */
    chargeContinues: ({ context }) => steppedCharge(context.defibrillation).phase === "charging",
    /** G1-SYN-008: SYNC is on at the press of `SHOCK`. */
    syncOn: ({ context }) => context.defibrillation.sync,
    /** G1-SYN-005: the scan found a QRS to deliver at. */
    syncPeakFound: ({ context }) => syncScanOf(context, context.clock.now()).kind === "peak",
    /** G1-SYN-006: the window is over without a QRS. */
    syncWindowOver: ({ context }) => syncScanOf(context, context.clock.now()).kind === "over",
    /** G1-PAC-002: a press of the rate stepper changes the set rate; a press at an end changes nothing. */
    rateChanges: ({ context, event }) =>
      event.type === "pacing.rateStep" &&
      steppedRate(context.pacing.rateBpm, event.direction) !== context.pacing.rateBpm,
    /** G1-PAC-003: a press of the current stepper changes the set current; a press at an end changes nothing. */
    currentChanges: ({ context, event }) =>
      event.type === "pacing.currentStep" &&
      steppedCurrent(context.pacing.currentMa, event.direction) !== context.pacing.currentMa,
  },
  delays: {
    /** G1-PAC-008: the time until the next pulse of the running pacer is due. */
    pacingWake: ({ context }) => pacingWakeDelayMs(context.pacing, context.clock.now()),
  },
  actions: {
    /** G1-PWR-001: exactly one `powerChanged { on: true }`, when the device starts. */
    announcePower: ({ context }) => {
      context.sendAction({ type: "powerChanged", on: true, at: sessionTimeOf(context.clock) });
    },
    /** G1-PLT-001: the machine keeps the latest patient snapshot. */
    storeSnapshot: assign({
      snapshot: ({ event }) => {
        assertEvent(event, "patient.updated");
        return event.snapshot;
      },
    }),
    /** G1-ECG-002: a press on a lead button chooses that source; it is local and sends nothing. */
    selectLead: assign({
      ecgSource: ({ event }) => {
        assertEvent(event, "lead.select");
        return event.source;
      },
    }),
    ...nibpActions,
    ...pacingActions,
    /** G1-DEF-001: `−` and `+` select the next lower or higher energy; a press at the end changes nothing. */
    stepEnergy: assign({
      defibrillation: ({ context, event }) => {
        assertEvent(event, "energy.step");
        return energyStepped(context.defibrillation, event.direction);
      },
    }),
    /** G1-DEF-004: `Charge` starts the charge; it is local and sends nothing. */
    startCharge: assign({ defibrillation: ({ context }) => startedCharge(context.defibrillation) }),
    /** G1-DEF-005: one step of 4 % of the charge. */
    stepCharge: assign({ defibrillation: ({ context }) => steppedCharge(context.defibrillation) }),
    /** G1-DEF-009: `Disarm` disarms without a shock; local, sends nothing. */
    disarm: assign({ defibrillation: ({ context }) => disarmed(context.defibrillation) }),
    /** G1-DEF-013: the charge is removed with the pads; local, sends nothing. */
    removeCharge: assign({
      defibrillation: ({ context }) => chargeRemoved(context.defibrillation),
    }),
    /** G1-DEF-010, G1-PLT-011: `defibrillate` once, at the press, for an asynchronous shock. */
    reportShock: ({ context }) => {
      context.sendAction(shockActionOf(context.defibrillation, false, context.clock.now()));
    },
    /** G1-DEF-010, G1-DEF-014: the shock is delivered; the count rises and the status line says so. */
    recordShock: assign({
      defibrillation: ({ context }) => shockDelivered(context.defibrillation, false),
    }),
    /** G1-SYN-005, G1-PLT-011: `defibrillate` once, `at` the time of the R peak, for a synchronised shock. */
    reportSyncShock: ({ context }) => {
      const scan = syncScanOf(context, context.clock.now());
      const atMs = scan.kind === "peak" ? scan.atMs : context.clock.now();
      context.sendAction(shockActionOf(context.defibrillation, true, atMs));
    },
    /** G1-SYN-005: the synchronised shock is delivered. */
    recordSyncShock: assign({
      defibrillation: ({ context }) => shockDelivered(context.defibrillation, true),
    }),
    /** G1-SYN-005, G1-SYN-008: the shock waits for the next QRS. */
    startSyncWait: assign({
      defibrillation: ({ context }) => waitStarted(context.defibrillation, context.clock.now()),
    }),
    /** G1-SYN-005: no QRS yet; the next scan starts where this one ended. */
    scanSync: assign({
      defibrillation: ({ context }) => {
        const scan = syncScanOf(context, context.clock.now());
        return scan.kind === "waiting"
          ? waitScanned(context.defibrillation, scan.untilMs)
          : context.defibrillation;
      },
    }),
    /** G1-SYN-006: no QRS within 2 s; the charge is kept, the notice shows, no action is sent. */
    giveUpSync: assign({ defibrillation: ({ context }) => waitExpired(context.defibrillation) }),
    /** G1-SYN-001, G1-PLT-012: `syncChanged` at every change of the SYNC flag. */
    reportSync: ({ context }) => {
      context.sendAction(syncActionOf(context.defibrillation, context.clock.now()));
    },
    /** G1-SYN-001, G1-SYN-002: the SYNC flag switches; the charge stays. */
    toggleSync: assign({
      defibrillation: ({ context }) => syncToggled(context.defibrillation, context.clock.now()),
    }),
    /** G1-SET-004: an applied profile changes only the profile id of the status. */
    takeProfile: assign({
      setupProfileId: ({ event }) => {
        assertEvent(event, "setup.applied");
        return event.profileId;
      },
    }),
  },
}).createMachine({
  id: "monitorG1",
  context: ({ input }): MachineContext => initialContext(input),
  initial: "on",
  states: {
    on: {
      type: "parallel",
      entry: "announcePower",
      on: {
        "patient.updated": { actions: "storeSnapshot" },
        "setup.applied": { actions: "takeProfile" },
      },
      states: {
        monitoring: {
          initial: "idle",
          // A press on the pressed button changes nothing (G1-ECG-002).
          on: { "lead.select": { guard: "leadChanges", actions: "selectLead" } },
          states: { idle: {} },
        },
        nibp: {
          initial: "idle",
          on: { "nibp.arm": { actions: "armNibpFailure" } },
          states: {
            idle: {
              on: {
                "nibp.press": { guard: "cuffAttached", target: "measuring", actions: "startNibp" },
              },
            },
            measuring: {
              after: {
                [NIBP_STEP_MS]: [
                  {
                    guard: "cycleContinues",
                    target: "measuring",
                    reenter: true,
                    actions: "stepNibp",
                  },
                  { target: "idle", actions: ["reportNibpEnd", "endNibp"] },
                ],
              },
              on: {
                "nibp.press": { target: "idle", actions: "cancelNibp" },
                "nibp.failNow": { target: "idle", actions: ["reportNibpFailNow", "failNibpNow"] },
                "patient.updated": {
                  guard: "cuffDetached",
                  target: "idle",
                  // This transition takes the place of the one at the top for this region, so it stores the snapshot itself.
                  actions: ["storeSnapshot", "reportNibpCuffLost", "failNibpCuffLost"],
                },
              },
            },
          },
        },
        defibrillation: {
          initial: "idle",
          on: {
            // A press on the toggle switches SYNC in every phase (G1-SYN-002).
            "sync.toggle": { actions: ["reportSync", "toggleSync"] },
            // This transition takes the place of the one at the top for this region, so it stores the snapshot itself.
            "patient.updated": {
              guard: "padsLostWhileCharged",
              target: ".idle",
              actions: ["storeSnapshot", "removeCharge"],
            },
          },
          states: {
            idle: {
              on: {
                "energy.step": { actions: "stepEnergy" },
                "charge.press": {
                  guard: "padsAttached",
                  target: "charging",
                  actions: "startCharge",
                },
              },
            },
            charging: {
              after: {
                [CHARGE_STEP_MS]: [
                  {
                    guard: "chargeContinues",
                    target: "charging",
                    reenter: true,
                    actions: "stepCharge",
                  },
                  { target: "charged", actions: "stepCharge" },
                ],
              },
            },
            charged: {
              on: {
                "charge.press": { target: "idle", actions: "disarm" },
                "shock.press": [
                  { guard: "syncOn", target: "waiting", actions: "startSyncWait" },
                  { target: "idle", actions: ["reportShock", "recordShock"] },
                ],
              },
            },
            waiting: {
              after: {
                [SYNC_SCAN_MS]: [
                  {
                    guard: "syncPeakFound",
                    target: "idle",
                    actions: ["reportSyncShock", "recordSyncShock"],
                  },
                  { guard: "syncWindowOver", target: "charged", actions: "giveUpSync" },
                  { target: "waiting", reenter: true, actions: "scanSync" },
                ],
              },
              on: {
                "charge.press": { target: "idle", actions: "disarm" },
                // A toggle ends the wait and leaves the charge (G1-SYN-007).
                "sync.toggle": { target: "charged", actions: ["reportSync", "toggleSync"] },
              },
            },
          },
        },
        pacing: {
          initial: "idle",
          states: {
            idle: {
              on: {
                "pacing.rateStep": { guard: "rateChanges", actions: "stepRate" },
                "pacing.currentStep": { guard: "currentChanges", actions: "stepCurrent" },
                "pacing.press": {
                  guard: "padsAttached",
                  target: "running",
                  actions: ["startPacing", "reportPacing"],
                },
              },
            },
            running: {
              after: {
                pacingWake: { target: "running", reenter: true, actions: "deliverPulses" },
              },
              on: {
                "pacing.press": { target: "idle", actions: ["stopPacing", "reportPacing"] },
                "patient.updated": {
                  guard: "padsDetached",
                  target: "idle",
                  // This transition takes the place of the one at the top for this region, so it stores the snapshot itself.
                  actions: ["storeSnapshot", "stopPacing", "reportPacing"],
                },
                // A new rate moves the next pulse: the state is entered again and its wake-up is set again.
                "pacing.rateStep": {
                  guard: "rateChanges",
                  target: "running",
                  reenter: true,
                  actions: ["stepRate", "reportPacing"],
                },
                "pacing.currentStep": {
                  guard: "currentChanges",
                  actions: ["stepCurrent", "reportPacing"],
                },
              },
            },
          },
        },
      },
    },
  },
});

/** The state of the MonitorG1 machine. */
export type MachineSnapshot = SnapshotFrom<typeof monitorG1Machine>;
