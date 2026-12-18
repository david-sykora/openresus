import { change } from "./pacer-draft.js";
import { isPacerActive } from "./pacer-model.js";
import { switchOff } from "./pacer-prompts.js";
import { beginPulses, openFixPrompt } from "./pacer-running.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";

/** What changed on the patient or the cable that the pacer looks at (13-statechart `patient.*`). */
export type PatientChange =
  | "padsOn"
  | "padsOff"
  | "cableOn"
  | "cableOff"
  | "leadOn"
  | "leadOff"
  | "ecgCableOn"
  | "ecgCableOff";

/** PA30: lead II is lost in DEMAND or OVERDRIVE: the pulses stop at once and the FIX prompt opens (C3-PAC-055). */
function lostLeadII(draft: Draft, input: PacerInput): Draft {
  const { therapy, mode } = draft.state;
  const pulsing = therapy === "running" || therapy === "circuitOpen";
  return pulsing && mode !== "fix" && !input.leadIiValid ? openFixPrompt(draft, input) : draft;
}

/** PA32, PA34: lead II is valid again: the pulses go on in the previous mode, or the stopped pacer waits for `Continue pacing` (C3-PAC-057, C3-PAC-059). */
function returnedLeadII(draft: Draft, input: PacerInput): Draft {
  if (!input.leadIiValid) {
    return draft;
  }
  const { therapy } = draft.state;
  if (therapy === "ecgPrompt") {
    return beginPulses(draft, input);
  }
  return therapy === "ecgPaused" ? change(draft, { therapy: "paused" }) : draft;
}

/** PA42: pads off the patient while the pulses run open the circuit (C3-PAC-066). */
function openedCircuit(draft: Draft): Draft {
  return draft.state.therapy === "running" ? change(draft, { therapy: "circuitOpen" }) : draft;
}

/** PA43: pads back on the patient close the circuit; the pulses start by themselves (C3-PAC-066). */
function closedCircuit(draft: Draft, input: PacerInput): Draft {
  return draft.state.therapy === "circuitOpen" ? beginPulses(draft, input) : draft;
}

/** PA44: pads unplugged from the device switch an active pacer off with the reset (C3-PAC-065). */
function unplugged(draft: Draft): Draft {
  return isPacerActive(draft.state) ? switchOff(draft) : draft;
}

type PatientReaction = (draft: Draft, input: PacerInput) => Draft;

const REACTIONS: ReadonlyMap<PatientChange, PatientReaction> = new Map<
  PatientChange,
  PatientReaction
>([
  ["padsOff", openedCircuit],
  ["padsOn", closedCircuit],
  ["cableOff", unplugged],
  ["leadOff", lostLeadII],
  ["ecgCableOff", lostLeadII],
  ["leadOn", returnedLeadII],
  ["ecgCableOn", returnedLeadII],
]);

/**
 * A change of the patient, the pads or the cable (13-statechart `patient.*`): pads off the
 * patient while running open the circuit and pads back close it (PA42, PA43, C3-PAC-066); pads
 * unplugged from the device switch an active pacer off with the reset (PA44, C3-PAC-065); lead II
 * lost or back (PA30, PA32, PA34). Plugging the pads in changes nothing in the state (PA45).
 *
 * @param draft - The draft.
 * @param kind - What changed.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onPatientChange(draft: Draft, kind: PatientChange, input: PacerInput): Draft {
  const reaction = REACTIONS.get(kind);
  return reaction === undefined ? draft : reaction(draft, input);
}
