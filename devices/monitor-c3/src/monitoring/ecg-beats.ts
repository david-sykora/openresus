import { startTimerEffect } from "./channel-effects.js";
import { HR_FIRST_MS, HR_NO_BEAT_MS, heartRateOf, withBeat } from "./heart-rate.js";
import { dynamicPitchOf } from "./qrs-tone.js";

import type { Volume } from "../sound/gain.js";
import type { ChannelEffect } from "./channel-effects.js";
import type { EcgChannel, HrState } from "./channel-state.js";
import type { EcgInput, EcgStep } from "./ecg-channel.js";

/** The heart symbol is drawn this long at each QRS (C3-ECG-007, OQ-580). */
export const HEART_FLASH_MS = 200;

/** A QRS marker leaves the list after this long; the sweep has erased it by then (C3-ECG-008). */
const MARKS_KEPT_MS = 20_000;

/** What a QRS needs to know besides the ECG channel. */
export interface QrsInput extends EcgInput {
  /** The applied volume of the QRS softkey (C3-ECG-023). */
  readonly qrsVolume: Volume;
  /** The CPR metronome is not running (C3-ECG-034). */
  readonly toneAllowed: boolean;
  /** The QRS markers are shown: `ecg.qrsMarker`, or manual mode with the sync mode `Sync` or `Auto Sync` (C3-ECG-008). */
  readonly markersOn: boolean;
  /** The displayed SpO2, for the pitch of the `Dynamic` tone (C3-ECG-022). */
  readonly spo2: number | undefined;
}

/** One interval needs two QRS complexes (OQ-593). */
const MIN_BEATS_FOR_HR = 2;

function hrStateAfterBeat(state: HrState): HrState {
  return state === "none" ? "pending" : state;
}

function toneOf(input: QrsInput): readonly ChannelEffect[] {
  if (input.qrsVolume === "off" || !input.toneAllowed) {
    return [];
  }
  const pitchHz =
    input.setup.qrsPulseTone.dynamic && input.spo2 !== undefined
      ? dynamicPitchOf(input.spo2)
      : undefined;
  return [{ kind: "tone", ...(pitchHz === undefined ? {} : { pitchHz }) }];
}

/**
 * A QRS of the server rhythm on a valid upper lead: the heart symbol for 200 ms, a marker under the
 * complex, one QRS tone, the interval into the HR and the 3.3 s without a beat start again
 * (EC15, C3-ECG-007, C3-ECG-008, C3-ECG-017, C3-ECG-022). A QRS without a valid upper lead does
 * nothing.
 *
 * @param state - The ECG channel.
 * @param input - What the QRS needs.
 * @param atMs - The time of the QRS onset.
 * @param qrsMs - The duration of the QRS; the marker stands at its centre (C3-ECG-008).
 * @returns The new state and its effects.
 */
export function onQrs(state: EcgChannel, input: QrsInput, atMs: number, qrsMs = 0): EcgStep {
  if (!state.upperValid) {
    return { state, effects: [] };
  }
  const beats = withBeat(state.beats, atMs);
  const hrState = hrStateAfterBeat(state.hrState);
  const pending = state.hrState === "none";
  const marks = state.marks.filter((mark) => input.nowMs - mark < MARKS_KEPT_MS);
  return {
    state: {
      ...state,
      beats,
      hrState,
      hr: hrState === "value" ? heartRateOf(beats) : undefined,
      heart: "ecg",
      marks: input.markersOn ? [...marks, atMs + qrsMs / 2] : marks,
    },
    effects: [
      startTimerEffect("heartFlash", HEART_FLASH_MS),
      startTimerEffect("hrNoBeat", HR_NO_BEAT_MS),
      ...(pending ? [startTimerEffect("hrFirst", HR_FIRST_MS)] : []),
      ...toneOf(input),
    ],
  };
}

/**
 * The first HR value, 5 s after the upper lead became valid, from the intervals measured so far
 * (EC17, C3-ECG-018). Without an interval (fewer than two QRS) the bars stay as after 3.3 s
 * without a beat, and the first QRS after them waits 5 s again (OQ-593).
 *
 * @param state - The ECG channel.
 * @returns The new state.
 */
export function onHrFirst(state: EcgChannel): EcgChannel {
  if (state.hrState !== "pending") {
    return state;
  }
  return state.beats.length < MIN_BEATS_FOR_HR
    ? { ...state, hrState: "none", beats: [], hr: undefined }
    : { ...state, hrState: "value", hr: heartRateOf(state.beats) };
}

/**
 * No QRS for 3.3 s: the HR shows the no-value bars and its intervals are forgotten (EC18).
 *
 * @param state - The ECG channel.
 * @returns The new state.
 */
export function onHrNoBeat(state: EcgChannel): EcgChannel {
  return state.hrState === "none" ? state : { ...state, hrState: "none", beats: [], hr: undefined };
}
