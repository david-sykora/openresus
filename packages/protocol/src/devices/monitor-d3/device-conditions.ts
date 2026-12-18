import { z } from "zod";

import { BatteryLevelPercentSchema } from "../../instructor-command.js";
import { NibpFailureKindSchema } from "../../nibp-failure.js";

/**
 * The conditions an instructor has set for a MonitorD3 (D3-PWR-040, D3-SET-042, D3-NBP-040): what the
 * battery slot holds (a charge in percent or `"absent"`), whether mains power is connected, whether
 * the pads cable is plugged in and the failure the next NIBP measurement ends with. A condition
 * the instructor never set is absent: the device keeps the value of its setup profile.
 */
export const MonitorD3ConditionsSchema = z.strictObject({
  /** What the battery slot holds. */
  slot1: BatteryLevelPercentSchema.optional(),
  /** Whether mains power is connected. */
  mains: z.boolean().optional(),
  /** `true` when the pads cable is plugged into the therapy port, `false` when it is not. */
  therapyCable: z.boolean().optional(),
  /** The failure of the device's next completed NIBP measurement; absent when none is armed. */
  nextNibpFailure: NibpFailureKindSchema.optional(),
});

/** Conditions an instructor set for a MonitorD3. */
export type MonitorD3Conditions = z.infer<typeof MonitorD3ConditionsSchema>;
