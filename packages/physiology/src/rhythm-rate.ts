import { MAX_RATE_BPM } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import { sessionTimeNow, toSessionTime } from "./context.js";
import { createRhythm } from "./rhythm.js";
import { evaluateVital, retarget, steadyTarget } from "./vital-target.js";

import type { RhythmDefinition } from "./catalogue.js";
import type { PatientContext } from "./context.js";
import type { PatientState } from "./patient-state.js";
import type { TransitionSpec } from "./vital-target.js";

/** Lowest rhythm rate in beats per minute that a rhythm rate following the heart rate takes (RP-06). */
export const MIN_FOLLOWED_RATE_BPM = 1;

/** Shortest time in milliseconds between two steps of a moving rhythm rate. */
export const RATE_STEP_MS = 1000;

/**
 * Whether the rate of a rhythm follows the heart rate: a perfusing rhythm with a rate range. The
 * range only marks such a rhythm; it does not bound the followed rate (RP-06).
 *
 * @param definition - The catalogue entry, or `undefined` when unknown.
 * @returns `true` when the rate follows the heart rate.
 */
export function followsHeartRate(definition: RhythmDefinition | undefined): boolean {
  return definition?.category === "perfusing" && definition.rateRange !== null;
}

/**
 * A heart rate as a rhythm rate: rounded to whole beats per minute and held inside the bounds of the
 * protocol (1 to 300), not inside the rate range of the rhythm (RP-06).
 *
 * @param hr - Heart rate in beats per minute.
 * @returns The rate.
 */
export function followedRate(hr: number): number {
  return Math.min(Math.max(Math.round(hr), MIN_FOLLOWED_RATE_BPM), MAX_RATE_BPM);
}

/**
 * The rhythm at a new rate that carries on the beat grid of the old one: the
 * new grid starts on the last beat of the old grid at or before `atMs`, so the
 * next beat follows one new beat interval later and the drawn rate changes
 * without a jump in the beat phase. Seed, amplitude and identity stay.
 *
 * @param definition - The catalogue entry of the rhythm.
 * @param rhythm - The current rhythm (with a rate).
 * @param rateBpm - The new rate in beats per minute.
 * @param atMs - Session time of the change, in milliseconds.
 * @returns The rhythm at the new rate.
 */
export function reanchorRhythm(
  definition: RhythmDefinition,
  rhythm: PatientRhythm,
  rateBpm: number,
  atMs: number,
): PatientRhythm {
  const periodMs = rhythm.rateBpm === null || rhythm.rateBpm <= 0 ? 0 : 60_000 / rhythm.rateBpm;
  const beats = periodMs > 0 ? Math.max(0, Math.floor((atMs - rhythm.startedAtMs) / periodMs)) : 0;
  const lastBeatMs = Math.round(rhythm.startedAtMs + beats * periodMs);
  return createRhythm(
    definition,
    { rateBpm, amplitudeMv: rhythm.amplitudeMv },
    rhythm.seed,
    toSessionTime(Math.min(lastBeatMs, atMs)),
  );
}

/**
 * Makes the rhythm rate follow a heart rate that the instructor set. The rate
 * moves from its current value to the heart rate rounded to whole bpm
 * over the same transition; a transition of 0 changes it at once. A heart rate outside the
 * rhythm's rate range is followed too; only the bounds of the protocol hold (RP-06). A rhythm
 * whose rate does not follow the heart rate is not touched.
 *
 * @param state - The state with the new heart rate target already in place.
 * @param hr - The heart rate the instructor set, in beats per minute.
 * @param transition - The transition of the heart rate.
 * @param definition - The catalogue entry of the state's rhythm, or `undefined` when unknown.
 * @returns The state with a moving rate, or the state itself.
 */
export function followHeartRate(
  state: PatientState,
  hr: number,
  transition: TransitionSpec,
  definition: RhythmDefinition | undefined,
): PatientState {
  const { rateBpm } = state.rhythm;
  if (definition === undefined || !followsHeartRate(definition) || rateBpm === null) {
    return state;
  }
  const to = followedRate(hr);
  if (transition.durationMs === 0) {
    const rhythm =
      to === rateBpm
        ? state.rhythm
        : reanchorRhythm(definition, state.rhythm, to, transition.startMs);
    return { ...state, rhythm, rateFollow: null };
  }
  const current = state.rateFollow?.target ?? steadyTarget(rateBpm, transition.startMs);
  return {
    ...state,
    rateFollow: {
      target: retarget(current, to, transition),
      syncedAtMs: transition.startMs,
    },
  };
}

/**
 * Moves a rhythm rate that is following the heart rate. At most once per
 * {@link RATE_STEP_MS} (and at the end of the transition) the rhythm is
 * re-anchored at the whole-bpm rate the trend has reached. Call this before
 * taking a snapshot, like `updateRespiration`. A step is a change clients see,
 * so it increases `seq`; finishing a trend whose rate is already reached only
 * clears the bookkeeping.
 *
 * @param state - The current patient state (not changed).
 * @param context - Catalogue, session clock and generator.
 * @returns The state, or itself when nothing changed.
 * @throws {PhysiologyError} `INVALID_TIME` for a clock that is not at a session time.
 */
export function updateRhythmRate(state: PatientState, context: PatientContext): PatientState {
  const { rateFollow } = state;
  if (rateFollow === null) {
    return state;
  }
  const atMs = sessionTimeNow(context);
  const finished = atMs >= rateFollow.target.startMs + rateFollow.target.durationMs;
  if (!finished && atMs - rateFollow.syncedAtMs < RATE_STEP_MS) {
    return state;
  }
  const rateBpm = Math.round(evaluateVital(rateFollow.target, atMs));
  const definition = context.catalogue.rhythm(state.rhythm.id);
  const settled = finished ? null : { target: rateFollow.target, syncedAtMs: atMs };
  if (definition === undefined || rateBpm === state.rhythm.rateBpm) {
    return finished || definition === undefined
      ? { ...state, rateFollow: null }
      : { ...state, rateFollow: settled };
  }
  return {
    ...state,
    rhythm: reanchorRhythm(definition, state.rhythm, rateBpm, atMs),
    rateFollow: settled,
    seq: state.seq + 1,
  };
}
