import { z } from "zod";

import { NibpFailureKindSchema } from "../../nibp-failure.js";

/**
 * The conditions an instructor has set for a MonitorB8 (B8-PWR-040, B8-NBP-060): whether mains
 * power is connected and the failure the next NIBP measurement ends with. The model has no
 * batteries and no therapy cable. A condition the instructor never set is absent: the device
 * keeps the value of its setup profile.
 */
export const MonitorB8ConditionsSchema = z.strictObject({
  /** Whether mains power is connected. */
  mains: z.boolean().optional(),
  /** The failure of the device's next completed NIBP measurement; absent when none is armed. */
  nextNibpFailure: NibpFailureKindSchema.optional(),
});

/** Conditions an instructor set for a MonitorB8. */
export type MonitorB8Conditions = z.infer<typeof MonitorB8ConditionsSchema>;
