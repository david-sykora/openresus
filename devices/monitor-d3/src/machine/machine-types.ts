import { z } from "zod";

import type { MachineContext, MachineInput } from "./context.js";
import type { MonitorD3Event } from "./events.js";

/** The types of the machine, given to XState once. */
export interface MonitorD3MachineTypes {
  readonly context: MachineContext;
  readonly events: MonitorD3Event;
  readonly input: MachineInput;
}

/** A schema that accepts any value and has the type of the machine types. */
const MachineTypesProbe = z.custom<MonitorD3MachineTypes>();

/**
 * Gives XState the types of the machine without a type assertion (TS-08).
 * XState reads the `types` option at compile time only, so the value is never
 * used.
 *
 * @returns A value that has the machine types for the compiler and is `undefined` at run time.
 */
export function machineTypes(): MonitorD3MachineTypes {
  return MachineTypesProbe.parse(undefined);
}
