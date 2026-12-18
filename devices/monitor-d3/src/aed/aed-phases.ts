import {
  ANALYSIS_MS,
  CHARGE_START_MS,
  IMPEDANCE_HIGH_MS,
  METRONOME_START_MS,
  NO_SHOCK_MS,
  SHOCK_DELIVERED_MS,
  SHOCK_VOICE_DELAY_MS,
} from "./aed-model.js";

import type { VoiceId } from "../sound/voice-table.js";
import type { ManualEnergyJ } from "../therapy/energy-list.js";
import type { TherapyEffect } from "../therapy/therapy-effects.js";
import type { AedPhase, AedSettings, AedState } from "./aed-model.js";

/**
 * The entry actions of the AED states (06, "Transitions": `analysis.start`, `cpr.start` and the
 * entry of each state) as pure builders: each returns the new AED state with its timers and the
 * effects of the entry in order. The timers are absolute clock times, so a step that runs late
 * (a clock that jumped) still starts the next state at the time the previous one ended.
 */

/** The new AED state and the effects of entering it. */
export interface PhaseStep {
  readonly aed: AedState;
  readonly effects: readonly TherapyEffect[];
}

/** A state without timers: the base every builder starts from. */
function stateOf(phase: AedPhase, series: number, atMs: number): AedState {
  return {
    phase,
    sinceMs: atMs,
    series,
    endsAtMs: undefined,
    voiceAtMs: undefined,
    metronomeAtMs: undefined,
    deliveredJ: undefined,
    forced: false,
  };
}

/** The voice prompt of a state; the state is its trigger (D3-SND-026). */
function voiceOf(id: VoiceId, phase: AedPhase): TherapyEffect {
  return { kind: "voice", id, trigger: phase };
}

/**
 * The time of the next repeat of a prompt that repeats while its state lasts (D3-AED-023,
 * D3-AED-069); `undefined` with the interval `off`: the prompt plays once.
 *
 * @param settings - The setup group `aed`.
 * @param fromMs - The time of the prompt that just played.
 * @returns The clock time of the repeat.
 */
export function repeatAfter(settings: AedSettings, fromMs: number): number | undefined {
  return settings.voicePromptIntervalS === "off"
    ? undefined
    : fromMs + settings.voicePromptIntervalS * 1000;
}

/**
 * The voice prompt of a waiting or monitoring state, again after each interval (D3-AED-023, D3-AED-069).
 *
 * @param phase - `connectCable`, `applyPads` or `nsaMonitor`.
 * @returns The prompt.
 */
export function repeatedVoiceOf(phase: AedPhase): VoiceId {
  if (phase === "connectCable") {
    return "voice-connect-cable";
  }
  return phase === "applyPads" ? "voice-apply-pads" : "voice-nsa-monitor";
}

/**
 * `aed.connectCable` or `aed.applyPads` (AE02, AE03, AE05, AE07, AE32, AE33, D3-AED-021, D3-AED-022):
 * the prompt plays at the entry and again every voice prompt interval.
 *
 * @param phase - The waiting state.
 * @param settings - The setup group `aed`.
 * @param series - The series count kept.
 * @param atMs - The time of the entry.
 * @returns The state and its voice.
 */
export function waitingStep(
  phase: "connectCable" | "applyPads",
  settings: AedSettings,
  series: number,
  atMs: number,
): PhaseStep {
  return {
    aed: { ...stateOf(phase, series, atMs), voiceAtMs: repeatAfter(settings, atMs) },
    effects: [voiceOf(repeatedVoiceOf(phase), phase)],
  };
}

/**
 * `analysis.start` (D3-AED-030 to D3-AED-032): `analysisStarted`, `voice-analyzing`, the decision
 * 6.0 s later.
 *
 * @param series - The series count kept.
 * @param atMs - The start of the analysis.
 * @returns The state and its effects.
 */
export function analysisStep(series: number, atMs: number): PhaseStep {
  return {
    aed: { ...stateOf("analyzing", series, atMs), endsAtMs: atMs + ANALYSIS_MS },
    effects: [{ kind: "analysisStarted", atMs }, voiceOf("voice-analyzing", "analyzing")],
  };
}

/**
 * `aed.shockAdvised` after a `shock` decision (AE10, D3-AED-040, D3-AED-041, D3-AED-044): the
 * charge starts 2.6 s later; a forced decision keeps the charge against the continued analysis.
 *
 * @param series - The series count kept.
 * @param atMs - The time of the decision.
 * @param forced - The decision came from the forced decision.
 * @returns The state and its effects.
 */
export function shockAdvisedStep(series: number, atMs: number, forced: boolean): PhaseStep {
  return {
    aed: { ...stateOf("shockAdvised", series, atMs), endsAtMs: atMs + CHARGE_START_MS, forced },
    effects: [
      { kind: "analysisDecided", decision: "shock", atMs },
      voiceOf("voice-shock-advised", "shockAdvised"),
    ],
  };
}

/**
 * The state that follows a `noShock` decision by the NSA action (AE11, AE12, D3-AED-065 to
 * D3-AED-069): `aed.noShock` for 2.0 s, or `aed.nsaMonitor`.
 *
 * @param settings - The setup group `aed`.
 * @param series - The series count kept.
 * @param atMs - The time of the decision.
 * @returns The state and its effects.
 */
export function noShockDecisionStep(
  settings: AedSettings,
  series: number,
  atMs: number,
): PhaseStep {
  const decided: TherapyEffect = { kind: "analysisDecided", decision: "noShock", atMs };
  if (settings.nsaAction === "cpr") {
    return {
      aed: { ...stateOf("noShock", series, atMs), endsAtMs: atMs + NO_SHOCK_MS },
      effects: [decided, voiceOf("voice-no-shock", "noShock")],
    };
  }
  return {
    aed: { ...stateOf("nsaMonitor", series, atMs), voiceAtMs: repeatAfter(settings, atMs) },
    effects: [decided, voiceOf("voice-nsa-monitor", "nsaMonitor")],
  };
}

/**
 * `aed.shockDelivered` after a delivered shock (AE20, D3-AED-049, D3-AED-050): 1.2 s, with
 * `voice-shock-delivered` after 0.3 s.
 *
 * @param series - The series count after the shock.
 * @param atMs - The time of the shock.
 * @param energyJ - The energy delivered.
 * @returns The state; the voice is a timer.
 */
export function shockDeliveredStep(
  series: number,
  atMs: number,
  energyJ: ManualEnergyJ,
): PhaseStep {
  return {
    aed: {
      ...stateOf("shockDelivered", series, atMs),
      deliveredJ: energyJ,
      endsAtMs: atMs + SHOCK_DELIVERED_MS,
      voiceAtMs: atMs + SHOCK_VOICE_DELAY_MS,
    },
    effects: [],
  };
}

/**
 * `aed.impedanceHigh` after a refused shock (AE21, D3-AED-053): 3 s with `voice-impedance-high`.
 *
 * @param series - The series count kept.
 * @param atMs - The time of the press.
 * @returns The state and its effects.
 */
export function impedanceHighStep(series: number, atMs: number): PhaseStep {
  return {
    aed: { ...stateOf("impedanceHigh", series, atMs), endsAtMs: atMs + IMPEDANCE_HIGH_MS },
    effects: [voiceOf("voice-impedance-high", "impedanceHigh")],
  };
}

/**
 * `cpr.start` (D3-AED-075 to D3-AED-078, D3-AED-081): the series count is reset, the countdown
 * runs for the CPR time, `voice-paused-cpr` plays, the metronome starts 3.0 s later.
 *
 * @param durationS - `aed.cprTimeS`, or `aed.initialCprTimeS` for the initial CPR.
 * @param atMs - The start of the CPR status.
 * @returns The state and its effects.
 */
export function cprStep(durationS: number, atMs: number): PhaseStep {
  return {
    aed: {
      ...stateOf("cpr", 0, atMs),
      endsAtMs: atMs + durationS * 1000,
      metronomeAtMs: atMs + METRONOME_START_MS,
    },
    effects: [voiceOf("voice-paused-cpr", "cpr")],
  };
}
