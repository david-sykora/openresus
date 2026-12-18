import { z } from "zod";

import type { MachineContext, MachineInput } from "./context.js";
import type { MachineEffect } from "./effects.js";
import type { MonitorB8Event } from "./events.js";

/** The types of the machine, given to XState once. */
export interface MonitorB8MachineTypes {
  readonly context: MachineContext;
  readonly events: MonitorB8Event;
  readonly input: MachineInput;
  readonly emitted: MachineEffect;
}

/** A schema that accepts any value and has the type of the machine types. */
const MachineTypesProbe = z.custom<MonitorB8MachineTypes>();

/**
 * Gives XState the types of the machine without a type assertion (TS-08). XState reads the `types`
 * option at compile time only, so the value is never used.
 *
 * @returns A value that has the machine types for the compiler and is `undefined` at run time.
 */
export function machineTypes(): MonitorB8MachineTypes {
  return MachineTypesProbe.parse(undefined);
}
