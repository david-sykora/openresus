import { and, not, stateIn } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** The ID of `pacer.on.view.dialog`, the target of PC01. */
const DIALOG = "#monitorL15.on.pacer.on.view.dialog";

/** The ID of `pacer.on.view.noElectrodes`, the target of PC03. */
const NO_ELECTRODES = "#monitorL15.on.pacer.on.view.noElectrodes";

/** PACER acts in the Manual mode, except during the discharge display where no control acts (07-manual-therapy, control matrix). */
const pacerKeyActs = and([
  stateIn({ on: { therapy: "manual" } }),
  not(stateIn({ on: { therapy: { manual: "discharge" } } })),
  not(stateIn({ on: { therapy: { manual: "syncDischarge" } } })),
]);

/** PC01 to PC03: PACER turns the pacer on, or says why it cannot (P01 to P03). */
const pacerPressedWhileOff = [
  /** PC02: no usable cable; the Manual mode shows `Connect cable` (TH116). */
  { guard: and([pacerKeyActs, "cableFault"]), actions: "refuseWithoutCable" },
  /** PC03: the pads are off the patient. */
  {
    guard: and([pacerKeyActs, "cableOkPadsOff"]),
    target: NO_ELECTRODES,
    actions: ["beginPacingWithoutPads", "markPanelSince"],
  },
  /** PC01 */
  { guard: pacerKeyActs, target: DIALOG, actions: "beginPacing" },
] as const;

/** PC21, PC26: the pads or the therapy cable are lost while the pacer is on and no panel shows yet. */
const electrodesLost = {
  "patient.padsOff": {
    target: "noElectrodes",
    actions: ["padsOffWhilePacing", "markPanelSince"],
  },
  "patient.cableOff": {
    target: "noElectrodes",
    actions: ["cableOffWhilePacing", "markPanelSince"],
  },
} as const;

/** PC05: RATE in the dialog; the 30 s timeout starts again. */
const rateInDialog = { target: "dialog", reenter: true, actions: "changeRate" } as const;

/** PC06, PC07: CURRENT in the dialog. */
const currentInDialog = { target: "dialog", reenter: true, actions: "changeCurrent" } as const;

/** PC09, PC10, OQ-334: these keys close the dialog to the pacer line; the other regions open the menu the key stands for. */
const closesDialog = { target: "line" } as const;

/** PC11: RATE with the pacer line showing opens the dialog on `Rate` without stepping; an open menu closes. */
const opensDialogOnRate = {
  target: "dialog",
  actions: ["openDialogOnRate", machineSetup.raise({ type: "menu.close" })],
} as const;

/** PC11: CURRENT with the pacer line showing opens the dialog on `Current` without stepping; an open menu closes. */
const opensDialogOnCurrent = {
  target: "dialog",
  actions: ["openDialogOnCurrent", machineSetup.raise({ type: "menu.close" })],
} as const;

/**
 * The `pacer` region (PC01 to PC33): `off`, and `on` with the parallel parts `view` (the dialog,
 * the pacer line or the `noElectrodes` panel), `pause` and `mode`. The pulse grid runs on the
 * `timer.pulse` events of `deliverSlot`; the screen draws the dialog, the pacer line and the markers from the context.
 */
export const pacerRegion = machineSetup.createStateConfig({
  initial: "off",
  states: {
    off: {
      on: { "press.pacer": pacerPressedWhileOff },
    },
    on: {
      type: "parallel",
      /** PC18, PC19, PC25 and power off: the timers stop and `pacingChanged { on: false }` is sent. */
      exit: "endPacing",
      on: {
        /** PC18 */
        "press.pacer": { target: "off", actions: "pacerStoppedByKey" },
        /** PC19 */
        "press.charge": { target: "off", actions: "pacerStoppedByTherapy" },
        /** PC25 */
        "press.analyze": { target: "off", actions: "pacerStoppedByTherapy" },
        /** PC24, ME14: CPR is refused. The refusal of ON is in the top level (PC20), that of SYNC in the therapy region (PC23). */
        "press.cpr": { actions: "refusePacerKey" },
        /** PC16, PC17 */
        "timer.pulse": { actions: "deliverSlot" },
        /** PC17, L15-PAC-029: a sense bar at each QRS that channel 1 senses, also at 0 mA. */
        "qrs.detected": { actions: "senseBar" },
        /** L15-PAC-017, OQ-160: the HR dashes start with the HR update after the current is raised. */
        "timer.hrFirst": { actions: "dashHrWhilePacing" },
        "timer.hrUpdate": { actions: "dashHrWhilePacing" },
        /** PC28 */
        "timer.alarmRepeat": { actions: "repeatPriorityTone" },
        /** PC29 */
        "timer.pacingSet": { actions: "logPacingSet" },
      },
      states: {
        view: {
          initial: "dialog",
          states: {
            dialog: {
              after: { dialogTimeout: "line" },
              on: {
                "press.rateUp": rateInDialog,
                "press.rateDown": rateInDialog,
                "press.currentUp": currentInDialog,
                "press.currentDown": currentInDialog,
                /** PC08 */
                "dial.rotate": {
                  guard: "menuClosed",
                  target: "dialog",
                  reenter: true,
                  actions: "turnPacingDial",
                },
                /** PC10: PAUSE starts the timeout again (the `pause` part handles the key). */
                "press.pause": { target: "dialog", reenter: true },
                /** PC09, PC10, PC32 */
                "press.size": closesDialog,
                "press.home": closesDialog,
                "press.options": closesDialog,
                "press.event": closesDialog,
                "press.eventSummary": closesDialog,
                "press.transmit": closesDialog,
                "press.lead": closesDialog,
                "press.twelveLead": closesDialog,
                "press.energyUp": closesDialog,
                "press.energyDown": closesDialog,
                "dial.press": { guard: "menuClosed", target: "line" },
                ...electrodesLost,
              },
            },
            line: {
              on: {
                /** PC11 */
                "press.rateUp": opensDialogOnRate,
                "press.rateDown": opensDialogOnRate,
                "press.currentUp": opensDialogOnCurrent,
                "press.currentDown": opensDialogOnCurrent,
                ...electrodesLost,
              },
            },
            noElectrodes: {
              on: {
                /** PC22 */
                "patient.padsOn": {
                  guard: "causeIsPads",
                  target: "line",
                  actions: "electrodesBackWhilePacing",
                },
                /** PC27 */
                "patient.cableOn": {
                  guard: "causeIsCable",
                  target: "line",
                  actions: "electrodesBackWhilePacing",
                },
                /** The control matrix: RATE steps the rate behind the panel, CURRENT has no effect. */
                "press.rateUp": { actions: "changeRateBehindPanel" },
                "press.rateDown": { actions: "changeRateBehindPanel" },
              },
            },
          },
        },
        pause: {
          initial: "running",
          states: {
            running: {
              /** PC12 */
              on: { "press.pause": { target: "paused", actions: "pausePacing" } },
            },
            paused: {
              /** PC13 */
              on: { "release.pause": { target: "running", actions: "resumePacing" } },
            },
          },
        },
        mode: {
          initial: "setting",
          states: {
            /** PC14: within 0.6 s of a lost ECG source the effective mode is `Non-Demand`; the setting stays. */
            setting: {
              always: {
                guard: "fallsBackToNonDemand",
                target: "nonDemand",
                actions: "reportPacingChange",
              },
            },
            /** PC15 */
            nonDemand: {
              always: {
                guard: "ecgSensedAgain",
                target: "setting",
                actions: "reportPacingChange",
              },
            },
          },
        },
      },
    },
  },
});
