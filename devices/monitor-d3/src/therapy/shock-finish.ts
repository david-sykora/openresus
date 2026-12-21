import { exitSync } from "../sync/sync-step.js";
import { releaseCharge } from "./charge-model.js";
import { isShockRefused } from "./impedance.js";
import { withShockTime } from "./shock-times.js";
import { MESSAGE_MS, unchanged } from "./therapy-model.js";

import type { ChargeState } from "./charge-model.js";
import type { TherapyInput, TherapyState, TherapyStep } from "./therapy-model.js";

/**
 * The end of a press of Shock on a stored charge (MA12, MA13, SY10, SY12, D3-MAN-042 to D3-MAN-046,
 * D3-SYN-016, D3-SYN-017): the impedance decides at this moment. A delivered shock sends
 * `defibrillate`, raises the counter, removes the charge and shows `Shock Delivered`; a refusal
 * removes the charge, sends nothing and shows `Impedance Too High, Shock Not Delivered`. After a
 * delivered synchronised shock sync goes off unless `manual.syncAfterShock` is `Yes`.
 *
 * @param state - The therapy in Manual Defib mode.
 * @param input - The pads and the impedance, `syncAfterShock`.
 * @param charge - The stored charge.
 * @param synchronized - Whether the shock is synchronised.
 * @param atMs - The delivery time (for a synchronised shock the peak + 30 ms).
 * @returns The step.
 */
export function finishShock(
  state: TherapyState,
  input: TherapyInput,
  charge: ChargeState,
  synchronized: boolean,
  atMs: number,
): TherapyStep {
  const { manual } = state;
  if (manual === undefined) {
    return unchanged(state);
  }
  const result = releaseCharge(charge, state.shocks, {
    refused: isShockRefused({ padsOn: input.padsOn, ohm: input.impedanceOhm }),
    synchronized,
    atMs,
  });
  const next: TherapyState = {
    ...state,
    charge: undefined,
    shocks: result.shocks,
    shockTimesMs: result.delivered ? withShockTime(state.shockTimesMs, atMs) : state.shockTimesMs,
    manual: {
      ...manual,
      recharge: result.delivered ? false : manual.recharge,
      message: {
        kind: result.delivered ? "shockDelivered" : "impedanceHigh",
        untilMs: atMs + MESSAGE_MS,
        energyJ: result.delivered ? charge.energyJ : undefined,
      },
      sync: { ...manual.sync, armed: undefined },
    },
  };
  const ended =
    result.delivered && synchronized && !input.syncAfterShock
      ? exitSync(next, atMs)
      : unchanged(next);
  return { state: ended.state, effects: [...result.effects, ...ended.effects] };
}
