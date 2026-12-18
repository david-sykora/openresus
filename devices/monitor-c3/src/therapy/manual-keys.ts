import { restartCpr } from "./clocks.js";
import { SOFTKEY_ENERGIES_J } from "./energy-list.js";
import { cancelCharge, pressEnergySoftkey, startCharge, stepEnergyByJog } from "./manual-flow.js";
import { pressShockKey } from "./sync-hold.js";
import { change, emit } from "./therapy-draft.js";

import type { KeyName } from "../machine/keys.js";
import type { Draft } from "./therapy-draft.js";
import type { TherapyInput } from "./therapy-effects.js";

/** MA26: any input in manual mode removes the reminder before its own action (C3-MAN-048). */
function clearReminder(draft: Draft): Draft {
  return draft.state.reminder ? change(draft, { reminder: false }) : draft;
}

/** MA09: Manual in the idle state with the jog dial confirmed assigns it to the energy again (C3-MAN-023). */
function pressManual(draft: Draft): Draft {
  return draft.state.phase === "idle" ? change(draft, { jogOnEnergy: true }) : draft;
}

/** MA11, MA12: Charge charges with the pads plugged in; without them nothing happens (C3-MAN-028, C3-MAN-035). */
function pressCharge(draft: Draft, input: TherapyInput): Draft {
  return draft.state.phase === "idle" && input.cableConnected ? startCharge(draft, input) : draft;
}

/** MA14, MA24: position 7 is `Cancel` while a charge is held and `Cont.CPR` otherwise (C3-MAN-037, C3-MAN-047). */
function pressSoftkey7(draft: Draft, input: TherapyInput): Draft {
  return draft.state.phase === "idle" ? restartCpr(draft) : cancelCharge(draft, input);
}

/** Whether the manual panel is drawn: the inputs of manual mode act only then (MA38). */
function isPanelDrawn(draft: Draft): boolean {
  const { phase } = draft.state;
  return phase !== undefined && phase !== "entering";
}

/** `100` is softkey 3 and `200` softkey 4 (MA10, C3-MAN-019). */
function pressSoftkey3(draft: Draft, input: TherapyInput): Draft {
  return pressEnergySoftkey(draft, input, SOFTKEY_ENERGIES_J[0]);
}

function pressSoftkey4(draft: Draft, input: TherapyInput): Draft {
  return pressEnergySoftkey(draft, input, SOFTKEY_ENERGIES_J[1]);
}

/** MA30: `Connect` asks for the Not Implemented notice and has no therapy effect (C3-MAN-050). */
function pressSoftkey6(draft: Draft): Draft {
  return emit(draft, { kind: "raise", event: "notice.show" });
}

/** The keys that act in manual mode, by the name of the key. */
const KEY_ACTIONS: ReadonlyMap<KeyName, (draft: Draft, input: TherapyInput) => Draft> = new Map<
  KeyName,
  (draft: Draft, input: TherapyInput) => Draft
>([
  ["manual", pressManual],
  ["charge", pressCharge],
  ["shock", pressShockKey],
  ["soft3", pressSoftkey3],
  ["soft4", pressSoftkey4],
  ["soft6", pressSoftkey6],
  ["soft7", pressSoftkey7],
]);

/**
 * A key or softkey goes down in manual mode, after the panel is drawn (13-statechart,
 * `therapy.manual`): the reminder goes first, then the key acts. Keys without a function in manual
 * mode (the mode keys act in the region `mode`, Back and Home in the region `ui`) change nothing.
 *
 * @param draft - The draft.
 * @param key - The key.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onKey(draft: Draft, key: KeyName, input: TherapyInput): Draft {
  if (!isPanelDrawn(draft)) {
    return draft;
  }
  const cleared = clearReminder(draft);
  const action = KEY_ACTIONS.get(key);
  return action === undefined ? cleared : action(cleared, input);
}

/**
 * The jog dial turns by one detent in manual mode: while it is assigned to the energy and no menu
 * holds it, it steps the energy (MA06, MA07, MA16); in every other case the field navigation of
 * the region `ui` takes it (Jog-dial routing).
 *
 * @param draft - The draft.
 * @param delta - One detent, `1` clockwise.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onJogRotate(draft: Draft, delta: 1 | -1, input: TherapyInput): Draft {
  if (!isPanelDrawn(draft)) {
    return draft;
  }
  const cleared = clearReminder(draft);
  return cleared.state.jogOnEnergy && !input.menuOpen
    ? stepEnergyByJog(cleared, input, delta)
    : cleared;
}

/**
 * A press of the jog dial in manual mode: confirms the energy while it is assigned in the idle or
 * charging state (MA08, C3-MAN-022); the field menus belong to the region `ui`.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onJogPress(draft: Draft, input: TherapyInput): Draft {
  if (!isPanelDrawn(draft)) {
    return draft;
  }
  const cleared = clearReminder(draft);
  const { jogOnEnergy, phase } = cleared.state;
  const confirms = jogOnEnergy && (phase === "idle" || phase === "charging") && !input.menuOpen;
  return confirms ? change(cleared, { jogOnEnergy: false }) : cleared;
}
