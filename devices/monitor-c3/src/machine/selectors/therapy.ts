import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../../lookup.js";
import { MODE_TEXT_KEYS } from "../../metronome/metronome-menu.js";
import { filledBoxOf } from "../../sync/sync-model.js";
import { ownsJog } from "../../therapy/aed-energy.js";
import { chargeFraction } from "../../therapy/charge-time.js";
import { isReadyPhase } from "../../therapy/therapy-model.js";
import { drawnModeOf, isPanelDrawn } from "../menu-view.js";

import type { MachineContext } from "../context.js";
import type { MachineSnapshot } from "../snapshot.js";

/** The impedance class the panel fills: `OK` with the pads on the patient, `HIGH` with the pads plugged in but off the patient, none without pads plugged in (C3-MAN-010). `LOW` has no trigger (OQ-660). */
export type ImpedanceClass = "none" | "ok" | "high";

/** The pie chart of the CPR cycle (C3-MAN-012, C3-AED-017). */
export interface PieDisplay {
  /** The CPR timer has been started: before that only the outline is drawn (OQ-697). */
  readonly started: boolean;
  /** The elapsed share of the CPR interval, from 0 (radius line only) to 1 (full disc). */
  readonly fraction: number;
}

/** The sync boxes under the metronome line (C3-MAN-008, C3-SYN-006). */
export interface SyncIndicatorDisplay {
  /** Which box is filled. */
  readonly filled: "async" | "sync" | "none";
  /** The caption `Auto Sync.` under both boxes. */
  readonly autoCaption: boolean;
}

/** The steps of the analysis progress bar (C3-AED-019): twelfths. */
export const PROGRESS_STEPS = 12;

/** The progress bar shows two twelfths 0.2 s after `t0` and one more with every second (C3-AED-019). */
const PROGRESS_FIRST_STEP_MS = 200;
const PROGRESS_FIRST_STEPS = 2;
const PROGRESS_STEP_MS = 1000;

/** What the screen draws of the therapy panel, manual and AED variant (C3-MAN-005 to C3-MAN-014, C3-AED-011 to C3-AED-025). */
export interface TherapyDisplay {
  /** The variant: `Manual` with the sync boxes, or `AED` with the progress bar and `Auto Analyse` (C3-AED-012). */
  readonly variant: "manual" | "aed";
  /** The energy in joules (C3-MAN-009, C3-AED-014); `0` in AED mode without the therapy cable, which is display only. */
  readonly energyJ: number;
  /** The energy box is highlighted while the jog dial is assigned to the energy. */
  readonly energyHighlighted: boolean;
  readonly impedance: ImpedanceClass;
  /** How far the charge bar has filled, from 0 (empty) to 1 (full). */
  readonly chargeFraction: number;
  /** The pie chart; `undefined` when `CPR cycle` is off in the setup (C3-SET-105). */
  readonly pie: PieDisplay | undefined;
  /** The mode clock in seconds (C3-MAN-049). */
  readonly modeClockS: number;
  /** The delivered shocks of the mission (C3-MAN-045). */
  readonly shockCount: number;
  /** The CPR timer in seconds (C3-MAN-046). */
  readonly cprS: number;
  /** The sync boxes; `undefined` in AED mode, which has none (C3-SYN-016). */
  readonly sync: SyncIndicatorDisplay | undefined;
  /** The label `Auto Analyse` follows `AED` while Autostart is enabled (C3-AED-012, OQ-664). */
  readonly autoAnalyse: boolean;
  /** How many twelfths of the analysis progress bar are filled; `undefined` outside the analysis (C3-AED-019). */
  readonly progressSteps: number | undefined;
  /** The metronome line reads `Metronome: preShock CPR` (C3-AED-013, C3-AED-047). */
  readonly preShockLine: boolean;
  /** The catalogue text of the mode the metronome line names, `Metronome: <mode>`; `undefined` while the metronome is off, which reads `Metronome: off` (C3-MAN-007). */
  readonly metronomeModeKey: TranslationKey | undefined;
}

function metronomeModeKeyOf(context: MachineContext): TranslationKey | undefined {
  const { mode } = context.metronome;
  return mode === undefined ? undefined : entryOf(MODE_TEXT_KEYS, mode);
}

function impedanceOf(context: MachineContext): ImpedanceClass {
  if (!context.therapyCableConnected) {
    return "none";
  }
  return context.patient?.attachments.pads === true ? "ok" : "high";
}

function chargeOf(context: MachineContext, nowMs: number): number {
  const { phase, charge, aed } = context.therapy;
  if (aed !== undefined) {
    if (aed.charge === "charging" && aed.chargeRun !== undefined) {
      return chargeFraction(aed.chargeRun.startedAtMs, aed.chargeRun.durationMs, nowMs);
    }
    return aed.charge === "charged" ? 1 : 0;
  }
  if (phase === "charging" && charge !== undefined) {
    return chargeFraction(charge.startedAtMs, charge.durationMs, nowMs);
  }
  return isReadyPhase(phase) ? 1 : 0;
}

/**
 * The analysis progress bar (C3-AED-019): from the start of an analysis to its decision, two
 * twelfths at `t0` + 0.2 s and one more each second, full from `t0` + 10.2 s.
 */
function progressOf(context: MachineContext, nowMs: number): number | undefined {
  const { aed } = context.therapy;
  if (aed?.phase !== "analysing" || aed.t0Ms === undefined) {
    return undefined;
  }
  const elapsedMs = nowMs - aed.t0Ms;
  if (elapsedMs < PROGRESS_FIRST_STEP_MS) {
    return 0;
  }
  const steps =
    PROGRESS_FIRST_STEPS + Math.floor((elapsedMs - PROGRESS_FIRST_STEP_MS) / PROGRESS_STEP_MS);
  return Math.min(PROGRESS_STEPS, steps);
}

function pieOf(context: MachineContext): PieDisplay | undefined {
  const { metronome } = context.setup;
  if (!metronome.cprCycleShown) {
    return undefined;
  }
  const { cpr } = context.therapy;
  const intervalS = metronome.cprIntervalMin * 60;
  return { started: cpr.running, fraction: Math.min(1, cpr.seconds / intervalS) };
}

/**
 * The sync indicator (C3-SYN-006, OQ-708): the filled box follows the stored mode, the ECG of curve
 * field 1 and the age of the latest QRS; the caption `Auto Sync.` shows in Auto Sync mode only.
 */
function syncOf(context: MachineContext, nowMs: number): SyncIndicatorDisplay {
  const { sync } = context;
  return {
    filled: filledBoxOf(sync, context.monitoring.ecg.upperValid, nowMs),
    autoCaption: sync.mode === "autoSync",
  };
}

/** The fields the two variants share. */
function commonDisplayOf(context: MachineContext, nowMs: number): TherapyDisplay {
  const { therapy } = context;
  return {
    variant: "manual",
    energyJ: 0,
    energyHighlighted: false,
    impedance: impedanceOf(context),
    chargeFraction: chargeOf(context, nowMs),
    pie: pieOf(context),
    modeClockS: therapy.modeClockS ?? 0,
    shockCount: therapy.shockCount,
    cprS: therapy.cpr.seconds,
    sync: undefined,
    autoAnalyse: false,
    progressSteps: undefined,
    preShockLine: false,
    metronomeModeKey: metronomeModeKeyOf(context),
  };
}

/** The AED variant of the panel (C3-AED-012 to C3-AED-019): the AED energy, `0 J` without the therapy cable (C3-AED-026). */
function aedDisplayOf(context: MachineContext, nowMs: number): TherapyDisplay | undefined {
  const { aed, aedEnergyJ } = context.therapy;
  if (aed === undefined || aedEnergyJ === undefined) {
    return undefined;
  }
  return {
    ...commonDisplayOf(context, nowMs),
    variant: "aed",
    energyJ: context.therapyCableConnected ? aedEnergyJ : 0,
    energyHighlighted: ownsJog(
      aed,
      context.therapyCableConnected,
      context.setup.defib.aedEnergyLocked,
    ),
    autoAnalyse: context.setup.defib.aedAnalysisAutostart,
    progressSteps: progressOf(context, nowMs),
    preShockLine: aed.phase === "preShock" && aed.preShock === "cpr",
  };
}

/** The manual variant of the panel (C3-MAN-005 to C3-MAN-014). */
function manualDisplayOf(context: MachineContext, nowMs: number): TherapyDisplay | undefined {
  const { therapy } = context;
  if (therapy.energyJ === undefined) {
    return undefined;
  }
  return {
    ...commonDisplayOf(context, nowMs),
    energyJ: therapy.energyJ,
    energyHighlighted: therapy.jogOnEnergy,
    sync: syncOf(context, nowMs),
  };
}

/**
 * What the screen draws of the therapy panel, as a function of the machine state and the clock:
 * `undefined` while another screen is on display (another mode, or the 1.5 s in which the previous
 * screen stays before the manual panel, C3-MAN-004).
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time, for the charge bar, the progress bar and the age of the latest QRS.
 * @returns The display, or `undefined` when no panel is drawn.
 */
export function therapyDisplayOf(
  snapshot: MachineSnapshot,
  nowMs: number,
): TherapyDisplay | undefined {
  const { context } = snapshot;
  switch (drawnModeOf(context)) {
    case "aed":
      return isPanelDrawn(context) ? aedDisplayOf(context, nowMs) : undefined;
    case "manual":
      return manualDisplayOf(context, nowMs);
    case "monitoring":
    case "pacer":
      return undefined;
  }
}
