import { z } from "zod";

import type { TemplateEvent } from "./events.js";

/** The types of the machine, given to XState once. */
export interface TemplateMachineTypes {
  readonly events: TemplateEvent;
}

/** A schema that accepts any value and has the type of the machine types. */
const MachineTypesProbe = z.custom<TemplateMachineTypes>();

/**
 * Gives XState the types of the machine without a type assertion (TS-08).
 * XState reads the `types` option at compile time only, so the value is never
 * used.
 *
 * @returns A value that has the machine types for the compiler and is `undefined` at run time.
 */
export function machineTypes(): TemplateMachineTypes {
  return MachineTypesProbe.parse(undefined);
}
