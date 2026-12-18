import type { MachineContext } from "./context.js";
import type { PatientCategory } from "./trainee-settings.js";

/**
 * Anything that carries the context of the machine: a snapshot, or the `{ context }` of an action.
 * The facts the alarms read are selected from it. The selectors that actions use are written
 * against it and not against the snapshot type of the machine, which would make a cycle between the
 * machine and its actions.
 */
export interface ContextHolder {
  readonly context: MachineContext;
}

/**
 * The patient category in force (D3-PWR-080).
 *
 * @param holder - The state of the machine, or `{ context }`.
 * @returns `adult` (shown `Adu`) or `pediatric` (`Ped`).
 */
export function categoryOf(holder: ContextHolder): PatientCategory {
  return holder.context.traineeSettings.category;
}
