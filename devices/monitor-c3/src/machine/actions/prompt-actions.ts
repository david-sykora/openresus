import { base } from "../base-setup.js";
import { codeWithDigit } from "../code-entry.js";
import { POWER_DOWN_START, POWER_DOWN_STEP_MS } from "../constants.js";
import { startTimer } from "../timers.js";

/** The actions of the prompts inside `on`: the code entry and the power-down count. */
export const promptActions = {
  /** PW44: the digit fills the next place of `Enter code: _ _ _ _`. */
  appendCodeDigit: base.assign(({ context, event }) => ({
    codeDigits: codeWithDigit(context, event.type),
  })),

  /** PW45: `➔` and `⬅` change the page of digit softkeys; the entered digits stay (C3-PWR-084). */
  toggleCodePage: base.assign(({ context }) => ({ codePage: context.codePage === 1 ? 2 : 1 })),

  /** PW34, PW37: an empty code prompt on page 1. */
  clearCode: base.assign({ codeDigits: "", codePage: 1 }),

  /** PW35: a correct code unlocks manual mode for the rest of the mission (C3-PWR-085). */
  unlockMission: base.assign({ unlocked: true }),

  /** PW24: the count starts at 10 (C3-PWR-048). */
  startPowerDownCount: base.enqueueActions(({ enqueue }) => {
    enqueue.assign({ powerDownCount: POWER_DOWN_START });
    enqueue.raise({ type: "msg.add", key: "systemPowerDown", params: { n: POWER_DOWN_START } });
    enqueue(startTimer("powerDown", POWER_DOWN_STEP_MS));
  }),

  /** PW25: one second less, down to 1. */
  stepPowerDownCount: base.enqueueActions(({ context, enqueue }) => {
    const count = context.powerDownCount - 1;
    enqueue.assign({ powerDownCount: count });
    enqueue.raise({ type: "msg.add", key: "systemPowerDown", params: { n: count } });
    enqueue(startTimer("powerDown", POWER_DOWN_STEP_MS));
  }),

  /** PW20, PW40: the prompt closed and the event is handled again in `on` (Input routing). */
  raiseAgain: base.enqueueActions(({ event, enqueue }) => {
    enqueue.raise(event);
  }),
};
