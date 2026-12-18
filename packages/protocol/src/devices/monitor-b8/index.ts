/**
 * The content schemas of MonitorB8 that the server validates: the setup profile and the built-in
 * setup profiles, the status, the conditions and the device commands (ADR 0012).
 */
export {
  ApplySetupProfilePayloadSchema,
  ConditionCommandSchema,
  DeviceCommandSchema,
  DeviceFailNibpNowPayloadSchema,
  DeviceSetAuxPowerPayloadSchema,
  DeviceSetNextNibpFailurePayloadSchema,
} from "./device-commands.js";
export type { ConditionCommand, DeviceCommand } from "./device-commands.js";
export { MonitorB8ConditionsSchema } from "./device-conditions.js";
export type { MonitorB8Conditions } from "./device-conditions.js";
export {
  MonitorB8NibpIntervalMinSchema,
  MonitorB8NibpStatusSchema,
  MonitorB8StatusSchema,
} from "./device-status.js";
export type { MonitorB8NibpStatus, MonitorB8Status } from "./device-status.js";
export { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
export type { SetupProfile } from "./setup-profile.js";
export {
  alarmTrainingProfile,
  alsTrainingProfile,
  monitorB8SetupProfiles,
} from "./setup-profiles.js";
export { B8_LANGUAGES, B8_NIBP_CYCLE_TIMES_MIN } from "./setup-values.js";
