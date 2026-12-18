import type { MachineContext } from "./context.js";
import type { TherapyContext } from "./therapy-context.js";

/**
 * The context change of a therapy action that changes only parts of the therapy context.
 *
 * @param context - The context now.
 * @param change - The fields of the therapy context to change.
 * @returns The part of the machine context to assign.
 */
export function withTherapy(
  context: MachineContext,
  change: Partial<TherapyContext>,
): Partial<MachineContext> {
  return { therapy: { ...context.therapy, ...change } };
}
