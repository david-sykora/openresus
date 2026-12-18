import { changeAed } from "./aed-draft.js";
import { emit } from "./therapy-draft.js";
import { stopTherapyTimer } from "./therapy-effects.js";

import type { Draft } from "./therapy-draft.js";
import type { TherapyEffect, TherapyInput } from "./therapy-effects.js";

/** The timers of a charge, of its ready stage and of a shock attempt in AED mode. */
const CHARGE_TIMER_STOPS: readonly TherapyEffect[] = [
  stopTherapyTimer("charge"),
  stopTherapyTimer("chargeDelay"),
  stopTherapyTimer("internalDischarge"),
  stopTherapyTimer("shockHold"),
  stopTherapyTimer("metResume"),
  stopTherapyTimer("preShock"),
  stopTherapyTimer("preShockTock"),
  stopTherapyTimer("deliverPrompt"),
];

/** The timers of an analysis: the warning and the blocks. */
const ANALYSIS_TIMER_STOPS: readonly TherapyEffect[] = [
  stopTherapyTimer("autoWarning"),
  stopTherapyTimer("block"),
];

/** The tones a discharge ends: the charging tone while charging, the ready tone from readiness on (C3-AED-087). */
function tonesEndedBy(draft: Draft, input: TherapyInput): readonly TherapyEffect[] {
  const { aed } = draft.state;
  const ended: TherapyEffect[] = [];
  if (aed?.charge === "charging" && input.setup.defib.chargingToneAed) {
    ended.push({ kind: "tone", id: "tone-charging", on: false });
  }
  if (aed?.ready === true) {
    ended.push({ kind: "tone", id: "tone-ready", on: false });
  }
  return ended;
}

/**
 * The charge goes without a message: the tones and the timers stop, the bar empties and nothing is
 * held any more (C3-AED-029, C3-AED-038, C3-AED-052, C3-AED-073, C3-AED-079). A charge that was
 * only scheduled is cancelled too.
 *
 * @param draft - The draft in AED mode.
 * @param input - What the step looks at.
 * @returns The draft with an empty charge.
 */
export function dischargeAed(draft: Draft, input: TherapyInput): Draft {
  const ended = tonesEndedBy(draft, input);
  return changeAed(emit(draft, ...ended, ...CHARGE_TIMER_STOPS), {
    charge: "none",
    chargeRun: undefined,
    ready: false,
    holding: false,
    preShock: "cpr",
    preShockTones: 0,
  });
}

/**
 * The analysis stops without a decision: the warning and the block timers stop and the blocks are
 * forgotten (C3-AED-029, C3-AED-073, C3-AED-078). No `analysisDecided` is sent and nothing is
 * written to the event log.
 *
 * @param draft - The draft in AED mode.
 * @returns The draft without a running analysis.
 */
export function stopAnalysis(draft: Draft): Draft {
  return changeAed(emit(draft, ...ANALYSIS_TIMER_STOPS), { t0Ms: undefined, blocks: [] });
}
