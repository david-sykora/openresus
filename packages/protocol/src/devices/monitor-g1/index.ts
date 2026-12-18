/**
 * The content schemas of MonitorG1 that the server validates: the (empty) setup profile and the
 * built-in setup profiles, the status, the conditions and the device commands (ADR 0012).
 */
export {
  ApplySetupProfilePayloadSchema,
  ConditionCommandSchema,
  DeviceCommandSchema,
  DeviceFailNibpNowPayloadSchema,
  DeviceSetNextNibpFailurePayloadSchema,
} from "./device-commands.js";
export type { ConditionCommand, DeviceCommand } from "./device-commands.js";
export { MonitorG1ConditionsSchema } from "./device-conditions.js";
export type { MonitorG1Conditions } from "./device-conditions.js";
export {
  MonitorG1NibpStatusSchema,
  MonitorG1PacerStatusSchema,
  MonitorG1StatusSchema,
  MonitorG1SyncSchema,
} from "./device-status.js";
export type {
  MonitorG1NibpStatus,
  MonitorG1PacerStatus,
  MonitorG1Status,
  MonitorG1Sync,
} from "./device-status.js";
export { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
export type { SetupProfile } from "./setup-profile.js";
export { alsTrainingProfile, monitorG1SetupProfiles } from "./setup-profiles.js";
export {
  G1_ENERGIES_J,
  MONITOR_G1_DEFAULT_ENERGY_J,
  MONITOR_G1_MAX_PACING_CURRENT_MA,
  MONITOR_G1_MAX_PACING_RATE_PPM,
  MONITOR_G1_MIN_PACING_RATE_PPM,
} from "./setup-values.js";
