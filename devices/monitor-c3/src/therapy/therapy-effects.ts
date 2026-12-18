import type { DecisionOverride } from "@openresus/device-sdk/shock-advisory";
import type { MonitorC3SetupProfile, PatientSnapshot } from "@openresus/protocol";

import type { VoiceId } from "../sound/voice-files.js";
import type { SyncMode } from "../sync/sync-model.js";
import type { TherapyState } from "./therapy-model.js";

/** A timer of the region `therapy`, by name (13-statechart, "Timers"). */
export type TherapyTimerName =
  | "manualEntry"
  | "charge"
  | "readyTimeout"
  | "shockHold"
  | "syncWindow"
  | "syncDelay"
  | "shockAbort"
  | "instrMsg"
  | "metResume"
  | "cprSecond"
  | "modeSecond"
  | "autoWarning"
  | "block"
  | "chargeDelay"
  | "preShock"
  | "preShockTock"
  | "deliverPrompt"
  | "internalDischarge"
  | "note"
  | "aedCurves"
  | "aedPanel";

/** The timers of the region `therapy`: the machine cancels them with the mission (C3-PWR-027). */
export const THERAPY_TIMER_NAMES: readonly TherapyTimerName[] = [
  "manualEntry",
  "charge",
  "readyTimeout",
  "shockHold",
  "syncWindow",
  "syncDelay",
  "shockAbort",
  "instrMsg",
  "metResume",
  "cprSecond",
  "modeSecond",
  "autoWarning",
  "block",
  "chargeDelay",
  "preShock",
  "preShockTock",
  "deliverPrompt",
  "internalDischarge",
  "note",
  "aedCurves",
  "aedPanel",
];

/** A timer starts, or restarts when it runs (`delayMs`), or stops (`undefined`). */
export interface TherapyTimerEffect {
  readonly kind: "timer";
  readonly name: TherapyTimerName;
  readonly delayMs: number | undefined;
}

/** The events without data the region raises for other regions (`raise:`): the metronome and the notice (13-statechart). */
export type TherapyRaisedType =
  "manual.entered" | "metronome.pause" | "metronome.resume" | "metronome.stop" | "notice.show";

/** The region raises an event for another region. */
export interface TherapyRaiseEffect {
  readonly kind: "raise";
  readonly event: TherapyRaisedType;
}

/** The CPR timer reached a whole multiple k of the CPR interval: `raise:cpr.intervalReached { k }` (CT04). */
export interface TherapyIntervalEffect {
  readonly kind: "interval";
  readonly k: number;
}

/** The tones of the defibrillation modes: charging and ready (C3-MAN-030, C3-MAN-031) and the compression tones of the preShock CPR (C3-AED-062). */
export type TherapyTone = "tone-ready" | "tone-charging" | "tone-metronome";

/** A tone starts (`tone:`) or stops (`tone-stop:`). */
export interface TherapyToneEffect {
  readonly kind: "tone";
  readonly id: TherapyTone;
  readonly on: boolean;
}

/** A voice prompt is asked for, now or after a delay: the reminder "Assess heart rhythm." (MA25) and the prompts of AED mode (C3-SND-011, C3-AED-086). */
export interface TherapyVoiceEffect {
  readonly kind: "voice";
  readonly id: VoiceId;
  readonly delayMs: number;
}

/** The prompts that wait for their time are dropped because the state they described has changed (C3-AED-086, OQ-802). */
export interface TherapyVoiceDropEffect {
  readonly kind: "voiceDrop";
}

/** A new analysis begins: `send:analysisStarted` (AE11, AE12, AE34, C3-AED-081). */
export interface TherapyAnalysisStartedEffect {
  readonly kind: "analysisStarted";
}

/** The analysis reached a decision: `send:analysisDecided`; the one-shot override of the instructor is used up (AE15 to AE18, C3-AED-082, C3-AED-085). */
export interface TherapyAnalysisDecidedEffect {
  readonly kind: "analysisDecided";
  readonly decision: "shock" | "noShock";
}

/** A shock is delivered: `send:defibrillate` (MA20, C3-MAN-064). */
export interface TherapyShockEffect {
  readonly kind: "shock";
  readonly energyJ: number;
  /** `true` only when the shock was released on a detected QRS (C3-SYN-012). */
  readonly synchronized: boolean;
  readonly shockNumber: number;
}

/** The device writes a line into the event log: `log:<text>`. */
export interface TherapyLogEffect {
  readonly kind: "log";
  readonly text: string;
}

/** The device sends `syncChanged` for the stored mode: at the first entry of manual mode in a mission (SY17, OQ-713). */
export interface TherapySyncEffect {
  readonly kind: "sync";
  readonly mode: SyncMode;
}

/** What a step of the region asks of the machine besides the new state. */
export type TherapyEffect =
  | TherapyTimerEffect
  | TherapyRaiseEffect
  | TherapyIntervalEffect
  | TherapyToneEffect
  | TherapyVoiceEffect
  | TherapyVoiceDropEffect
  | TherapyAnalysisStartedEffect
  | TherapyAnalysisDecidedEffect
  | TherapyShockEffect
  | TherapySyncEffect
  | TherapyLogEffect;

/** What a step looks at besides the state of the region and the event. */
export interface TherapyInput {
  /** The clock time. */
  readonly nowMs: number;
  /** The setup profile in force. */
  readonly setup: MonitorC3SetupProfile;
  /** The pads are plugged into the device (instructor condition "therapy cable", `cableConnected`). */
  readonly cableConnected: boolean;
  /** The pads are on the patient (`attachments.pads`). */
  readonly padsOn: boolean;
  /** The therapy module battery is low and mains is off (`defibBatteryLow`, C3-MAN-036). */
  readonly batteryLow: boolean;
  /** A menu of the region `ui` is open and holds the jog dial (Jog-dial routing, order 2). */
  readonly menuOpen: boolean;
  /** The stored sync mode (08-sync, region `sync`). */
  readonly syncMode: SyncMode;
  /** Channel 1 has a valid ECG, so a QRS is detected for the synchronisation (C3-SYN-008, `ch1EcgValid`). */
  readonly ecgValid: boolean;
  /** The latest patient snapshot: its rhythm is classified at the end of each block of the analysis (C3-AED-037). */
  readonly patient: PatientSnapshot | undefined;
  /** What the instructor lets the next analysis decide (C3-AED-085); `auto` leaves it to the rhythm. */
  readonly decisionOverride: DecisionOverride;
}

/** The result of a step: the new state and the effects, in order. */
export interface TherapyStep {
  readonly state: TherapyState;
  readonly effects: readonly TherapyEffect[];
}

/**
 * Starts a timer.
 *
 * @param name - The timer.
 * @param delayMs - The delay in milliseconds.
 * @returns The effect.
 */
export function startTherapyTimer(name: TherapyTimerName, delayMs: number): TherapyTimerEffect {
  return { kind: "timer", name, delayMs };
}

/**
 * Stops a timer.
 *
 * @param name - The timer.
 * @returns The effect.
 */
export function stopTherapyTimer(name: TherapyTimerName): TherapyTimerEffect {
  return { kind: "timer", name, delayMs: undefined };
}
