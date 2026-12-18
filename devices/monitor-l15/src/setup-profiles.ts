/**
 * The built-in setup profiles of MonitorL15 live in `@openresus/protocol` (ADR
 * 0012); the device keeps its imports through this file.
 */
export {
  MONITOR_L15_SETUP_PROFILES as monitorL15SetupProfiles,
  monitorL15AedPasscodeProfile as aedPasscodeProfile,
  monitorL15AedTrainingProfile as aedTrainingProfile,
  monitorL15AlsTrainingProfile as alsTrainingProfile,
} from "@openresus/protocol";
