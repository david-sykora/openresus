import { z } from "zod";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import {
  BatteryLevelPercentSchema,
  SetNextAnalysisOverridePayloadSchema,
} from "../../instructor-command.js";
import { NibpFailureKindSchema } from "../../nibp-failure.js";
import { typedObject } from "../../typed-object.js";
import { SetupProfileSchema } from "./setup-profile.js";

/**
 * Battery well of a MonitorL15, 1 or 2. The instructor's `BatteryWellSchema` is wider (1 to 3,
 * MonitorC3), so the device command keeps its own.
 */
export const MonitorL15BatteryWellSchema = z.union([z.literal(1), z.literal(2)]);

/** Fields of the `setBattery` device command: what a well of the device holds. */
export const DeviceBatteryPayloadSchema = z.strictObject({
  /** Battery well, 1 or 2. */
  well: MonitorL15BatteryWellSchema,
  /** Charge in percent (%), 0 to 100, or `"absent"` when there is no battery in the well. */
  levelPercent: BatteryLevelPercentSchema,
});

/** Fields of the `setAuxPower` device command. */
export const DeviceSetAuxPowerPayloadSchema = z.strictObject({
  /** Whether auxiliary power is connected. */
  on: z.boolean(),
});

/** Fields of the `setTherapyCable` device command. */
export const DeviceSetTherapyCablePayloadSchema = z.strictObject({
  /** `true` when the therapy cable is connected and sound, `false` when it is faulty. */
  connected: z.boolean(),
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
  /** The values, validated by the MonitorL15 setup profile schema. */
  profile: SetupProfileSchema,
});

const SET_BATTERY = typedObject("setBattery", DeviceBatteryPayloadSchema);
const SET_AUX_POWER = typedObject("setAuxPower", DeviceSetAuxPowerPayloadSchema);
const SET_THERAPY_CABLE = typedObject("setTherapyCable", DeviceSetTherapyCablePayloadSchema);
const SET_NEXT_ANALYSIS_OVERRIDE = typedObject(
  "setNextAnalysisOverride",
  SetNextAnalysisOverridePayloadSchema,
);

const SET_NEXT_NIBP_FAILURE = typedObject(
  "setNextNibpFailure",
  DeviceSetNextNibpFailurePayloadSchema,
);
const FAIL_NIBP_NOW = typedObject("failNibpNow", DeviceFailNibpNowPayloadSchema);

/**
 * The commands that set a condition of a MonitorL15 that is not part of the patient (the battery
 * wells, auxiliary power, the therapy cable) or override the next shock advisory decision
 * (`shock`, `noShock` or `auto`, L15-AED-045) or arm or clear the failure of the next NIBP
 * measurement (L15-NBP-006).
 */
export const ConditionCommandSchema = z.discriminatedUnion("type", [
  SET_BATTERY,
  SET_AUX_POWER,
  SET_THERAPY_CABLE,
  SET_NEXT_ANALYSIS_OVERRIDE,
  SET_NEXT_NIBP_FAILURE,
]);

/**
 * A command the server sends to a MonitorL15 (`device:command`), discriminated by `type`: a
 * condition command, `failNibpNow` or `applySetupProfile`.
 */
export const DeviceCommandSchema = z.discriminatedUnion("type", [
  SET_BATTERY,
  SET_AUX_POWER,
  SET_THERAPY_CABLE,
  SET_NEXT_ANALYSIS_OVERRIDE,
  SET_NEXT_NIBP_FAILURE,
  FAIL_NIBP_NOW,
  typedObject("applySetupProfile", ApplySetupProfilePayloadSchema),
]);

/** A condition command of a MonitorL15. */
export type ConditionCommand = z.infer<typeof ConditionCommandSchema>;

/** A command the server sends to a MonitorL15. */
export type DeviceCommand = z.infer<typeof DeviceCommandSchema>;
