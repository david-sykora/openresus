import { stateIn } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** The transitions to a HR source, taken when the HR comes from that source. */
const hrFrom = {
  ecg: { guard: { type: "hrSourceIs", params: { source: "ecg" } }, target: "ecg" },
  prSpo2: { guard: { type: "hrSourceIs", params: { source: "prSpo2" } }, target: "prSpo2" },
  none: { guard: { type: "hrSourceIs", params: { source: "none" } }, target: "none" },
} as const;

/**
 * The signal is lost: the ECG messages show and the HR looks for another source (EC10 to EC14). The
 * sense triangles of Sync mode are forgotten with the trace they marked (X20).
 */
const lostEntry = ["markSourceLost", "addSignalMessages", "forgetSenseMarkers"] as const;

/** The ECG is back: its messages go. */
const lostExit = ["clearSourceLost", "removeSignalMessages"] as const;

/** The transitions to a signal state, taken when channel 1 has that signal. */
const otherSignals = {
  ok: { guard: { type: "signalIs", params: { kind: "ok" } }, target: "ok" },
  paddlesOff: {
    guard: { type: "signalIs", params: { kind: "paddlesOff" } },
    target: "paddlesOff",
  },
  noLeads: { guard: { type: "signalIs", params: { kind: "noLeads" } }, target: "noLeads" },
  electrodesOff: {
    guard: { type: "signalIs", params: { kind: "electrodesOff" } },
    target: "pending",
  },
} as const;

/**
 * The `ecg` region (EC01 to EC20): the controls LEAD and SIZE, the signal of
 * channel 1 and the heart rate. The signal and the HR source follow the
 * patient and the settings through `always` transitions that ask pure
 * questions of the context (`monitoring-signals.ts`).
 */
export const ecgRegion = machineSetup.createStateConfig({
  type: "parallel",
  on: {
    "press.lead": [
      /** The control matrix of the dialogs of the Manual access: no effect. */
      { guard: "dialogOpen" },
      /** TH063, L15-AED-074: in the AED protocol LEAD does not switch the lead; the therapy region may leave it. */
      { guard: stateIn({ on: { therapy: "aed" } }) },
      /** L15-AED-071, OQ-308: in advisory monitoring LEAD only switches channel 1 between `II` and `Paddles`; no menu opens. */
      { guard: stateIn({ on: { therapy: "advisory" } }), actions: "toggleChannel1" },
      /** L15-ECG-002: LEAD with the `Lead` menu open selects the next lead. */
      { guard: "leadMenuOpen", actions: "nextListEntry" },
      /** OQ-161: while pacing LEAD only opens the menu. */
      { guard: "pacerOn", actions: "raiseLeadMenu" },
      /** L15-ECG-002: the first press switches channel 1 at once, the menu opens 0.1 s later. */
      { actions: ["toggleChannel1", "raiseLeadMenuLater"] },
    ],
    "press.size": [
      /** L15-ECG-003: SIZE with the `Size` menu open selects the next size. */
      { guard: "sizeMenuOpen", actions: "nextListEntry" },
      /** The control matrix of the dialogs of the Manual access: no effect. */
      { guard: "dialogOpen" },
      { actions: "raiseSizeMenu" },
    ],
    "lead.select": { actions: "selectLead" },
    /** EC17, PC01: PACER with channel 1 on `Paddles` switches it to `II`. */
    "ecg.leadII": { actions: "switchToLeadII" },
    "size.select": { actions: "selectSize" },
    "ui.qrsVolume": { actions: "setQrsVolume" },
  },
  states: {
    signal: {
      initial: "ok",
      states: {
        /** The ECG source is back: a `Cannot Charge` that its absence caused in Sync mode goes (OQ-134). */
        ok: {
          entry: "releaseCannotChargeNoSource",
          always: [otherSignals.paddlesOff, otherSignals.noLeads, otherSignals.electrodesOff],
        },
        paddlesOff: {
          entry: lostEntry,
          exit: lostExit,
          always: [otherSignals.ok, otherSignals.noLeads, otherSignals.electrodesOff],
        },
        noLeads: {
          entry: lostEntry,
          exit: lostExit,
          always: [otherSignals.ok, otherSignals.paddlesOff, otherSignals.electrodesOff],
        },
        /** EC10: an electrode must be off for 0.6 s before the messages show. */
        pending: {
          after: { leadLost: "lost" },
          always: [otherSignals.ok, otherSignals.paddlesOff, otherSignals.noLeads],
        },
        lost: {
          entry: lostEntry,
          exit: lostExit,
          always: [
            otherSignals.ok,
            otherSignals.paddlesOff,
            otherSignals.noLeads,
            /** EC11: another electrode comes off or goes on: the message follows. */
            { guard: "offLabelsChanged", target: "lost", reenter: true },
          ],
        },
      },
    },
    hr: {
      initial: "ecg",
      states: {
        /** EC15: the HR comes from the QRS complexes of the ECG. */
        ecg: {
          entry: "resetHr",
          always: [hrFrom.prSpo2, hrFrom.none],
          on: {
            "qrs.detected": { actions: "recordQrs" },
            "timer.hrFirst": { actions: "updateHr" },
            "timer.hrUpdate": { actions: "updateHr" },
            /** L15-MAN-026: a shock leaves the HR as dashes until the next update. */
            "shock.delivered": { actions: "dashHr" },
          },
        },
        /** EC16: the ECG is lost and the SpO2 probe gives a pulse; the value is read from the vitals. */
        prSpo2: {
          entry: "resetHr",
          always: [hrFrom.ecg, hrFrom.none],
        },
        /** EC17: no source; the value is `---`. */
        none: {
          entry: "resetHr",
          always: [hrFrom.ecg, hrFrom.prSpo2],
        },
      },
    },
  },
});
