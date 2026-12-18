/**
 * Exports for the monitor models: the device action fields that MonitorC3 adds, the kinds, the
 * capabilities and the action limits of the device models. The package entry re-exports this file.
 *
 * @packageDocumentation
 */
export {
  CheckedCprMetronomePayloadSchema,
  METRONOME_PATTERN_MESSAGE,
  MetronomePatientSchema,
  PacerPauseKindSchema,
  SyncModeSchema,
  hasMetronomePattern,
} from "./device-action.js";
export type {
  MetronomePatient,
  MetronomePatternFields,
  PacerPauseKind,
  SyncMode,
} from "./device-action.js";
export { MONITOR_CAPABILITIES, hasTherapy, monitorCapabilitiesOf } from "./device-capabilities.js";
export type { MonitorCapabilities } from "./device-capabilities.js";
export { DEVICE_ACTION_LIMITS, deviceActionLimitsOf } from "./device-action-limits.js";
export type { DeviceActionLimits, NumberRange } from "./device-action-limits.js";
export { DEVICE_KINDS, deviceKindOf } from "./device-kind.js";
export type { DeviceKind } from "./device-kind.js";
