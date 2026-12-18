/**
 * Exports of the schemas that carry the state an instructor needs: the run, the
 * device labels, the conditions of the devices, the active trends and the armed shock outcome. The
 * package entry re-exports this file.
 *
 * @packageDocumentation
 */
export { DeviceLabelSchema, MAX_DEVICE_LABEL_LENGTH } from "./device-label.js";
export type { DeviceLabel } from "./device-label.js";
export { RunPhaseSchema, RunStateSchema } from "./run.js";
export type { RunPhase, RunState } from "./run.js";
export {
  DEVICE_CONDITION_SCHEMAS,
  DeviceConditionsEnvelopeSchema,
  MonitorL15ConditionsSchema,
  deviceConditionsEnvelope,
} from "./device-conditions.js";
export type {
  DeviceConditionsEnvelope,
  DeviceConditionsEnvelopeFields,
  DeviceConditionsEnvelopeOf,
  DeviceConditionsEnvelopeShape,
  MonitorL15Conditions,
} from "./device-conditions.js";
export { PatientTrendSchema, PatientTrendsSchema, TrendVitalSchema } from "./patient-trends.js";
export type { PatientTrend, PatientTrends, TrendVital } from "./patient-trends.js";
export { DEVICE_REMOVED_MESSAGE } from "./errors.js";
export { DeviceRemovedSchema } from "./device-removed.js";
export type { DeviceRemoved } from "./device-removed.js";
export {
  MAX_ISOELECTRIC_PAUSE_MS,
  PresetShockOutcomeSchema,
  RhythmShockOutcomeSchema,
  SetNextShockOutcomePayloadSchema,
  ShockOutcomeAppliedPayloadSchema,
  ShockOutcomeSchema,
  ShockStateSchema,
  UnchangedShockOutcomeSchema,
} from "./shock-outcome.js";
export type { ShockOutcome, ShockState } from "./shock-outcome.js";
