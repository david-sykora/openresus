import type { DefibTarget, PacerReport, PacerState } from "./pacer-model.js";

/** A timer of the region `pacer`, by name (13-statechart, "Timers"). */
export type PacerTimerName =
  "pacerPulse" | "pacerSelect" | "pacerPrompt" | "fixPrompt" | "pacerNote";

/** The timers of the region `pacer`: the machine cancels them with the mission (C3-PWR-027). */
export const PACER_TIMER_NAMES: readonly PacerTimerName[] = [
  "pacerPulse",
  "pacerSelect",
  "pacerPrompt",
  "fixPrompt",
  "pacerNote",
];

/** A timer starts, or restarts when it runs (`delayMs`), or stops (`undefined`). */
export interface PacerTimerEffect {
  readonly kind: "timer";
  readonly name: PacerTimerName;
  readonly delayMs: number | undefined;
}

/** The device writes a line into the event log: `log:<text>` (C3-PAC-075). */
export interface PacerLogEffect {
  readonly kind: "log";
  readonly text: string;
}

/** The device reports to the server: `send:pacingChanged` (C3-PAC-096). */
export interface PacerSendEffect {
  readonly kind: "send";
  readonly report: PacerReport;
}

/** The pacer became active or inactive: `raise:pacer.start` or `raise:pacer.stop` for the ECG region (EC26, PA06, PA15). */
export interface PacerRaiseEffect {
  readonly kind: "raise";
  readonly event: "pacer.start" | "pacer.stop";
}

/** `Switch off pacer?` was confirmed: `raise:pacer.defibConfirmed { target }` for the region `mode` (PA37, OM13). */
export interface PacerDefibEffect {
  readonly kind: "defibConfirmed";
  readonly target: DefibTarget;
}

/** The prompt closed and the key that closed it is handled again (13-statechart "Input routing", PA52). */
export interface PacerReraiseEffect {
  readonly kind: "reraise";
}

/** What a step of the region asks of the machine besides the new state. */
export type PacerEffect =
  | PacerTimerEffect
  | PacerLogEffect
  | PacerSendEffect
  | PacerRaiseEffect
  | PacerDefibEffect
  | PacerReraiseEffect;

/** What a step looks at besides the state of the region and the event. */
export interface PacerInput {
  readonly nowMs: number;
  /** The pads are plugged into the device (`cableConnected`, MD-11). */
  readonly cableConnected: boolean;
  /** The pads are on the patient (`padsOn`). */
  readonly padsOn: boolean;
  /** Lead II of the 4-pole cable is valid (`leadIIValid`, C3-PAC-032, OQ-744). */
  readonly leadIiValid: boolean;
  /** The displayed HR; `undefined` shows the no-value bars (`hrNumeric`). */
  readonly hr: number | undefined;
  /** The snapshot flag `pacingCaptured` of the patient (C3-PAC-038). */
  readonly captured: boolean;
}

/** The result of a step: the new state and the effects, in order. */
export interface PacerStep {
  readonly state: PacerState;
  readonly effects: readonly PacerEffect[];
}
