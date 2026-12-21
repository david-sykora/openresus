import { dischargeAed } from "./aed-discharge.js";
import { changeAed } from "./aed-draft.js";
import { electrodesOk } from "./aed-electrodes.js";
import { toNote } from "./aed-phases.js";
import { withShockTime } from "./shock-times.js";
import { change, emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import { aedShockText } from "./therapy-log.js";
import { SHOCK_HOLD_MS } from "./therapy-times.js";

import type { Draft } from "./therapy-draft.js";
import type { TherapyInput } from "./therapy-effects.js";

/**
 * The Shock key goes down in `aed.deliverShock` (AE23, C3-AED-049): the energy is delivered 0.2 s
 * later if the key is still down. In every other state the key does nothing (AE51, C3-AED-041,
 * C3-AED-048).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function pressAedShock(draft: Draft): Draft {
  const { aed } = draft.state;
  if (aed?.phase !== "deliverShock" || aed.holding) {
    return draft;
  }
  return emit(changeAed(draft, { holding: true }), startTherapyTimer("shockHold", SHOCK_HOLD_MS));
}

/**
 * The Shock key goes up before the 0.2 s are over (AE24, OQ-654): nothing is delivered and
 * `Deliver shock` continues.
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function releaseAedShock(draft: Draft): Draft {
  if (draft.state.aed?.holding !== true) {
    return draft;
  }
  return emit(changeAed(draft, { holding: false }), stopTherapyTimer("shockHold"));
}

/**
 * The shock is delivered (AE25, C3-AED-049 to C3-AED-051, C3-AED-083): `defibrillate` with the AED
 * energy, always asynchronous (C3-AED-008, C3-SYN-016), the counter, the entry, the ready tone and
 * the timers end, and `Shock performed - Perform CPR` shows.
 *
 * @param draft - The draft, in `aed.deliverShock`.
 * @param input - What the step looks at.
 * @returns The draft in `aed.shockPerformed`.
 */
function deliverAedShock(draft: Draft, input: TherapyInput): Draft {
  const { aedEnergyJ, shockCount } = draft.state;
  if (aedEnergyJ === undefined) {
    return draft;
  }
  const shockNumber = shockCount + 1;
  const discharged = change(dischargeAed(draft, input), {
    shockCount: shockNumber,
    shockTimesMs: withShockTime(draft.state.shockTimesMs, input.nowMs),
  });
  return emit(
    toNote(discharged, input, "shockPerformed"),
    { kind: "shock", energyJ: aedEnergyJ, synchronized: false, shockNumber },
    { kind: "log", text: aedShockText(aedEnergyJ) },
  );
}

/**
 * The 0.2 s of the held Shock key are over (AE25): the energy is delivered when the electrodes are
 * still usable.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function finishAedHold(draft: Draft, input: TherapyInput): Draft {
  const { aed } = draft.state;
  if (aed?.phase !== "deliverShock" || !aed.holding || !electrodesOk(input)) {
    return draft;
  }
  return deliverAedShock(draft, input);
}

/**
 * The energy is discharged internally and `Shock aborted - Perform CPR` shows without voice: 30 s
 * after `Deliver shock`, or `Cancel` in a charge state (AE27, AE28, C3-AED-052). The CPR timer
 * restarts; nothing is sent and nothing is written to the event log.
 *
 * @param draft - The draft in AED mode.
 * @param input - What the step looks at.
 * @returns The draft in `aed.shockAborted`.
 */
export function abortAedShock(draft: Draft, input: TherapyInput): Draft {
  return toNote(dischargeAed(draft, input), input, "shockAborted");
}

/**
 * 30 s passed in `aed.deliverShock` without a shock (AE27, C3-AED-052).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function finishInternalDischarge(draft: Draft, input: TherapyInput): Draft {
  return draft.state.aed?.phase === "deliverShock" ? abortAedShock(draft, input) : draft;
}
