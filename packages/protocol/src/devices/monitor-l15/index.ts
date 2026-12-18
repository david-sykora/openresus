/**
 * The content schemas of MonitorL15 that the server validates: the setup
 * profile and the built-in setup profiles and the device commands (ADR 0012).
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
  MonitorL15BatteryWellSchema,
} from "./device-commands.js";
export type { ConditionCommand, DeviceCommand } from "./device-commands.js";
export { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
export type { SetupProfile } from "./setup-profile.js";
export {
  aedPasscodeProfile,
  aedTrainingProfile,
  alsTrainingProfile,
  monitorL15SetupProfiles,
} from "./setup-profiles.js";
export {
  MONITOR_L15_MAX_PACING_RATE_PPM,
  MONITOR_L15_MIN_PACING_RATE_PPM,
  SETUP_LANGUAGES,
} from "./setup-values.js";
export type { EcgLead } from "./setup-values.js";
