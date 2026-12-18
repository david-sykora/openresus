import { setup, stateIn } from "xstate";

import { menuTimeoutMs } from "../menus/index.js";
import { SPO2_INACTIVE_MS, SPO2_VIEW_MS, SPO2_WARMUP_MS } from "../monitoring/index.js";
import { advisoryActions } from "./actions/advisory-actions.js";
import { aedActions } from "./actions/aed-actions.js";
import { aedCprActions } from "./actions/aed-cpr-actions.js";
import { aedOptionActions } from "./actions/aed-option-actions.js";
import { batteryActions } from "./actions/battery-actions.js";
import { co2Actions } from "./actions/co2-actions.js";
import { ecgActions } from "./actions/ecg-actions.js";
import { inputActions } from "./actions/input-actions.js";
import { manualAccessActions } from "./actions/manual-access-actions.js";
import { messageActions } from "./actions/message-actions.js";
import { metronomeActions } from "./actions/metronome-actions.js";
import { nibpActions } from "./actions/nibp-actions.js";
import { pacerActions } from "./actions/pacer-actions.js";
import { powerActions } from "./actions/power-actions.js";
import { shockActions } from "./actions/shock-actions.js";
import { spo2Actions } from "./actions/spo2-actions.js";
import { syncActions } from "./actions/sync-actions.js";
import { therapyActions } from "./actions/therapy-actions.js";
import { transmissionActions } from "./actions/transmission-actions.js";
import { twelveLeadActions } from "./actions/twelve-lead-actions.js";
import { uiActions } from "./actions/ui-actions.js";
import {
  advisoryMode,
  cprIntervalOver,
  decisionIsShock,
  enteredFromAdvisory,
  motionBlocksAnalysis,
  surveillanceSeesShockable,
} from "./aed-guards.js";
import { aedOptionGuards } from "./aed-option-guards.js";
import { bothBelowReplace } from "./battery.js";
import { chargeTimeMs } from "./charge.js";
import {
  AED_DISARM_MS,
  AUTO_DISARM_MS,
  BATTERY_TICK_MS,
  BOOT_HEADERS_MS,
  BOOT_SPLASH_MS,
  BOOT_WHITE_MS,
  CHARGE_READY_MS,
  CO2_AUTOZERO_MS,
  CO2_AUTOZERO_PERIOD_MS,
  CO2_INIT_MS,
  CPR_START_MS,
  DISARM_MESSAGE_DELAY_MS,
  DISARM_MS,
  DISCHARGE_DIM_MS,
  ENERGY_DELIVERED_MS,
  INITIAL_CPR_START_MS,
  LAMP_TEST_MS,
  LEAD_LOST_MS,
  MOTION_MAX_MS,
  NO_SHOCK_MS,
  PACING_DIALOG_TIMEOUT_MS,
  PULSE_PROMPT_MS,
  SYNC_BLANK_MS,
} from "./constants.js";
import {
  aedProtocolState,
  announcedWellChanged,
  cableOk,
  cableOkPadsOff,
  chargeFailureChanged,
  chargeIs,
  chargeReady,
  disarmEndsAtConnectCable,
  disarmEndsAtEnergySelect,
  drainEnabled,
  instantStartFresh,
  instantStartResumed,
  levelIs,
  manualMode,
  noUsableCapacity,
  offFor30s,
  otherBatteryTakesOver,
  padsOn,
  selfTestPasses,
} from "./guards.js";
import { machineTypes } from "./machine-types.js";
import { cprRatiosEqual, cycleComplete, pauseAfterCycleMs } from "./metronome-schedule.js";
import {
  advisoryNow,
  co2LineOf,
  hrSourceOf,
  offLabelsChanged,
  signalOf,
  spo2StatusOf,
} from "./monitoring-signals.js";
import { nibpDelays, nibpGuards } from "./nibp-guards.js";
import { menuForArea } from "./outline.js";
import { pacerGuards } from "./pacer-guards.js";
import { syncGuards } from "./sync-guards.js";
import { transmissionDelays, transmissionGuards } from "./transmission-guards.js";
import { twelveLeadDelays, twelveLeadGuards } from "./twelve-lead-guards.js";

import type { AdvisoryKind, SignalKind, Spo2Parameter } from "../monitoring/index.js";
import type { ChargeStatus, LevelKind } from "./battery.js";
import type { Co2Line, HrSource, Spo2Status } from "./monitoring-signals.js";

/** The parameter of the guard `levelIs`. */
export interface LevelParams {
  readonly kind: LevelKind;
}

/** The parameter of the guard `chargeIs`. */
export interface ChargeParams {
  readonly kind: ChargeStatus["kind"];
}

/** The parameter of the guard `signalIs`. */
export interface SignalParams {
  readonly kind: SignalKind;
}

/** The parameter of the guard `hrSourceIs`. */
export interface HrSourceParams {
  readonly source: HrSource;
}

/** The parameter of the guard `spo2StatusIs`. */
export interface Spo2StatusParams {
  readonly status: Spo2Status;
}

/** The parameter of the guard `advisoryIs`. */
export interface AdvisoryParams {
  readonly kind: AdvisoryKind;
}

/** The parameter of the guard `co2LineIs`. */
export interface Co2LineParams {
  readonly line: Co2Line;
}

/** The parameter of the guard `spo2ParameterIs`. */
export interface Spo2ParameterParams {
  readonly parameter: Spo2Parameter;
}

/**
 * The typed XState setup of the machine: the actions, guards and delays that
 * the region files name in their transitions.
 */
export const machineSetup = setup({
  types: machineTypes(),
  actions: {
    ...powerActions,
    ...inputActions,
    ...messageActions,
    ...batteryActions,
    ...uiActions,
    ...ecgActions,
    ...spo2Actions,
    ...co2Actions,
    ...therapyActions,
    ...shockActions,
    ...syncActions,
    ...aedActions,
    ...aedCprActions,
    ...aedOptionActions,
    ...manualAccessActions,
    ...advisoryActions,
    ...metronomeActions,
    ...pacerActions,
    ...nibpActions,
    ...twelveLeadActions,
    ...transmissionActions,
  },
  guards: {
    ...aedOptionGuards,
    ...nibpGuards,
    ...syncGuards,
    ...pacerGuards,
    ...twelveLeadGuards,
    ...transmissionGuards,
    offFor30s: ({ context }) => offFor30s(context),
    instantStartFresh: ({ context }) => instantStartFresh(context),
    instantStartResumed: ({ context }) => instantStartResumed(context),
    selfTestPasses: ({ context }) => selfTestPasses(context),
    drainEnabled: ({ context }) => drainEnabled(context),
    noUsableCapacity: ({ context }) => noUsableCapacity(context),
    levelIs: ({ context }, params: LevelParams) => levelIs(context, params.kind),
    announcedWellChanged: ({ context }) => announcedWellChanged(context),
    otherBatteryTakesOver: ({ context }) => otherBatteryTakesOver(context),
    chargeIs: ({ context }, params: ChargeParams) => chargeIs(context, params.kind),
    chargeFailureChanged: ({ context }) => chargeFailureChanged(context),
    aedProtocolState: ({ context }) => aedProtocolState(context),
    cableOk: ({ context }) => cableOk(context),
    auxConnected: ({ context }) => context.auxConnected,
    noAuxConnected: ({ context }) => !context.auxConnected,
    /** L15-ECG-002: the `Lead` menu is open. */
    leadMenuOpen: ({ context }) => context.menu?.id === "lead",
    /** L15-ECG-003: the `Size` menu is open. */
    sizeMenuOpen: ({ context }) => context.menu?.id === "size",
    /** UI44: the `Not Implemented` panel is open; the dial press does nothing and the timeout runs on. */
    notImplementedOpen: ({ context }) => context.menu?.id === "notImplemented",
    signalIs: ({ context }, params: SignalParams) => signalOf(context).kind === params.kind,
    offLabelsChanged: ({ context }) => offLabelsChanged(context),
    hrSourceIs: ({ context }, params: HrSourceParams) => hrSourceOf(context) === params.source,
    spo2StatusIs: ({ context }, params: Spo2StatusParams) =>
      spo2StatusOf(context) === params.status,
    advisoryIs: ({ context }, params: AdvisoryParams) => advisoryNow(context) === params.kind,
    co2LineIs: ({ context }, params: Co2LineParams) => co2LineOf(context) === params.line,
    spo2ParameterIs: ({ event }, params: Spo2ParameterParams) =>
      event.type === "spo2.parameter" && event.parameter === params.parameter,
    /** L15-CO2-007, OQ-022: the setup profile has no switch for the autozero yet, so it is off until one exists; tests provide it. */
    autozeroEnabled: () => false,
    chargeReady: ({ context }) => chargeReady(context),
    cableOkPadsOff: ({ context }) => cableOkPadsOff(context),
    cableFault: ({ context }) => !cableOk(context),
    disarmEndsAtConnectCable: ({ context }) => disarmEndsAtConnectCable(context),
    disarmEndsAtEnergySelect: ({ context }) => disarmEndsAtEnergySelect(context),
    manualMode: ({ context }) => manualMode(context),
    /** The pads are on the patient and the cable is `cableOk`: the analysis can start (TH014, TH021). */
    cableOkPadsOn: ({ context }) => chargeReady(context),
    padsOn: ({ context }) => padsOn(context),
    advisoryMode: ({ context }) => advisoryMode(context),
    enteredFromAdvisory: ({ context }) => enteredFromAdvisory(context),
    motionBlocksAnalysis: ({ context }) => motionBlocksAnalysis(context),
    decisionIsShock: ({ context }) => decisionIsShock(context),
    surveillanceSeesShockable: ({ context }) => surveillanceSeesShockable(context),
    cprIntervalOver: ({ context }) => cprIntervalOver(context),
    /** No menu is open; the regions add the therapy states that hold the speed dial (`dial-holders.ts`). */
    dialFree: ({ context }) => context.menu === undefined,
    menuClosed: ({ context }) => context.menu === undefined,
    outlineOpensMenu: ({ context }) =>
      context.menu === undefined &&
      context.outline !== undefined &&
      menuForArea(context.outline) !== undefined,
    /** `metronomeRunning` of 13-statechart: the metronome is running, also while the compressions pause. */
    metronomeRunning: stateIn({ on: { metronome: "running" } }),
    /** The metronome is silenced (ME09). */
    metronomeSilenced: stateIn({ on: { metronome: "silenced" } }),
    /** ME15, L15-SET-050: the setup `Metronome` is on. */
    metronomeSetupOn: ({ context }) => context.setup.metronome.metronome,
    /** ME01 to ME04, L15-CPR-005: the four ratios are equal. */
    cprRatiosEqual: ({ context }) => cprRatiosEqual(context),
    /** ME10: the cycle has tocks left. */
    cycleOngoing: ({ context }) => !cycleComplete(context),
    /** ME11: the compressions pause for the ventilations after the cycle. */
    pausesForVentilations: ({ context }) => pauseAfterCycleMs(context) > 0,
    /** ME06, UI17: `Stop Metronome` was selected. */
    cprSelectsStop: ({ event }) => event.type === "cpr.select" && event.setting === "stop",
    /** ME05, UI16: an age-airway setting other than the active one was selected. */
    cprSelectsOtherSetting: ({ context, event }) =>
      event.type === "cpr.select" &&
      event.setting !== "stop" &&
      event.setting !== context.metronome.setting,
  },
  delays: {
    ...nibpDelays,
    ...twelveLeadDelays,
    ...transmissionDelays,
    bootWhite: BOOT_WHITE_MS,
    bootSplash: BOOT_SPLASH_MS,
    bootHeaders: BOOT_HEADERS_MS,
    lampTest: LAMP_TEST_MS,
    batteryTick: BATTERY_TICK_MS,
    leadLost: LEAD_LOST_MS,
    /** PC10, L15-PAC-027: the pacing dialog closes to the pacer line after 30 s without input. */
    dialogTimeout: PACING_DIALOG_TIMEOUT_MS,
    spo2Warmup: SPO2_WARMUP_MS,
    spo2Inactive: SPO2_INACTIVE_MS,
    spo2View: SPO2_VIEW_MS,
    co2Init: CO2_INIT_MS,
    co2Autozero: CO2_AUTOZERO_MS,
    co2AutozeroPeriod: CO2_AUTOZERO_PERIOD_MS,
    menuTimeout: ({ context }) =>
      menuTimeoutMs(context.menu?.id ?? "options", context.setup.general.menuTimeoutS),
    /** TH072, L15-MAN-006: the energy dialog closes after the menu timeout of the setup profile. */
    energyTimeout: ({ context }) => context.setup.general.menuTimeoutS * 1000,
    /** TH078, L15-MAN-012, L15-MAN-013: the charge time from the energy and the batteries. */
    chargeTime: ({ context }) =>
      chargeTimeMs(context.settings.energyJ, bothBelowReplace(context.wells)),
    autoDisarm: AUTO_DISARM_MS,
    disarmMessage: DISARM_MESSAGE_DELAY_MS,
    disarm: DISARM_MS,
    dischargeDim: DISCHARGE_DIM_MS,
    energyDelivered: ENERGY_DELIVERED_MS,
    /** TH111, L15-SYN-008: the screen is blank this long at a synchronised discharge. */
    syncBlank: SYNC_BLANK_MS,
    /** TH034, TH035, L15-AED-013: the time of the analysis that is left; the motion pause keeps part of it. */
    analysis: ({ context }) => context.therapy.analysisRemainingMs,
    /** TH032, L15-AED-014: the motion prompt lasts at most 10 s. */
    motionMax: MOTION_MAX_MS,
    /** TH036, L15-AED-016: the charge time of the protocol energy, set when the charge began. */
    aedCharge: ({ context }) => context.therapy.chargeDurationMs,
    /** TH037, L15-AED-024: `<E>J Available` shows 1.0 s before `Stand clear!`. */
    aedChargeReady: CHARGE_READY_MS,
    /** TH039, A17: 60 s after the charge was complete; the charged state is entered 1.0 s after that. */
    aedAutoDisarm: ({ context }) =>
      AUTO_DISARM_MS - (context.therapy.announceShock ? 0 : CHARGE_READY_MS),
    /** TH041, L15-AED-019: `Disarming...` for 3 s. */
    aedDisarm: AED_DISARM_MS,
    /** TH044, L15-AED-021 */
    noShock: NO_SHOCK_MS,
    /** TH045, L15-AED-020 */
    cprStart: ({ context }) =>
      context.therapy.cprReason === "initial" && context.setup.aed.initialCpr === "cprFirst"
        ? INITIAL_CPR_START_MS
        : CPR_START_MS,
    /** TH130, L15-AED-053: each prompt of the pulse check (OQ-309). */
    pulsePrompt: PULSE_PROMPT_MS,
    /** ME12, L15-CPR-003: the compressions pause for the ventilations of the cycle. */
    ventilationPause: ({ context }) => pauseAfterCycleMs(context),
  },
});
