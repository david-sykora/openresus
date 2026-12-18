import { levelEnergyJ } from "../therapy/index.js";
import { bothBelowReplace } from "./battery.js";
import { chargeTimeMs } from "./charge.js";

import type { MachineContext } from "./context.js";
import type { TherapyContext } from "./therapy-context.js";

/**
 * The therapy fields of an AED charge that starts now: the protocol energy of the current level and
 * the charge time of that energy and of the batteries (L15-AED-016, L15-MAN-012).
 *
 * @param context - The machine context.
 * @returns The fields to merge into the therapy context.
 */
export function aedChargeStart(context: MachineContext): Partial<TherapyContext> {
  const energyJ = levelEnergyJ(context.setup.aed.energyProtocolJ, context.aedLevel);
  return {
    chargeStartedAtMs: context.clock.now(),
    chargeTargetJ: energyJ,
    chargeDurationMs: chargeTimeMs(energyJ, bothBelowReplace(context.wells)),
    chargedAtMs: undefined,
  };
}
