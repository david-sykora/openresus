import { BEAT_INTERVAL_MS, VENTILATION_PAUSE_MS } from "./metronome-pattern.js";

import type { MetronomePatientSize, MetronomePattern } from "./metronome-pattern.js";

/** A metronome that does not run. */
export interface IdleMetronome {
  readonly running: false;
}

/** A running metronome: its pattern, the beats played in the cycle and the time of the next beat. */
export interface RunningMetronome {
  readonly running: true;
  readonly pattern: MetronomePattern;
  readonly beatsInCycle: number;
  readonly nextBeatAtMs: number;
}

/** The state of the metronome (07, CP). */
export type MetronomeState = IdleMetronome | RunningMetronome;

/** The metronome of a new mission (D3-PWR-090): off. */
export const IDLE_METRONOME: MetronomeState = { running: false };

/** One compression beat: `tone-metronome` at the voice volume (D3-CPR-003, D3-CPR-007). */
export interface BeatEffect {
  readonly kind: "beat";
}

/** `voice-ventilate` is queued at the start of a ventilation pause; no screen text (D3-CPR-005). */
export interface VentilateEffect {
  readonly kind: "ventilate";
}

/** A queued `voice-ventilate` is dropped (D3-CPR-009). */
export interface DropVentilateEffect {
  readonly kind: "dropVentilate";
}

/** `cprMetronome` at the start or the stop (D3-CPR-008, D3-CPR-009). */
export interface ReportEffect {
  readonly kind: "report";
  readonly on: boolean;
  readonly pattern: MetronomePattern | undefined;
  readonly patient: MetronomePatientSize | undefined;
  readonly atMs: number;
}

/** What a step of the metronome asks of the outside, in order. */
export type MetronomeEffect = BeatEffect | VentilateEffect | DropVentilateEffect | ReportEffect;

/** The metronome after a step and the effects of the step. */
export interface MetronomeStep {
  readonly state: MetronomeState;
  readonly effects: readonly MetronomeEffect[];
}

/** What a start request reads (D3-CPR-001, D3-CPR-002, D3-CPR-008). */
export interface MetronomeStartInput {
  /** `cpr.metronome`. */
  readonly enabled: boolean;
  /** `aed.voicePrompts`. */
  readonly prompts: boolean;
  /** The pattern of the category in force (`cpr.modeAdu` or `cpr.modePed`). */
  readonly pattern: MetronomePattern;
  readonly patient: MetronomePatientSize;
}

/**
 * The most beats one call plays. Every beat moves the next one forward, so the loop ends by itself;
 * the bound guards the progress when the clock jumps far ahead (a hidden tab), which skips ahead
 * instead of playing a burst.
 */
export const MAX_BEATS_PER_ADVANCE = 20;

/**
 * A start request (CP01, CP02, D3-CPR-001 to D3-CPR-003, D3-CPR-008): with `cpr.metronome` and the
 * voice prompts on, the pattern of the category is chosen, the first beat sounds now and
 * `cprMetronome { on: true }` is sent; otherwise, or while it runs, nothing happens.
 *
 * @param state - The metronome.
 * @param input - The settings and the category.
 * @param nowMs - The clock time.
 * @returns The step.
 */
export function startMetronome(
  state: MetronomeState,
  input: MetronomeStartInput,
  nowMs: number,
): MetronomeStep {
  if (state.running || !input.enabled || !input.prompts) {
    return { state, effects: [] };
  }
  return {
    state: {
      running: true,
      pattern: input.pattern,
      beatsInCycle: 1,
      nextBeatAtMs: nowMs + BEAT_INTERVAL_MS,
    },
    effects: [
      { kind: "report", on: true, pattern: input.pattern, patient: input.patient, atMs: nowMs },
      { kind: "beat" },
    ],
  };
}

/**
 * The stop (CP06, D3-CPR-009): the request of 06, the knob leaving `aed` and the switch-off. The beats
 * stop at once, a queued `voice-ventilate` is dropped and `cprMetronome { on: false }` is sent.
 *
 * @param state - The metronome.
 * @param nowMs - The clock time.
 * @returns The step; nothing when it does not run.
 */
export function stopMetronome(state: MetronomeState, nowMs: number): MetronomeStep {
  if (!state.running) {
    return { state, effects: [] };
  }
  return {
    state: IDLE_METRONOME,
    effects: [
      { kind: "dropVentilate" },
      { kind: "report", on: false, pattern: undefined, patient: undefined, atMs: nowMs },
    ],
  };
}

/** A running metronome after a beat and the effects of the beat. */
interface BeatResult {
  readonly state: RunningMetronome;
  readonly effects: readonly MetronomeEffect[];
}

/**
 * The beat due at `beatAtMs` and the next one (CP03 to CP05, D3-CPR-004, D3-CPR-006). The last beat
 * of a `30:2` or `15:2` cycle queues `voice-ventilate`; the next beat then comes after the pause of
 * the ratio (8.6 s or 4.545 s) and is the first of the next cycle.
 */
function playBeat(state: RunningMetronome, beatAtMs: number): BeatResult {
  const { pattern } = state;
  const beatInCycle = state.beatsInCycle + 1;
  if (pattern.kind === "ratio" && beatInCycle === pattern.compressions) {
    return {
      state: {
        ...state,
        beatsInCycle: 0,
        nextBeatAtMs: beatAtMs + VENTILATION_PAUSE_MS[pattern.ratio],
      },
      effects: [{ kind: "beat" }, { kind: "ventilate" }],
    };
  }
  return {
    state: { ...state, beatsInCycle: beatInCycle, nextBeatAtMs: beatAtMs + BEAT_INTERVAL_MS },
    effects: [{ kind: "beat" }],
  };
}

/**
 * Plays the beats that are due (CP03 to CP05): each beat at its own time. After the last beat of a
 * `30:2` or `15:2` cycle `voice-ventilate` is queued and the next beat sounds after the pause of
 * the ratio (8.6 s or 4.545 s); `Compression only` has no pause.
 *
 * @param state - The metronome.
 * @param nowMs - The clock time.
 * @returns The step.
 */
export function advanceMetronome(state: MetronomeState, nowMs: number): MetronomeStep {
  if (!state.running) {
    return { state, effects: [] };
  }
  let current: RunningMetronome = state;
  const effects: MetronomeEffect[] = [];
  for (let count = 0; count < MAX_BEATS_PER_ADVANCE && current.nextBeatAtMs <= nowMs; count += 1) {
    const step = playBeat(current, current.nextBeatAtMs);
    effects.push(...step.effects);
    current = step.state;
  }
  if (current.nextBeatAtMs <= nowMs) {
    current = { ...current, nextBeatAtMs: nowMs + BEAT_INTERVAL_MS };
  }
  return { state: current, effects };
}

/**
 * The time of the next beat.
 *
 * @param state - The metronome.
 * @returns A clock time, or `undefined` while it does not run.
 */
export function metronomeDeadline(state: MetronomeState): number | undefined {
  return state.running ? state.nextBeatAtMs : undefined;
}
