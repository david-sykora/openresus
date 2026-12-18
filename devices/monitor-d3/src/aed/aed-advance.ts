import { advanceCharge, startCharge } from "../therapy/charge-model.js";
import { unchanged } from "../therapy/therapy-model.js";
import { decideAnalysis } from "./aed-decision.js";
import { analysisOrWaiting, enteredAed } from "./aed-flow.js";
import { aedEnergyOf, isSeriesDone } from "./aed-model.js";
import {
  analysisStep,
  cprStep,
  noShockDecisionStep,
  repeatAfter,
  repeatedVoiceOf,
  shockAdvisedStep,
} from "./aed-phases.js";
import { endCpr } from "./aed-step.js";

import type { TherapyEffect } from "../therapy/therapy-effects.js";
import type { TherapyInput, TherapyState, TherapyStep } from "../therapy/therapy-model.js";
import type { AedPhase, AedState } from "./aed-model.js";

/** The timers of the AED state: its own end, its next voice prompt and the start of the metronome. */
export type AedDueKind = "aedEnd" | "aedVoice" | "aedMetronome";

/** An AED timer and the clock time it is due at. */
export interface AedDue {
  readonly kind: AedDueKind;
  readonly atMs: number;
}

/**
 * The AED timers that are pending (06, "Transitions"): `timer.analysis`, `timer.chargeStart`,
 * `timer.shockDelivered`, `timer.noShock`, `timer.impedance`, `timer.cpr`, `timer.voiceRepeat` and
 * `timer.metronome`. The charge (`charge done`, `timer.autoDisarm`) is the charge model's.
 *
 * @param aed - The AED state, or `undefined` outside AED mode.
 * @returns The pending timers.
 */
export function aedDuesOf(aed: AedState | undefined): readonly AedDue[] {
  if (aed === undefined) {
    return [];
  }
  const dues: AedDue[] = [];
  if (aed.endsAtMs !== undefined) {
    dues.push({ kind: "aedEnd", atMs: aed.endsAtMs });
  }
  if (aed.voiceAtMs !== undefined) {
    dues.push({ kind: "aedVoice", atMs: aed.voiceAtMs });
  }
  if (aed.metronomeAtMs !== undefined) {
    dues.push({ kind: "aedMetronome", atMs: aed.metronomeAtMs });
  }
  return dues;
}

/** The analysis ends with a decision (AE10 to AE12, D3-AED-033 to D3-AED-035). */
function decide(
  state: TherapyState,
  aed: AedState,
  input: TherapyInput,
  atMs: number,
): TherapyStep {
  const decision = decideAnalysis(input, state.override);
  const base: TherapyState = decision.consumed ? { ...state, override: "auto" } : state;
  return enteredAed(
    base,
    decision.shock
      ? shockAdvisedStep(aed.series, atMs, decision.forced)
      : noShockDecisionStep(input.aed, aed.series, atMs),
  );
}

/** Charging starts by itself (AE14, D3-AED-041): the charge model with the AED energy and the AED auto-disarm time. */
function startAedCharge(
  state: TherapyState,
  aed: AedState,
  input: TherapyInput,
  atMs: number,
): TherapyStep {
  const started = startCharge(
    {
      owner: "aed",
      energyJ: aedEnergyOf(input.aed, input.category, state.shocks),
      autoDisarmS: input.aed.autoDisarmS,
      volume: input.chargeToneVolume,
    },
    atMs,
  );
  return {
    state: {
      ...state,
      charge: started.charge,
      aed: { ...aed, phase: "charging", sinceMs: atMs, endsAtMs: undefined },
    },
    effects: started.effects,
  };
}

/** The end of the timed state `shockDelivered`: a new analysis within the series, else the CPR status (AE23, AE24, AE33). */
function endShockDelivered(
  state: TherapyState,
  aed: AedState,
  input: TherapyInput,
  atMs: number,
): TherapyStep {
  const next = analysisOrWaiting(input, aed.series, atMs);
  const usable = next.aed.phase === "analyzing";
  return enteredAed(
    state,
    usable && isSeriesDone(aed, input.aed) ? cprStep(input.aed.cprTimeS, atMs) : next,
  );
}

/** The end of `impedanceHigh`: a new analysis, or the electrodes are asked for (AE22, AE33). */
function endImpedanceHigh(
  state: TherapyState,
  aed: AedState,
  input: TherapyInput,
  atMs: number,
): TherapyStep {
  return enteredAed(state, analysisOrWaiting(input, aed.series, atMs));
}

/** The end of `noShock`: the CPR status, or the electrodes are asked for (AE26, AE33). */
function endNoShock(
  state: TherapyState,
  aed: AedState,
  input: TherapyInput,
  atMs: number,
): TherapyStep {
  const next = analysisOrWaiting(input, aed.series, atMs);
  return enteredAed(
    state,
    next.aed.phase === "analyzing" ? cprStep(input.aed.cprTimeS, atMs) : next,
  );
}

/** The phase that ends with its own timer, and what follows it. */
const ENDS: Readonly<
  Partial<
    Record<
      AedPhase,
      (state: TherapyState, aed: AedState, input: TherapyInput, atMs: number) => TherapyStep
    >
  >
> = {
  analyzing: decide,
  shockAdvised: startAedCharge,
  shockDelivered: endShockDelivered,
  impedanceHigh: endImpedanceHigh,
  noShock: endNoShock,
  cpr: (state, _aed, input, atMs) => endCpr(state, input, atMs),
};

/** The voice prompt of a state is due: a repeat (AE08, AE28) or `voice-shock-delivered` (AE20). */
function handleVoice(
  state: TherapyState,
  aed: AedState,
  input: TherapyInput,
  atMs: number,
): TherapyStep {
  if (aed.phase === "shockDelivered") {
    const voice: TherapyEffect = { kind: "voice", id: "voice-shock-delivered", trigger: aed.phase };
    return { state: { ...state, aed: { ...aed, voiceAtMs: undefined } }, effects: [voice] };
  }
  const voice: TherapyEffect = {
    kind: "voice",
    id: repeatedVoiceOf(aed.phase),
    trigger: aed.phase,
  };
  return {
    state: { ...state, aed: { ...aed, voiceAtMs: repeatAfter(input.aed, atMs) } },
    effects: [voice],
  };
}

/**
 * Handles one AED timer that is due (06, "Transitions"). Every call moves the timer forward or ends
 * it, so a loop over due events always makes progress: a state's end enters a state whose timers
 * lie after `due.atMs`, a repeat adds the interval, the voice of `shockDelivered` and the metronome
 * start clear their timer.
 *
 * @param state - The therapy.
 * @param input - The setup, the cable, the pads and the patient.
 * @param due - The timer.
 * @returns The step.
 */
export function handleAedDue(state: TherapyState, input: TherapyInput, due: AedDue): TherapyStep {
  const { aed } = state;
  if (aed === undefined) {
    return unchanged(state);
  }
  switch (due.kind) {
    case "aedEnd": {
      const { [aed.phase]: ended } = ENDS;
      return ended === undefined
        ? { state: { ...state, aed: { ...aed, endsAtMs: undefined } }, effects: [] }
        : ended(state, aed, input, due.atMs);
    }
    case "aedVoice":
      return handleVoice(state, aed, input, due.atMs);
    case "aedMetronome":
      return {
        state: { ...state, aed: { ...aed, metronomeAtMs: undefined } },
        effects: [{ kind: "metronome", action: "start" }],
      };
  }
}

/**
 * The charge of the AED reaches charge done or its auto disarm (AE15, AE17, D3-AED-042,
 * D3-AED-045): charge done starts `voice-press-shock`; the auto disarm removes the charge silently,
 * without `Charge Removed`, and a new analysis starts at once.
 *
 * @param state - The therapy with a charge of the owner `aed`.
 * @param atMs - The time the charge reaches its next event.
 * @returns The step.
 */
export function handleAedCharge(state: TherapyState, atMs: number): TherapyStep {
  const { charge, aed } = state;
  if (charge === undefined) {
    return unchanged(state);
  }
  const advanced = advanceCharge(charge, atMs);
  if (aed === undefined) {
    return { state: { ...state, charge: advanced.charge }, effects: advanced.effects };
  }
  if (advanced.autoDisarmedAtMs !== undefined) {
    return enteredAed(
      { ...state, charge: undefined },
      analysisStep(aed.series, advanced.autoDisarmedAtMs),
      advanced.effects,
    );
  }
  const voice: TherapyEffect = { kind: "voice", id: "voice-press-shock", trigger: "charged" };
  return {
    state: { ...state, charge: advanced.charge, aed: { ...aed, phase: "charged", sinceMs: atMs } },
    effects: [...advanced.effects, voice],
  };
}
