import { z } from "zod";

import { BatteryLevelPercentSchema } from "../../instructor-command.js";
import { NibpFailureKindSchema } from "../../nibp-failure.js";

/**
 * The conditions an instructor has set for a MonitorC3: what battery slot 1 (display
 * module), slot 2 (patient module) and slot 3 (therapy module) hold (a charge in percent or
 * `"absent"`), whether mains power is connected, whether the therapy cable is connected and
 * sound and the failure the next NIBP measurement ends with. A condition the instructor never set
 * is absent: the device keeps the value of its setup profile.
 */
export const MonitorC3ConditionsSchema = z.strictObject({
  /** What battery slot 1, the display module, holds. */
  slot1: BatteryLevelPercentSchema.optional(),
  /** What battery slot 2, the patient module, holds. */
  slot2: BatteryLevelPercentSchema.optional(),
  /** What battery slot 3, the therapy module, holds. */
  slot3: BatteryLevelPercentSchema.optional(),
  /** Whether mains power is connected. */
  mains: z.boolean().optional(),
  /** `true` when the therapy cable is connected and sound, `false` when it is faulty. */
  therapyCable: z.boolean().optional(),
  /** The failure of the device's next completed NIBP measurement; absent when none is armed. */
  nextNibpFailure: NibpFailureKindSchema.optional(),
});

/** Conditions an instructor set for a MonitorC3. */
export type MonitorC3Conditions = z.infer<typeof MonitorC3ConditionsSchema>;
