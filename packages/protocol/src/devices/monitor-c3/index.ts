/**
 * The content schemas of MonitorC3 that the server validates: the setup profile and the built-in
 * setup profiles, the status, the conditions and the device commands (ADR 0012).
 */
export {
  ApplySetupProfilePayloadSchema,
  ConditionCommandSchema,
  DeviceBatteryPayloadSchema,
  DeviceCommandSchema,
  DeviceFailNibpNowPayloadSchema,
  DeviceSetAuxPowerPayloadSchema,
  DeviceSetNextNibpFailurePayloadSchema,
  DeviceSetTherapyCablePayloadSchema,
} from "./device-commands.js";
export type { ConditionCommand, DeviceCommand } from "./device-commands.js";
export { MonitorC3ConditionsSchema } from "./device-conditions.js";
export type { MonitorC3Conditions } from "./device-conditions.js";
export {
  MONITOR_C3_MAX_PACING_CURRENT_MA,
  MonitorC3BatteriesSchema,
  MonitorC3ModeSchema,
  MonitorC3NibpIntervalMinSchema,
  MonitorC3NibpStatusSchema,
  MonitorC3PacerStatusSchema,
  MonitorC3StatusSchema,
  MonitorC3SyncSchema,
} from "./device-status.js";
export type {
  MonitorC3Batteries,
  MonitorC3Mode,
  MonitorC3NibpStatus,
  MonitorC3PacerStatus,
  MonitorC3Status,
  MonitorC3Sync,
} from "./device-status.js";
export { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
export type { SetupProfile } from "./setup-profile.js";
export {
  aedTrainingProfile,
  alsTrainingProfile,
  monitorC3SetupProfiles,
} from "./setup-profiles.js";
export { C3_ENERGIES_J, C3_LANGUAGES, C3_NIBP_INTERVALS_MIN } from "./setup-values.js";
