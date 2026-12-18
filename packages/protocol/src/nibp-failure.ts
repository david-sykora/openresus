import { z } from "zod";

import { DeviceInstanceIdSchema } from "./identifiers.js";

/** Why a NIBP measurement fails, in the order of L15-NBP-006. */
export const NIBP_FAILURE_KINDS = [
  "weakPulse",
  "motion",
  "timeOut",
  "overpressure",
  "airLeak",
] as const;

/**
 * Why a NIBP measurement of a MonitorL15 fails (L15-NBP-006): `weakPulse`, `motion`, `timeOut`,
 * `overpressure` or `airLeak`. Failures come only from the instructor.
 */
export const NibpFailureKindSchema = z.enum(NIBP_FAILURE_KINDS);

/** Fields of the `setNextNibpFailure` instructor command. */
export const SetNextNibpFailurePayloadSchema = z.strictObject({
  /** The device whose next completed measurement fails. */
  deviceInstanceId: DeviceInstanceIdSchema,
  /** The failure the next measurement of that device ends with; `null` clears the armed failure. */
  kind: NibpFailureKindSchema.nullable(),
});

/** Fields of the `failNibpNow` instructor command. */
export const FailNibpNowPayloadSchema = z.strictObject({
  /** The device whose running measurement fails. */
  deviceInstanceId: DeviceInstanceIdSchema,
  /** The failure the running measurement ends with. */
  kind: NibpFailureKindSchema,
});

/** Why a NIBP measurement fails. */
export type NibpFailureKind = z.infer<typeof NibpFailureKindSchema>;
