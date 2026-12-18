import { machineSetup } from "../machine-setup.js";
import { advisoryStates } from "./advisory-states.js";
import { aedStates } from "./aed-states.js";
import { analyzeFromManual } from "./analyze-entry.js";
import { manualDialogEvents } from "./manual-access-rows.js";

/** The ID of the state `manual.discharge`, the target of the SHOCK button from inside `charged`. */
const DISCHARGE = "#monitorL15.on.therapy.manual.discharge";

/** The ID of the state `manual.syncDischarge`, the target of a sensed QRS from `charged.syncArmed`. */
const SYNC_DISCHARGE = "#monitorL15.on.therapy.manual.syncDischarge";

/** TH070, TH087, TH091, TH093: ENERGY SELECT opens the energy dialog with the energy unchanged (OQ-136). */
const openEnergyDialog = {
  "press.energyUp": { target: "energySelect" },
  "press.energyDown": { target: "energySelect" },
} as const;

/**
 * TH073 to TH075, TH104, TH105, M05 to M07, S05, S06: CHARGE starts a charge or shows why it
 * cannot. With Sync on, a missing ECG source on channel 1 is shown as `Cannot Charge` alone, also
 * without pads (OQ-181); a cable fault comes first.
 */
const chargePressed = [
  { guard: "cableFault", target: "connectCable", actions: "addCannotCharge" },
  { guard: "syncWithoutSource", actions: "addCannotChargeNoSource" },
  { guard: "cableOkPadsOff", target: "connectElectrodes" },
  { guard: "chargeReady", target: "charging" },
] as const;

/**
 * TH100 to TH102, S01 to S03: SYNC toggles the Sync mode, and is refused while the pacer is on
 * (L15-SYN-001, L15-SYN-002). The charge, the panel and the tones stay (TH106, OQ-140).
 */
const syncPressed = [
  { guard: "syncOn", actions: "turnSyncOff" },
  { guard: "pacerOn", actions: "refuseSync" },
  { actions: "turnSyncOn" },
] as const;

/** TH113, S15: PACER with Sync on turns Sync off; the pacer region starts the pacing (PC01 to PC03). */
const pacerPressed = { guard: "syncOn", actions: "turnSyncOff" } as const;

/**
 * TH116, PC02: PACER without a usable cable shows `Connect cable` without `Cannot Charge` in the
 * states that show no panel of their own (L15-PAC-030).
 */
const pacerNeedsCable = { "pacer.needsCable": { target: "connectCable" } } as const;

/**
 * PC33: with the pacer on, RATE and CURRENT close the energy dialog; the pacer region opens its
 * dialog. PACER closes it too, whether it turns the pacer on or off (PC01, PC18).
 */
const closesEnergyDialogForPacer = {
  "press.pacer": { target: "idle", actions: "turnSyncOff" },
  "press.rateUp": { guard: "pacerOn", target: "idle" },
  "press.rateDown": { guard: "pacerOn", target: "idle" },
  "press.currentUp": { guard: "pacerOn", target: "idle" },
  "press.currentDown": { guard: "pacerOn", target: "idle" },
} as const;

/**
 * The causes that disarm a charge, in `manual.charging` and `manual.charged` (L15-MAN-020). The
 * speed dial only disarms while no menu is open over it. The PACER button disarms, and the pacer
 * region starts the pacing at the same press (TH084, L15-MAN-016). The causes work in Sync
 * mode too (TH112).
 */
const disarmCauses = {
  "dial.press": { guard: "menuClosed", target: "disarming", actions: "disarmToIdle" },
  "press.energyUp": { target: "disarming", actions: "disarmToEnergySelect" },
  "press.energyDown": { target: "disarming", actions: "disarmToEnergySelect" },
  "patient.padsOff": { target: "disarming", actions: "disarmToIdle" },
  "patient.cableOff": { target: "disarming", actions: "disarmToConnectCable" },
  /** TH084, TH113: the charge is disarmed and Sync goes off; the pacer region starts the pacing at the same press. */
  "press.pacer": { target: "disarming", actions: ["disarmToIdle", "turnSyncOff"] },
} as const;

/** The states of the Manual mode (07-manual-therapy, "Transitions"; 13-statechart, `therapy.manual`). */
const manualStates = machineSetup.createStateConfig({
  initial: "idle",
  on: {
    /** TH012 to TH014, TH114, X06: ANALYZE leaves the Manual mode for the AED protocol (L15-AED-070); Sync goes off. */
    "press.analyze": analyzeFromManual,
    /** TH100 to TH102, TH106 */
    "press.sync": syncPressed,
    /** TH113 */
    "press.pacer": pacerPressed,
    /** TH103: a sensed QRS in Sync mode puts a triangle on channel 1 and takes the SYNC LED off for 100 ms. */
    "qrs.detected": { guard: "syncSenses", actions: "senseQrs" },
  },
  states: {
    /** `manual.idle`: no panel; the energy tile shows the selected energy. */
    idle: {
      on: { ...openEnergyDialog, ...pacerNeedsCable, "press.charge": chargePressed },
    },
    /** `manual.energySelect` (SC-040): the energy dialog, closed by the menu timeout without input. */
    energySelect: {
      after: { energyTimeout: { target: "idle" } },
      on: {
        ...closesEnergyDialogForPacer,
        ...pacerNeedsCable,
        /** TH071: every input restarts the timeout; at either end of the list the energy stays. */
        "press.energyUp": { target: "energySelect", reenter: true, actions: "stepEnergyByInput" },
        "press.energyDown": { target: "energySelect", reenter: true, actions: "stepEnergyByInput" },
        "dial.rotate": {
          guard: "menuClosed",
          target: "energySelect",
          reenter: true,
          actions: "stepEnergyByInput",
        },
        /** TH072: the dial and HOME close the dialog while no menu is open over it. */
        "dial.press": { guard: "menuClosed", target: "idle" },
        "press.home": { guard: "menuClosed", target: "idle" },
        "press.charge": chargePressed,
      },
    },
    /** `manual.charging` (SC-041): TH078 follows when the charge time is over. */
    charging: {
      entry: "beginCharge",
      exit: "stopChargingTone",
      after: { chargeTime: { target: "charged" } },
      on: disarmCauses,
    },
    /** `manual.charged` (SC-042): 60 s without a shock disarm the charge (TH080). */
    charged: {
      initial: "ready",
      entry: "completeCharge",
      exit: "stopChargedTone",
      after: { autoDisarm: { target: "disarming", actions: "disarmToIdle" } },
      on: disarmCauses,
      states: {
        /** TH107, TH088: SHOCK in Sync mode is held until a QRS is sensed; else it delivers the energy. */
        ready: {
          on: {
            "press.shock": [
              { guard: "syncOn", target: "syncArmed", actions: "armSync" },
              { target: DISCHARGE },
            ],
          },
        },
        /**
         * `manual.charged.syncArmed` (TH107 to TH110): no visible change. The next sensed QRS delivers
         * (TH108); releasing SHOCK cancels and keeps the charge (TH109, OQ-141); without a QRS nothing
         * happens and the 60 s disarm of `charged` runs (TH110). SYNC leaves Sync and the held state.
         */
        syncArmed: {
          on: {
            "release.shock": { target: "ready" },
            "press.sync": { target: "ready", actions: "turnSyncOff" },
            "qrs.detected": {
              guard: "syncDelivers",
              target: SYNC_DISCHARGE,
              actions: "senseQrs",
            },
          },
        },
      },
    },
    /** `manual.disarming`: no panel; `Disarming...` from 0.4 s for 2.4 s, the sequence ends at 2.8 s. */
    disarming: {
      entry: "logChargeRemoved",
      after: {
        disarmMessage: { actions: "addDisarmingMessage" },
        disarm: [
          { guard: "disarmEndsAtEnergySelect", target: "energySelect" },
          { guard: "disarmEndsAtConnectCable", target: "connectCable" },
          { target: "idle" },
        ],
      },
      on: {
        ...openEnergyDialog,
        "press.charge": chargePressed,
        /** TH083: the cable is lost during the sequence; `Connect cable` follows the message. */
        "patient.cableOff": { actions: "disarmToConnectCable" },
      },
    },
    /** `manual.discharge` (SC-043): the screen is dimmed for 0.3 s; no control acts. */
    discharge: {
      entry: "deliverShock",
      after: { dischargeDim: { target: "energyDelivered" } },
      on: { "press.analyze": {}, "press.sync": {}, "press.pacer": {} },
    },
    /** `manual.syncDischarge` (SC-047, TH108, TH111): the whole screen is blank for 0.35 s; no control acts. */
    syncDischarge: {
      entry: "deliverSyncShock",
      after: { syncBlank: { target: "energyDelivered" } },
      on: { "press.analyze": {}, "press.sync": {}, "press.pacer": {} },
    },
    /** `manual.energyDelivered` (SC-044): TH090 closes the panel after 2.5 s. */
    energyDelivered: {
      entry: "startGreyTiles",
      after: { energyDelivered: { target: "idle" } },
      on: {
        ...openEnergyDialog,
        "press.charge": chargePressed,
        /** The matrix: the panel closes when the cable is lost. */
        "patient.cableOff": { target: "idle" },
      },
    },
    /** `manual.connectElectrodes` (SC-045): until the pads are on; ENERGY SELECT opens the dialog (TH093). */
    connectElectrodes: {
      entry: "markPanelSince",
      on: {
        ...openEnergyDialog,
        "patient.padsOn": { target: "idle" },
        "patient.cableOff": { target: "connectCable" },
        /** TH092: CHARGE shows the same panel again. */
        "press.charge": {},
      },
    },
    /** `manual.connectCable` (SC-046): until the cable is `cableOk`; `Cannot Charge` goes with the panel. */
    connectCable: {
      entry: "markPanelSince",
      exit: "removeCannotCharge",
      on: {
        ...openEnergyDialog,
        "patient.cableOn": { target: "idle" },
        /** TH092: CHARGE shows the same panel again, with `Cannot Charge`. */
        "press.charge": { actions: "addCannotCharge" },
      },
    },
  },
});

/**
 * The `therapy` region (TH001 to TH050, TH063, TH070 to TH115): the start mode chosen after the
 * boot sequence, the Manual mode with the Sync mode, the AED protocol and the advisory monitoring.
 * The guards of the special setup options decide between the rows of the factory defaults and theirs.
 */
export const therapyRegion = machineSetup.createStateConfig({
  initial: "start",
  /** TH055 to TH062: the speed dial in the dialogs of the Manual access. */
  on: manualDialogEvents,
  states: {
    /** `start`: the choice of the start mode after the boot sequence (L15-PWR-010). */
    start: {
      on: {
        /** TH001: Manual mode with the energy of L15-MAN-002. */
        "start.manual": { target: "manual", actions: ["setStartMode", "applyStartEnergy"] },
        /** TH002 to TH004: the AED protocol starts at the prompt the cable and the pads give. */
        "start.aed": [
          {
            guard: "cableFault",
            target: "aed.connectCable",
            actions: ["setStartMode", "armInitialCpr"],
          },
          {
            guard: "cableOkPadsOff",
            target: "aed.connectElectrodes",
            actions: ["setStartMode", "armInitialCpr"],
          },
          /** TH005 */
          {
            guard: "initialCprFirst",
            target: "aed.cprStart",
            actions: ["setStartMode", "cprInitial"],
          },
          { target: "aed.pushAnalyze", actions: "setStartMode" },
        ],
        /** TH006 */
        "start.advisory": { target: "advisory.monitoring", actions: "setStartMode" },
      },
    },
    manual: manualStates,
    aed: aedStates,
    advisory: advisoryStates,
  },
});
