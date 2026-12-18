/**
 * The content schemas of MonitorD3 that the server validates: the setup profile and the built-in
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
export { MonitorD3ConditionsSchema } from "./device-conditions.js";
export type { MonitorD3Conditions } from "./device-conditions.js";
export {
  MonitorD3BatteriesSchema,
  MonitorD3ModeSchema,
  MonitorD3NibpIntervalMinSchema,
  MonitorD3NibpStatusSchema,
  MonitorD3PacerStatusSchema,
  MonitorD3StatusSchema,
  MonitorD3SyncSchema,
} from "./device-status.js";
export type {
  MonitorD3Batteries,
  MonitorD3Mode,
  MonitorD3NibpStatus,
  MonitorD3PacerStatus,
  MonitorD3Status,
  MonitorD3Sync,
} from "./device-status.js";
export { factoryProfile } from "./setup-factory.js";
export { SetupProfileSchema } from "./setup-profile.js";
export type { SetupProfile } from "./setup-profile.js";
export {
  aedTrainingProfile,
  alsTrainingProfile,
  monitorD3SetupProfiles,
} from "./setup-profiles.js";
export {
  D3_ENERGIES_J,
  D3_LANGUAGES,
  D3_NIBP_INTERVALS_MIN,
  MONITOR_D3_MAX_PACING_CURRENT_MA,
  MONITOR_D3_MAX_PACING_RATE_PPM,
  MONITOR_D3_MIN_PACING_RATE_PPM,
} from "./setup-values.js";
