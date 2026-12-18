import { z } from "zod";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import { NibpFailureKindSchema } from "../../nibp-failure.js";
import { typedObject } from "../../typed-object.js";
import { SetupProfileSchema } from "./setup-profile.js";

/** Fields of the `setAuxPower` device command: mains power (B8-PWR-040). */
export const DeviceSetAuxPowerPayloadSchema = z.strictObject({
  /** Whether mains power is connected. */
  on: z.boolean(),
});

/** Fields of the `setNextNibpFailure` device command: the failure of the next measurement, `null` clears it. */
export const DeviceSetNextNibpFailurePayloadSchema = z.strictObject({
  /** The failure the next completed measurement ends with; `null` clears the armed failure. */
  kind: NibpFailureKindSchema.nullable(),
});

/** Fields of the `failNibpNow` device command: the running measurement fails (ignored when none runs). */
export const DeviceFailNibpNowPayloadSchema = z.strictObject({
  /** The failure the running measurement ends with. */
  kind: NibpFailureKindSchema,
});

/**
 * Fields of the `applySetupProfile` device command: a snapshot of the values of the profile,
 * not a reference to it, so a later edit of the profile does not change a running device.
 */
export const ApplySetupProfilePayloadSchema = z.strictObject({
  /** Id of the profile the values come from. */
  profileId: SetupProfileIdSchema,
  /** The values, validated by the MonitorB8 setup profile schema. */
  profile: SetupProfileSchema,
});

const SET_AUX_POWER = typedObject("setAuxPower", DeviceSetAuxPowerPayloadSchema);
const SET_NEXT_NIBP_FAILURE = typedObject(
  "setNextNibpFailure",
  DeviceSetNextNibpFailurePayloadSchema,
);

/**
 * The commands that set a condition of a MonitorB8 that is not part of the patient: mains power
 * (B8-PWR-040) and the failure of the next NIBP measurement (B8-NBP-060).
 */
export const ConditionCommandSchema = z.discriminatedUnion("type", [
  SET_AUX_POWER,
  SET_NEXT_NIBP_FAILURE,
]);

/**
 * A command the server sends to a MonitorB8 (`device:command`), discriminated by `type`: a
 * condition command, `failNibpNow` or `applySetupProfile`. There is no battery, therapy cable or
 * analysis override command: the model has none of those parts.
 */
export const DeviceCommandSchema = z.discriminatedUnion("type", [
  SET_AUX_POWER,
  SET_NEXT_NIBP_FAILURE,
  typedObject("failNibpNow", DeviceFailNibpNowPayloadSchema),
  typedObject("applySetupProfile", ApplySetupProfilePayloadSchema),
]);

/** A condition command of a MonitorB8. */
export type ConditionCommand = z.infer<typeof ConditionCommandSchema>;

/** A command the server sends to a MonitorB8. */
export type DeviceCommand = z.infer<typeof DeviceCommandSchema>;
