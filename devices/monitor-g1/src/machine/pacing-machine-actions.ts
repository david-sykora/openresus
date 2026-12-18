import { assertEvent } from "xstate";

import { base } from "./base-setup.js";
import { pacingActionOf, pacingInputOf } from "./pacing-actions.js";
import { settledPacing } from "./pacing-pulses.js";
import { currentStepped, pacingStarted, pacingStopped, rateStepped } from "./pacing-state.js";

/** The named actions of the pacing region (07-pacing.md); the machine adds them to its setup. */
export const pacingActions = {
  /** G1-PAC-002: a press of the rate stepper; while pacing runs the next pulse follows the new rate at once. */
  stepRate: base.assign({
    pacing: ({ context, event }) => {
      assertEvent(event, "pacing.rateStep");
      const stepped = rateStepped(context.pacing, event.direction);
      return stepped.on ? settledPacing(stepped, pacingInputOf(context), "now") : stepped;
    },
  }),
  /** G1-PAC-003: a press of the current stepper. */
  stepCurrent: base.assign({
    pacing: ({ context, event }) => {
      assertEvent(event, "pacing.currentStep");
      return currentStepped(context.pacing, event.direction);
    },
  }),
  /** G1-PAC-005: the start button starts pacing; the first pulse is due one escape interval later (OQ-2614). */
  startPacing: base.assign({
    pacing: ({ context }) => pacingStarted(context.pacing, context.clock.now()),
  }),
  /** G1-PAC-005, G1-PAC-011: the stop button and the removal of the pads stop pacing; the pulses delivered stay for the sweeps. */
  stopPacing: base.assign({ pacing: ({ context }) => pacingStopped(context.pacing) }),
  /** G1-PAC-008, G1-PAC-009: the pulses that are due are delivered, with the capture the snapshot says. */
  deliverPulses: base.assign({
    pacing: ({ context }) => settledPacing(context.pacing, pacingInputOf(context), "due"),
  }),
  /** G1-PAC-006, G1-PLT-013: `pacingChanged` after a start, a stop or a change while pacing runs. */
  reportPacing: base.createAction(({ context }) => {
    context.sendAction(pacingActionOf(context.pacing, context.clock.now()));
  }),
};
