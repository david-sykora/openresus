import { z } from "zod";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import {
  BatteryLevelPercentSchema,
  BatteryWellSchema,
  SetNextAnalysisOverridePayloadSchema,
} from "../../instructor-command.js";
import { NibpFailureKindSchema } from "../../nibp-failure.js";
import { typedObject } from "../../typed-object.js";
import { SetupProfileSchema } from "./setup-profile.js";

/** Fields of the `setBattery` device command: what a battery slot of the device holds. */
export const DeviceBatteryPayloadSchema = z.strictObject({
  /** Battery slot; a MonitorD3 has well 1 only, the server refuses well 2 and 3. */
  well: BatteryWellSchema,
  /** Charge in percent (%), 0 to 100, or `"absent"` when there is no battery in the slot. */
  levelPercent: BatteryLevelPercentSchema,
});

/** Fields of the `setAuxPower` device command: mains power. */
export const DeviceSetAuxPowerPayloadSchema = z.strictObject({
  /** Whether mains power is connected. */
  on: z.boolean(),
});

/** Fields of the `setTherapyCable` device command (D3-SET-042). */
export const DeviceSetTherapyCablePayloadSchema = z.strictObject({
  /** `true` when the pads cable is plugged into the therapy port, `false` when it is not. */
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
  /** The values, validated by the MonitorD3 setup profile schema. */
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

/**
 * The commands that set a condition of a MonitorD3 that is not part of the patient (the battery
 * slot, mains power, the pads cable), override the next shock advisory decision (D3-AED-034) or
 * arm or clear the failure of the next NIBP measurement (D3-NBP-040).
 */
export const ConditionCommandSchema = z.discriminatedUnion("type", [
  SET_BATTERY,
  SET_AUX_POWER,
  SET_THERAPY_CABLE,
  SET_NEXT_ANALYSIS_OVERRIDE,
  SET_NEXT_NIBP_FAILURE,
]);

/**
 * A command the server sends to a MonitorD3 (`device:command`), discriminated by `type`: a
 * condition command, `failNibpNow` or `applySetupProfile`.
 */
export const DeviceCommandSchema = z.discriminatedUnion("type", [
  SET_BATTERY,
  SET_AUX_POWER,
  SET_THERAPY_CABLE,
  SET_NEXT_ANALYSIS_OVERRIDE,
  SET_NEXT_NIBP_FAILURE,
  typedObject("failNibpNow", DeviceFailNibpNowPayloadSchema),
  typedObject("applySetupProfile", ApplySetupProfilePayloadSchema),
]);

/** A condition command of a MonitorD3. */
export type ConditionCommand = z.infer<typeof ConditionCommandSchema>;

/** A command the server sends to a MonitorD3. */
export type DeviceCommand = z.infer<typeof DeviceCommandSchema>;
