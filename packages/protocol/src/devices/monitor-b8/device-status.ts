import { z } from "zod";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import { B8_NIBP_CYCLE_TIMES_MIN } from "./setup-values.js";

/** NIBP cycle time in minutes (B8-SET-120) or `null` for NIBP Auto off. */
export const MonitorB8NibpIntervalMinSchema = z.union([
  z.literal(B8_NIBP_CYCLE_TIMES_MIN),
  z.null(),
]);

/** NIBP of a MonitorB8 as the status reports it (B8-NBP-060). */
export const MonitorB8NibpStatusSchema = z.strictObject({
  /** Whether a measurement is running. */
  measuring: z.boolean(),
  /** Cycle time of NIBP Auto in minutes; `null` is off. */
  intervalMin: MonitorB8NibpIntervalMinSchema,
});

/**
 * Status a MonitorB8 reports (B8-PWR-047): whether the device is switched on, the active and the
 * pending setup profile and mains at all times, and NIBP while switched on. There is no battery,
 * energy, shock, synchronisation or pacer field: the model has no therapy and no batteries.
 */
export const MonitorB8StatusSchema = z.strictObject({
  /** Whether the device is on. */
  powered: z.boolean(),
  /** Id of the setup profile that is active. */
  setupProfileId: SetupProfileIdSchema,
  /** Id of a profile waiting for the next power-on; absent when none is waiting. */
  pendingSetupProfileId: SetupProfileIdSchema.optional(),
  /** Whether mains power is connected; always present. */
  mains: z.boolean(),
  /** NIBP: whether it is measuring and the cycle time. Absent while the device is off. */
  nibp: MonitorB8NibpStatusSchema.optional(),
});

/** NIBP part of the status of a MonitorB8. */
export type MonitorB8NibpStatus = z.infer<typeof MonitorB8NibpStatusSchema>;

/** Status of a MonitorB8. */
export type MonitorB8Status = z.infer<typeof MonitorB8StatusSchema>;
