import { z } from "zod";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import { NibpFailureKindSchema } from "../../nibp-failure.js";
import { typedObject } from "../../typed-object.js";
import { SetupProfileSchema } from "./setup-profile.js";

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
 * Fields of the `applySetupProfile` device command: a snapshot of the profile, not a reference to
 * it. The profile of a MonitorG1 is empty (G1-SET-001, G1-SET-004).
 */
export const ApplySetupProfilePayloadSchema = z.strictObject({
  /** Id of the profile the values come from. */
  profileId: SetupProfileIdSchema,
  /** The values, validated by the MonitorG1 setup profile schema. */
  profile: SetupProfileSchema,
});

const SET_NEXT_NIBP_FAILURE = typedObject(
  "setNextNibpFailure",
  DeviceSetNextNibpFailurePayloadSchema,
);

/** The only command that sets a condition of a MonitorG1: the failure of the next NIBP measurement. */
export const ConditionCommandSchema = z.discriminatedUnion("type", [SET_NEXT_NIBP_FAILURE]);

/**
 * A command the server sends to a MonitorG1 (`device:command`), discriminated by `type`: exactly
 * `applySetupProfile`, `setNextNibpFailure` and `failNibpNow` (G1-PLT-040). There is no
 * auxiliary-power, battery, therapy-cable or analysis-override command.
 */
export const DeviceCommandSchema = z.discriminatedUnion("type", [
  SET_NEXT_NIBP_FAILURE,
  typedObject("failNibpNow", DeviceFailNibpNowPayloadSchema),
  typedObject("applySetupProfile", ApplySetupProfilePayloadSchema),
]);

/** A condition command of a MonitorG1. */
export type ConditionCommand = z.infer<typeof ConditionCommandSchema>;

/** A command the server sends to a MonitorG1. */
export type DeviceCommand = z.infer<typeof DeviceCommandSchema>;
