import type { NibpFailureKind } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import {
  LOCKOUT_MS,
  NO_CUFF_MS,
  RESULT_DELAY_MS,
  TEXT_MS,
  inflationEndDelayMs,
  startCuffRun,
} from "./cuff.js";
import { change, clearTexts, emit, rearm, showTexts } from "./nibp-draft.js";
import { startNibpTimer, stopNibpTimer } from "./nibp-effects.js";
import { measurementEnded, stopInterval } from "./nibp-interval.js";
import { FAILURE_TEXTS, NIBP_TREND_ROWS } from "./nibp-model.js";
import { adaptedPressure, resultOf } from "./nibp-result.js";

import type { Draft } from "./nibp-draft.js";
import type { NibpInput } from "./nibp-effects.js";
import type { NibpMeasureKind, NibpResult, NibpTextKey } from "./nibp-model.js";

/** The timers of a measurement that goes on, all stopped when it ends early. */
function stopRunTimers(draft: Draft): Draft {
  return emit(
    draft,
    stopNibpTimer("nibpInflate"),
    stopNibpTimer("nibpDeflate"),
    stopNibpTimer("nibpResult"),
    stopNibpTimer("nibpNoCuff"),
  );
}

/**
 * `Start`, or an automatic start (NB04, NB05): with the cuff on the patient the bar starts to
 * rise 0.1 s later; without one the pump cannot build pressure and `Stop` shows for 3 s. The
 * texts of the last failure go (C3-NBP-007, C3-NBP-023).
 *
 * @param draft - The draft, with the measurement idle.
 * @param input - What the step looks at.
 * @param kind - Who starts the measurement.
 * @returns The draft with the measurement running.
 */
export function startMeasurement(draft: Draft, input: NibpInput, kind: NibpMeasureKind): Draft {
  const cleared = change(clearTexts(draft), { measureKind: kind });
  if (!input.cuffOn) {
    return emit(change(cleared, { meas: "noCuff" }), startNibpTimer("nibpNoCuff", NO_CUFF_MS));
  }
  const cuff = startCuffRun(
    input.setup.simulation.nibpDurationProfile,
    cleared.state.initialPressureMmHg,
    input.nowMs,
  );
  return emit(
    change(cleared, { meas: "inflate", cuff }),
    startNibpTimer("nibpInflate", inflationEndDelayMs(cuff)),
  );
}

/**
 * `Stop` (NB12, NB27): the bar drops to 0 at once, no value, no device action, no lockout; the
 * interval waits for the next `Start`.
 *
 * @param draft - The draft.
 * @returns The draft with the measurement idle.
 */
export function stopMeasurement(draft: Draft): Draft {
  return stopInterval(stopRunTimers(change(draft, { meas: "idle", cuff: undefined })));
}

/**
 * The cuff is taken off during a measurement (NB13): it ends at once, without a value, a text or
 * a device action; an armed failure stays armed. The interval schedule continues (OQ-758).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onCuffOff(draft: Draft, input: NibpInput): Draft {
  const { meas } = draft.state;
  if (meas !== "inflate" && meas !== "deflate") {
    return draft;
  }
  return measurementEnded(
    stopRunTimers(change(draft, { meas: "idle", cuff: undefined })),
    input.nowMs,
  );
}

/**
 * The bar reached the initial pressure (NB07): it falls linearly to 0.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft with the measurement deflating.
 */
export function onInflated(draft: Draft, input: NibpInput): Draft {
  const { cuff, meas } = draft.state;
  if (meas !== "inflate" || cuff === undefined) {
    return draft;
  }
  return emit(
    change(draft, { meas: "deflate", cuff: { ...cuff, deflateFrom: input.nowMs } }),
    startNibpTimer("nibpDeflate", cuff.deflateMs),
  );
}

/**
 * The bar reached 0 (NB30): the result follows 1.0 s later.
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function onDeflated(draft: Draft): Draft {
  return draft.state.meas === "deflate"
    ? emit(draft, startNibpTimer("nibpResult", RESULT_DELAY_MS))
    : draft;
}

/** The lockout after a result, a failure, a missing signal or the 3 s without a cuff (NB06 to NB11). */
function enterLockout(draft: Draft, input: NibpInput): Draft {
  const locked = emit(
    change(draft, { meas: "lockout", cuff: undefined }),
    startNibpTimer("nibpLockout", LOCKOUT_MS),
  );
  return measurementEnded(locked, input.nowMs);
}

/** The result of the measurement is shown, reported and logged; the initial pressure adapts (NB08). */
function acceptResult(draft: Draft, result: NibpResult, input: NibpInput): Draft {
  const { results, patientMode } = draft.state;
  const shown = change(draft, {
    shown: result,
    results: [result, ...results].slice(0, NIBP_TREND_ROWS),
    initialPressureMmHg: adaptedPressure(result.systolic, patientMode),
  });
  const reported = emit(
    shown,
    { kind: "measured", systolic: result.systolic, diastolic: result.diastolic, mean: result.mean },
    {
      kind: "log",
      text: `NIBP result: ${String(result.systolic)}/${String(result.diastolic)} (${String(result.mean)}) mmHg`,
    },
  );
  return enterLockout(reported, input);
}

/** The texts of a failure: the kind's text and, for an automatic measurement, `NIBP automeas. failed`. */
function failureTexts(kind: NibpFailureKind, measureKind: NibpMeasureKind): readonly NibpTextKey[] {
  const text = entryOf(FAILURE_TEXTS, kind);
  return measureKind === "auto" ? [text, "nibpAutoFailed"] : [text];
}

/**
 * The measurement ends with an instructor failure (NB09, NB10): the bar drops to 0, the field
 * shows the dashes, the text of the kind shows, `nibpFailed` goes to the server. A failure that
 * was armed is used up; fail now clears an armed failure too (OQ-756).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @param kind - The failure kind.
 * @returns The draft in the lockout.
 */
function failWith(draft: Draft, input: NibpInput, kind: NibpFailureKind): Draft {
  const stopped = stopRunTimers(change(draft, { shown: undefined }));
  const texts = showTexts(stopped, failureTexts(kind, stopped.state.measureKind), TEXT_MS);
  return enterLockout(emit(rearm(texts, undefined), { kind: "failed", failure: kind }), input);
}

/**
 * The 1.0 s after the bar reached 0 are over (NB08, NB09, NB11): an armed failure ends the
 * measurement, a pulseless snapshot gives `NIBP no signal`, otherwise the snapshot is the result.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft in the lockout.
 */
export function onResultDue(draft: Draft, input: NibpInput): Draft {
  if (draft.state.meas !== "deflate") {
    return draft;
  }
  if (draft.armed !== undefined) {
    return failWith(draft, input, draft.armed);
  }
  const result = resultOf(input.patient, input.wallEpochMs);
  if (result !== undefined) {
    return acceptResult(draft, result, input);
  }
  const unsigned = showTexts(change(draft, { shown: undefined }), ["nibpNoSignal"], TEXT_MS);
  return enterLockout(unsigned, input);
}

/**
 * Fail now (NB10): a running measurement ends with the failure at once; nothing happens when none
 * runs.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @param kind - The failure kind.
 * @returns The draft.
 */
export function onFailNow(draft: Draft, input: NibpInput, kind: NibpFailureKind): Draft {
  const { meas } = draft.state;
  return meas === "inflate" || meas === "deflate" ? failWith(draft, input, kind) : draft;
}

/**
 * The 3 s without a cuff are over (NB06): `NIBP inflating impossible`, no value, no device action,
 * the lockout.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft in the lockout.
 */
export function onNoCuffDone(draft: Draft, input: NibpInput): Draft {
  if (draft.state.meas !== "noCuff") {
    return draft;
  }
  return enterLockout(showTexts(draft, ["nibpInflatingImpossible"], TEXT_MS), input);
}

/**
 * The lockout is over (NB14): the measurement softkeys are active again.
 *
 * @param draft - The draft.
 * @returns The draft with the measurement idle.
 */
export function onLockoutEnd(draft: Draft): Draft {
  return draft.state.meas === "lockout" ? change(draft, { meas: "idle" }) : draft;
}
