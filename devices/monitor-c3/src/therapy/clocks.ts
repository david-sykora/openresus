import { change, emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import { SECOND_MS } from "./therapy-times.js";

import type { Draft } from "./therapy-draft.js";
import type { TherapyInput } from "./therapy-effects.js";

/**
 * The CPR timer starts at `00:00` if it is not running; a running one is not restarted (CT01,
 * CT02, C3-MAN-033, C3-MAN-046).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function startCprIfStopped(draft: Draft): Draft {
  if (draft.state.cpr.running) {
    return draft;
  }
  return emit(
    change(draft, { cpr: { running: true, seconds: 0 } }),
    startTherapyTimer("cprSecond", SECOND_MS),
  );
}

/**
 * The CPR timer restarts at `00:00` and runs; a shown reminder goes with it (CT03, C3-MAN-046,
 * C3-MAN-047).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function restartCpr(draft: Draft): Draft {
  return emit(
    change(draft, { cpr: { running: true, seconds: 0 }, reminder: false }),
    startTherapyTimer("cprSecond", SECOND_MS),
  );
}

/**
 * One second of the CPR timer; at every whole multiple of the CPR interval it reports the multiple
 * (CT04, C3-MAN-048).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onCprSecond(draft: Draft, input: TherapyInput): Draft {
  const { cpr } = draft.state;
  if (!cpr.running) {
    return draft;
  }
  const seconds = cpr.seconds + 1;
  const counted = emit(
    change(draft, { cpr: { running: true, seconds } }),
    startTherapyTimer("cprSecond", SECOND_MS),
  );
  const intervalS = input.setup.metronome.cprIntervalMin * 60;
  return seconds % intervalS === 0
    ? emit(counted, { kind: "interval", k: seconds / intervalS })
    : counted;
}

/**
 * The mode clock restarts at `00:00` (CT05, C3-MAN-049).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function restartModeClock(draft: Draft): Draft {
  return emit(change(draft, { modeClockS: 0 }), startTherapyTimer("modeSecond", SECOND_MS));
}

/**
 * The mode clock stops when the defibrillator view is left for monitoring or pacer mode; it is not
 * shown there (C3-MAN-049).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function stopModeClock(draft: Draft): Draft {
  if (draft.state.modeClockS === undefined) {
    return draft;
  }
  return emit(change(draft, { modeClockS: undefined }), stopTherapyTimer("modeSecond"));
}

/**
 * One second of the mode clock (CT06).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function onModeSecond(draft: Draft): Draft {
  const { modeClockS } = draft.state;
  if (modeClockS === undefined) {
    return draft;
  }
  return emit(
    change(draft, { modeClockS: modeClockS + 1 }),
    startTherapyTimer("modeSecond", SECOND_MS),
  );
}
