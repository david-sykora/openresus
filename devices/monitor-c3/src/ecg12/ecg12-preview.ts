import { TWELVE_LEAD_WINDOW_MS } from "@openresus/device-sdk/twelve-lead";

import {
  ECG12_ALT_LOW_PASS_HZ,
  ECG12_DEFAULT_GAIN,
  ECG12_GAINS,
  ECG12_LOW_PASS_HZ,
  ECG12_READY_MS,
} from "./ecg12-constants.js";
import { UNSET_DIALOG_VALUES } from "./ecg12-model.js";

import type { Ecg12Gain } from "./ecg12-constants.js";
import type { Ecg12State } from "./ecg12-model.js";
import type { Ecg12Effect, Ecg12Input, Ecg12Step } from "./ecg12-step-types.js";

const START_READY_TIMER: Ecg12Effect = {
  kind: "timer",
  name: "ecg12Ready",
  delayMs: ECG12_READY_MS,
};

/** A step that changes nothing. */
export function unchanged(state: Ecg12State): Ecg12Step {
  return { state, effects: [] };
}

/**
 * The preview opens or restarts at the clock time: the grid is empty, `Preview...` shows, `Start`
 * is greyed and `timer.ecg12Ready` runs from the start (DG01, DG03, DG04, DG06, DG20).
 */
function filling(
  state: Ecg12State,
  gain: Ecg12Gain,
  lowPassHz: Ecg12State["lowPassHz"],
  input: Ecg12Input,
): Ecg12Step {
  return {
    state: {
      ...state,
      phase: "preview.filling",
      gain,
      lowPassHz,
      previewStartMs: input.nowMs,
      windowStartMs: undefined,
      reportId: undefined,
      result: undefined,
    },
    effects: [START_READY_TIMER],
  };
}

/**
 * DG01, DG02: `D-ECG` opens the preview at x1 and 150 Hz, or while the pacer is active shows the
 * refusal and opens nothing (C3-L12-004, C3-L12-006).
 *
 * @param state - The state of the region, `closed`.
 * @param input - The clock time and `pacerActive`.
 * @returns The step.
 */
export function pressEcg12(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  if (input.pacerActive) {
    return { state, effects: [{ kind: "refusal" }] };
  }
  return filling(state, ECG12_DEFAULT_GAIN, ECG12_LOW_PASS_HZ, input);
}

/**
 * DG20: `Cont.` starts a new preview at x1 and 150 Hz (C3-L12-037, OQ-839).
 *
 * @param state - The state of the region, `measured`.
 * @param input - The clock time.
 * @returns The step.
 */
export function continuePreview(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  return filling(state, ECG12_DEFAULT_GAIN, ECG12_LOW_PASS_HZ, input);
}

/** The gain one step up or down, or the same one at the end of the row (C3-L12-022). */
function steppedGain(gain: Ecg12Gain, direction: 1 | -1): Ecg12Gain {
  const index = ECG12_GAINS.indexOf(gain) + direction;
  return ECG12_GAINS[Math.min(ECG12_GAINS.length - 1, Math.max(0, index))] ?? gain;
}

/**
 * DG03, DG04, DG05: `Ampl+` and `Ampl-` step the gain and restart the preview; a press at the end
 * of the row has no effect and does not restart (C3-L12-022, OQ-830).
 *
 * @param state - The state of the region, `preview.*`.
 * @param direction - `1` for `Ampl+`, `-1` for `Ampl-`.
 * @param input - The clock time.
 * @returns The step.
 */
export function stepGain(state: Ecg12State, direction: 1 | -1, input: Ecg12Input): Ecg12Step {
  const gain = steppedGain(state.gain, direction);
  return gain === state.gain ? unchanged(state) : filling(state, gain, state.lowPassHz, input);
}

/**
 * DG06: `Filter` toggles the low pass between 150 Hz and 40 Hz and restarts the preview
 * (C3-L12-023, OQ-831).
 *
 * @param state - The state of the region, `preview.*`.
 * @param input - The clock time.
 * @returns The step.
 */
export function toggleFilter(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  const next = state.lowPassHz === ECG12_LOW_PASS_HZ ? ECG12_ALT_LOW_PASS_HZ : ECG12_LOW_PASS_HZ;
  return filling(state, state.gain, next, input);
}

/**
 * DG07: 10 s after the preview opened or restarted the preview is ready (C3-L12-021, OQ-828).
 *
 * @param state - The state of the region.
 * @returns The step; a timer that fires in another state changes nothing.
 */
export function previewReady(state: Ecg12State): Ecg12Step {
  return state.phase === "preview.filling"
    ? { state: { ...state, phase: "preview.ready" }, effects: [] }
    : unchanged(state);
}

/**
 * DG09: `Start` saves the 10 s that end at the press and opens the patient dialog with `Sex`
 * highlighted and the values of the previous 12-lead ECG (C3-L12-026, C3-L12-030).
 *
 * @param state - The state of the region, `preview.ready`.
 * @param input - The clock time.
 * @returns The step.
 */
export function startMeasurement(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  const windowStartMs = input.nowMs - TWELVE_LEAD_WINDOW_MS;
  return {
    state: {
      ...state,
      phase: "patientData.select",
      windowStartMs,
      dialogRow: "sex",
      sex: state.lastSex,
      age: state.lastAge,
      editStart: UNSET_DIALOG_VALUES,
    },
    effects: [{ kind: "windowSaved", windowStartMs }],
  };
}
