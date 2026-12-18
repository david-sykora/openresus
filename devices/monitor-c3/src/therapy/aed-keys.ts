import { startAnalysis } from "./aed-analysis.js";
import { dischargeAed, stopAnalysis } from "./aed-discharge.js";
import { changeAed } from "./aed-draft.js";
import { energyUnlocked } from "./aed-electrodes.js";
import {
  confirmAedEnergy,
  pressEnergy,
  pressEnergySoftkey,
  stepAedEnergyByJog,
} from "./aed-energy.js";
import { isAnalysisPhase, isChargePhase, isIdlePhase } from "./aed-model.js";
import { toCpr } from "./aed-phases.js";
import { abortAedShock, pressAedShock } from "./aed-shock.js";
import { restartCpr } from "./clocks.js";
import { SOFTKEY_ENERGIES_J } from "./energy-list.js";
import { emit } from "./therapy-draft.js";

import type { KeyName } from "../machine/keys.js";
import type { Draft } from "./therapy-draft.js";
import type { TherapyInput } from "./therapy-effects.js";

/**
 * The Analyse key (AE11, AE34, AE50, C3-AED-033, C3-AED-041, C3-AED-079): in an idle state it
 * starts the analysis; in a charge state the energy is discharged without a message and a new
 * analysis starts; during the warning and the analysis, and in `aed.connect`, it has no effect.
 */
function pressAnalyse(draft: Draft, input: TherapyInput): Draft {
  const phase = draft.state.aed?.phase;
  if (phase === undefined) {
    return draft;
  }
  if (isIdlePhase(phase)) {
    return startAnalysis(draft, input, "key");
  }
  return isChargePhase(phase) ? startAnalysis(dischargeAed(draft, input), input, "key") : draft;
}

/**
 * `Cancel` during the warning or the analysis (AE29, C3-AED-078, OQ-647): the analysis stops
 * without a decision, a charge goes, the CPR timer restarts, the metronome resumes and `Perform
 * CPR` shows without voice.
 */
function cancelAnalysis(draft: Draft, input: TherapyInput): Draft {
  const stopped = dischargeAed(stopAnalysis(draft), input);
  const selecting = changeAed(stopped, { energySelecting: energyUnlocked(input) });
  return emit(toCpr(restartCpr(selecting), false), { kind: "raise", event: "metronome.resume" });
}

/**
 * Softkey 7 `Cancel` (AE28, AE29, AE30, C3-AED-078): the CPR timer restarts in `aed.connect` and
 * the idle states, an analysis stops, a charge is discharged internally.
 */
function pressCancel(draft: Draft, input: TherapyInput): Draft {
  const phase = draft.state.aed?.phase;
  if (phase === undefined) {
    return draft;
  }
  if (isAnalysisPhase(phase)) {
    return cancelAnalysis(draft, input);
  }
  return isChargePhase(phase) ? abortAedShock(draft, input) : restartCpr(draft);
}

/** `Connect` asks for the Not Implemented notice and has no effect on the AED state (AE41, C3-AED-069). */
function pressConnect(draft: Draft): Draft {
  return emit(draft, { kind: "raise", event: "notice.show" });
}

const [ENERGY_100_J, ENERGY_200_J] = SOFTKEY_ENERGIES_J;

function pressShock(draft: Draft): Draft {
  return pressAedShock(draft);
}

function press100(draft: Draft, input: TherapyInput): Draft {
  return pressEnergySoftkey(draft, input, ENERGY_100_J);
}

function press200(draft: Draft, input: TherapyInput): Draft {
  return pressEnergySoftkey(draft, input, ENERGY_200_J);
}

/** The keys that act in AED mode, by the name of the key; the mode keys act in the region `mode`. */
const KEY_ACTIONS: ReadonlyMap<KeyName, (draft: Draft, input: TherapyInput) => Draft> = new Map<
  KeyName,
  (draft: Draft, input: TherapyInput) => Draft
>([
  ["analyse", pressAnalyse],
  ["shock", pressShock],
  ["soft2", pressEnergy],
  ["soft3", press100],
  ["soft4", press200],
  ["soft6", pressConnect],
  ["soft7", pressCancel],
]);

/**
 * A key or softkey goes down in AED mode (06-aed "Control matrix"). Keys without a function in AED
 * mode change nothing here (the AED key, C3-AED-003; Back and Home belong to the region `ui`).
 *
 * @param draft - The draft.
 * @param key - The key.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onAedKey(draft: Draft, key: KeyName, input: TherapyInput): Draft {
  const action = KEY_ACTIONS.get(key);
  return action === undefined ? draft : action(draft, input);
}

/**
 * The jog dial turns in AED mode: while it is assigned to the energy and no menu holds it, it
 * steps the energy (AE37); in every other case the field navigation of the region `ui` takes it
 * (AE39, C3-AED-080).
 *
 * @param draft - The draft.
 * @param delta - One detent, `1` clockwise.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onAedJogRotate(draft: Draft, delta: 1 | -1, input: TherapyInput): Draft {
  return stepAedEnergyByJog(draft, delta, input);
}

/**
 * A press of the jog dial in AED mode confirms the energy while it is assigned (AE38).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onAedJogPress(draft: Draft, input: TherapyInput): Draft {
  return confirmAedEnergy(draft, input);
}
