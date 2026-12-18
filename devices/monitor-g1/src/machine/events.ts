import type { NibpFailureKind, PatientSnapshot, SetupProfileId } from "@openresus/protocol";

import type { EcgSource } from "./ecg-source.js";

/** The runtime hands the machine a new patient snapshot (G1-PLT-001). */
export interface PatientUpdatedEvent {
  readonly type: "patient.updated";
  readonly snapshot: PatientSnapshot;
}

/** The server applied a setup profile (G1-SET-004). */
export interface SetupAppliedEvent {
  readonly type: "setup.applied";
  readonly profileId: SetupProfileId;
}

/** A lead button was pressed (G1-ECG-002). */
export interface LeadSelectEvent {
  readonly type: "lead.select";
  readonly source: EcgSource;
}

/** The NIBP button was pressed: starts a measurement or cancels the running one (G1-NBP-001). */
export interface NibpPressEvent {
  readonly type: "nibp.press";
}

/** The server armed the failure of the next measurement, or cleared it with `null` (G1-PLT-041). */
export interface NibpArmEvent {
  readonly type: "nibp.arm";
  readonly kind: NibpFailureKind | null;
}

/** The instructor fails the running measurement at once; ignored while none runs (G1-PLT-041). */
export interface NibpFailNowEvent {
  readonly type: "nibp.failNow";
  readonly kind: NibpFailureKind;
}

/** The SYNC toggle was pressed (G1-SYN-001). */
export interface SyncToggleEvent {
  readonly type: "sync.toggle";
}

/** A button of the energy stepper was pressed (G1-DEF-001). */
export interface EnergyStepEvent {
  readonly type: "energy.step";
  readonly direction: "down" | "up";
}

/** `Charge` or `Disarm` was pressed (G1-DEF-004, G1-DEF-009). */
export interface ChargePressEvent {
  readonly type: "charge.press";
}

/** `SHOCK` was pressed (G1-DEF-010, G1-SYN-005). */
export interface ShockPressEvent {
  readonly type: "shock.press";
}

/** A button of the rate stepper of the pacing block was pressed (G1-PAC-002). */
export interface RateStepEvent {
  readonly type: "pacing.rateStep";
  readonly direction: "down" | "up";
}

/** A button of the current stepper of the pacing block was pressed (G1-PAC-003). */
export interface CurrentStepEvent {
  readonly type: "pacing.currentStep";
  readonly direction: "down" | "up";
}

/** The start and stop button of the pacing block was pressed (G1-PAC-005). */
export interface PacingPressEvent {
  readonly type: "pacing.press";
}

/**
 * Every event the MonitorG1 machine accepts. The presses of the controls are sent by the view; each
 * area of the machine handles its own (the lead buttons, the NIBP button, the defibrillation block and
 * the pacing block).
 */
export type MonitorG1Event =
  | PatientUpdatedEvent
  | SetupAppliedEvent
  | LeadSelectEvent
  | NibpPressEvent
  | NibpArmEvent
  | NibpFailNowEvent
  | SyncToggleEvent
  | EnergyStepEvent
  | ChargePressEvent
  | ShockPressEvent
  | RateStepEvent
  | CurrentStepEvent
  | PacingPressEvent;
