import { z } from "zod";

import { NibpFailureKindSchema } from "../../nibp-failure.js";

/**
 * The conditions an instructor has set for a MonitorG1 (G1-PLT-050): the failure the next NIBP
 * measurement ends with. The model has no batteries, no mains connection, no auxiliary power and no
 * therapy cable. A condition the instructor never set is absent.
 */
export const MonitorG1ConditionsSchema = z.strictObject({
  /** The failure of the device's next completed NIBP measurement; absent when none is armed. */
  nextNibpFailure: NibpFailureKindSchema.optional(),
});

/** Conditions an instructor set for a MonitorG1. */
export type MonitorG1Conditions = z.infer<typeof MonitorG1ConditionsSchema>;
