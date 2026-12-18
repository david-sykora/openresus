import type { MonitorG1Status } from "@openresus/protocol";

import { capnogramAvailable, ecgSourceAvailable, plethAvailable } from "./availability.js";
import { isMeasuring } from "./nibp-state.js";
import { PACING_MODE } from "./pacing-state.js";

import type { MachineContext } from "./context.js";
import type { DefibrillationState } from "./defibrillation-state.js";
import type { NibpPhase } from "./nibp-state.js";
import type {
  ChargeButtonKind,
  DefibrillationStatus,
  NibpButtonKind,
  NibpLabelKind,
  NibpStatusKind,
  PacingStatusKind,
} from "./status-kinds.js";

/** The vitals the screen shows, `undefined` for a vital that is missing (G1-PLT-002, G1-SCR-036). */
export interface VitalsView {
  readonly hr: number | undefined;
  readonly spo2: number | undefined;
  readonly etco2: number | undefined;
  readonly rr: number | undefined;
}

/**
 * Which of the three traces draws its wave: the ECG source in use, the pleth and the capnogram. A
 * trace that is not available is a dashed baseline (G1-ECG-006, G1-SPO-001, G1-CO2-001).
 */
export interface SourcesView {
  readonly ecg: boolean;
  readonly pleth: boolean;
  readonly capnogram: boolean;
}

/**
 * The numbers of the three value blocks: `HR`, `SpO₂ %` with `PR`, `EtCO₂ mmHg` with `RR`; a
 * number is `undefined` (drawn `–`) when its source is not available or the vital is `null`.
 */
export interface ReadingsView {
  readonly hr: number | undefined;
  readonly spo2: number | undefined;
  readonly pulse: number | undefined;
  readonly etco2: number | undefined;
  readonly rr: number | undefined;
}

/** The pressures of a stored result as the NIBP number shows them. */
export interface NibpResultReading {
  readonly kind: "result";
  readonly systolic: number;
  readonly diastolic: number;
}

/** The cuff pressure as the NIBP number shows it while a measurement runs. */
export interface NibpCuffReading {
  readonly kind: "cuff";
  readonly mmHg: number;
}

/** No pressure to show: the number reads `–/–`. */
export interface NibpNoReading {
  readonly kind: "none";
}

/** What the NIBP number shows (G1-NBP-006, G1-NBP-007, G1-NBP-012). */
export type NibpReading = NibpResultReading | NibpCuffReading | NibpNoReading;

/** The mean pressure of the line `Mean (N)`. */
export interface NibpMeanLine {
  readonly mmHg: number;
}

/** What the screen draws for the NIBP row (05-nibp.md, "Phases"). */
export interface NibpView {
  readonly statusKind: NibpStatusKind;
  readonly buttonKind: NibpButtonKind;
  /** The NIBP button is disabled while the cuff is detached and no measurement runs (G1-NBP-014). */
  readonly buttonEnabled: boolean;
  readonly labelKind: NibpLabelKind;
  /** The number of the value block. */
  readonly reading: NibpReading;
  /** The line `Mean (N)`; `undefined` leaves the line empty. */
  readonly mean: NibpMeanLine | undefined;
  /** The cuff pressure that fills the bar, 0 outside the inflation and deflation (G1-SCR-020). */
  readonly barMmHg: number;
}

/** What the screen draws for the defibrillation block (G1-PWR-004, 06-defibrillation.md, "Phases"). */
export interface DefibrillationView {
  readonly status: DefibrillationStatus;
  readonly chargeKind: ChargeButtonKind;
  /** `Charge` is disabled while charging and while the pads are detached; `Disarm` is enabled (G1-DEF-012). */
  readonly chargeEnabled: boolean;
  /** `SHOCK` is enabled only while a charge is held (G1-SCR-015, G1-SCR-017). */
  readonly shockEnabled: boolean;
  /** `−` and `+` are enabled only in the phase `idle` (G1-DEF-002). */
  readonly energyEnabled: boolean;
  /** The charge bar fill in percent of its width (0 at the start). */
  readonly chargePercent: number;
  readonly energyJ: MonitorG1Status["selectedEnergyJ"];
  readonly syncOn: boolean;
}

/** What the screen draws for the pacing block (G1-PWR-004). */
export interface PacingView {
  readonly on: boolean;
  /** The state text: the request to attach the pads stands in the place of the off text (G1-PAC-001). */
  readonly status: PacingStatusKind;
  /** The start button is disabled while the pads are detached (G1-PAC-005). */
  readonly buttonEnabled: boolean;
  readonly rateBpm: number;
  readonly currentMa: number;
}

/** Whether the therapy pads are attached; they are not before the first snapshot (G1-PLT-002). */
export function padsAttachedIn(context: MachineContext): boolean {
  return context.snapshot?.attachments.pads === true;
}

/** Whether the NIBP cuff is attached; it is not before the first snapshot (G1-PLT-002). */
export function cuffAttachedIn(context: MachineContext): boolean {
  return context.snapshot?.attachments.nibpCuff === true;
}

/**
 * The vitals of the latest snapshot; every one is missing before the first snapshot and while the
 * snapshot has no value for it (G1-PLT-002, G1-PLT-001).
 *
 * @param context - The context of the machine.
 * @returns The four vitals the device reads.
 */
export function vitalsOf(context: MachineContext): VitalsView {
  const vitals = context.snapshot?.vitals;
  return {
    hr: vitals?.hr ?? undefined,
    spo2: vitals?.spo2 ?? undefined,
    etco2: vitals?.etco2 ?? undefined,
    rr: vitals?.rr ?? undefined,
  };
}

/**
 * The availability of the three sources at the latest snapshot (the table of `04-monitoring.md`);
 * nothing is available before the first snapshot (G1-PLT-002).
 *
 * @param context - The context of the machine.
 * @returns Which traces draw a wave.
 */
export function sourcesOf(context: MachineContext): SourcesView {
  const { snapshot } = context;
  return {
    ecg: ecgSourceAvailable(snapshot, context.ecgSource),
    pleth: plethAvailable(snapshot),
    capnogram: capnogramAvailable(snapshot),
  };
}

/**
 * The numbers of the value blocks (G1-ECG-007, G1-SPO-003, G1-SPO-004, G1-CO2-003, G1-CO2-004): a
 * vital of the snapshot as it is while its source is available and the vital has a value, otherwise
 * missing. `HR` and `PR` are both the snapshot heart rate (OQ-2532); nothing is averaged, held
 * or smoothed.
 *
 * @param context - The context of the machine.
 * @returns The five numbers.
 */
export function readingsOf(context: MachineContext): ReadingsView {
  const sources = sourcesOf(context);
  const vitals = vitalsOf(context);
  return {
    hr: sources.ecg ? vitals.hr : undefined,
    spo2: sources.pleth ? vitals.spo2 : undefined,
    pulse: sources.pleth ? vitals.hr : undefined,
    etco2: sources.capnogram ? vitals.etco2 : undefined,
    rr: sources.capnogram ? vitals.rr : undefined,
  };
}

/** The status line of each phase (05-nibp.md, "Phases"); the cuff-missing line replaces it while no measurement runs. */
const STATUS_OF_PHASE: Readonly<Record<NibpPhase, NibpStatusKind>> = {
  idle: "idle",
  inflating: "inflating",
  deflating: "measuring",
  done: "done",
  failed: "failed",
};

/** The number of the value block: the cuff pressure while running, the result while stored, else `–/–`. */
function nibpReadingOf(context: MachineContext): NibpReading {
  const { nibp } = context;
  if (isMeasuring(nibp)) {
    return { kind: "cuff", mmHg: nibp.cuffMmHg };
  }
  if (nibp.phase === "done" && nibp.result !== undefined) {
    return { kind: "result", systolic: nibp.result.systolic, diastolic: nibp.result.diastolic };
  }
  return { kind: "none" };
}

/** The mean line: the mean of the stored result in the phase `done`, otherwise empty (G1-NBP-007). */
function meanLineOf(context: MachineContext): NibpMeanLine | undefined {
  const { nibp } = context;
  return nibp.phase === "done" && nibp.result !== undefined
    ? { mmHg: nibp.result.mean }
    : undefined;
}

/**
 * The NIBP row (05-nibp.md, "Phases"): the button, the status line, the label, the number, the mean
 * line and the bar of the phase; with the cuff detached and no measurement running the button is
 * disabled and the status reads `Attach the cuff` (G1-NBP-014).
 *
 * @param context - The context of the machine.
 * @returns What the row shows.
 */
export function nibpViewOf(context: MachineContext): NibpView {
  const { nibp } = context;
  const running = isMeasuring(nibp);
  const cuff = cuffAttachedIn(context);
  return {
    statusKind: running || cuff ? STATUS_OF_PHASE[nibp.phase] : "noCuff",
    buttonKind: running ? "cancel" : "start",
    buttonEnabled: running || cuff,
    labelKind: running ? "cuff" : "value",
    reading: nibpReadingOf(context),
    mean: meanLineOf(context),
    barMmHg: running ? nibp.cuffMmHg : 0,
  };
}

/**
 * The status line of the defibrillation block: the first that applies of `Attach the pads`, the
 * charging text, the notice `No QRS`, the last message and `Ready`; empty while a charge is
 * held with no notice (G1-DEF-011).
 */
function defibrillationStatusOf(state: DefibrillationState, pads: boolean): DefibrillationStatus {
  if (!pads) {
    return { kind: "noPads" };
  }
  if (state.phase === "charging") {
    return { kind: "charging", percent: state.chargePercent };
  }
  if (state.noQrs) {
    return { kind: "noQrs" };
  }
  if (state.message !== undefined) {
    return state.message;
  }
  return { kind: state.phase === "charged" ? "empty" : "ready" };
}

/**
 * The defibrillation block in its phase: the controls enabled as the table of
 * `06-defibrillation.md` says, the status line of G1-DEF-011, `Disarm` in the place of `Charge` while
 * a charge is held (G1-DEF-007) and the charge bar (G1-SCR-019). Before the first snapshot the pads
 * are not attached (G1-PLT-002).
 *
 * @param context - The context of the machine.
 * @returns What the block shows.
 */
export function defibrillationViewOf(context: MachineContext): DefibrillationView {
  const pads = padsAttachedIn(context);
  const { defibrillation } = context;
  const { phase } = defibrillation;
  return {
    status: defibrillationStatusOf(defibrillation, pads),
    chargeKind: phase === "charged" ? "disarm" : "charge",
    chargeEnabled: phase === "charged" || (phase === "idle" && pads),
    shockEnabled: phase === "charged",
    energyEnabled: phase === "idle",
    chargePercent: defibrillation.chargePercent,
    energyJ: defibrillation.energyJ,
    syncOn: defibrillation.sync,
  };
}

/** The state text of the pacing block: running, the missing pads or off (G1-PAC-001). */
function pacingStatusOf(on: boolean, pads: boolean): PacingStatusKind {
  if (on) {
    return "running";
  }
  return pads ? "off" : "noPads";
}

/**
 * The pacing block: the set values, whether pacing runs and whether it can start (G1-PWR-004,
 * G1-PAC-001, G1-PAC-005). Before the first snapshot the pads are not attached (G1-PLT-002).
 *
 * @param context - The context of the machine.
 * @returns What the block shows.
 */
export function pacingViewOf(context: MachineContext): PacingView {
  const { on, rateBpm, currentMa } = context.pacing;
  const pads = padsAttachedIn(context);
  return {
    on,
    status: pacingStatusOf(on, pads),
    buttonEnabled: on || pads,
    rateBpm,
    currentMa,
  };
}

/**
 * The status the device reports to the server (G1-PLT-030, G1-PLT-031): powered from the start, the
 * profile id of G1-SET-004, and the fields of the blocks.
 *
 * @param context - The context of the machine.
 * @returns The status.
 */
export function statusOf(context: MachineContext): MonitorG1Status {
  return {
    powered: true,
    setupProfileId: context.setupProfileId,
    selectedEnergyJ: context.defibrillation.energyJ,
    shockCount: context.defibrillation.shockCount,
    sync: { on: context.defibrillation.sync },
    pacer: {
      on: context.pacing.on,
      rateBpm: context.pacing.rateBpm,
      currentMa: context.pacing.currentMa,
      mode: PACING_MODE,
      paused: false,
    },
    nibp: { measuring: isMeasuring(context.nibp) },
  };
}
