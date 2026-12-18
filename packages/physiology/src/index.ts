/**
 * Patient model: rhythm catalogue interface, vitals, trends and action effects
 * (pure).
 *
 * @packageDocumentation
 */
export { applyCommand } from "./apply-command.js";
export { hemodynamicsPresetId } from "./hemodynamics.js";
export type { PatientCommand } from "./apply-command.js";
export { applyDeviceAction } from "./apply-device-action.js";
export { createPatientCatalogue } from "./catalogue/create-patient-catalogue.js";
export type { CatalogueSource, RhythmCatalogue } from "./catalogue/create-patient-catalogue.js";
export {
  GENERATOR_IDS,
  GENERATOR_PARAM_SPECS,
  PresetDefinitionSchema,
  RhythmDefinitionSchema,
  findCatalogueProblems,
  findGeneratorProblems,
} from "./catalogue/index.js";
export type {
  CataloguePreset,
  CatalogueRhythm,
  GeneratorKey,
  PresetDefinitionInput,
  RhythmDefinitionInput,
  VitalSteps,
} from "./catalogue/index.js";
export type {
  FlagChanges,
  PatientCatalogue,
  PresetDefinition,
  RateRange,
  RhythmDefinition,
} from "./catalogue.js";
export type { PatientContext } from "./context.js";
export {
  DEFAULT_CPR_QUALITY,
  DEFAULT_PULSE_THRESHOLD_MMHG,
  createPatientState,
} from "./patient-state.js";
export type { PacingDemand, PatientState, PatientStateInit, StateFlags } from "./patient-state.js";
export { POST_SHOCK_ISOELECTRIC_PAUSE_MS, isRhythmChanging } from "./post-shock-pause.js";
export { PhysiologyError } from "./physiology-error.js";
export type { PhysiologyErrorCode } from "./physiology-error.js";
export { updateRespiration } from "./respiration.js";
export { isBreathing, respirationSeed } from "./respiration-state.js";
export type { RespirationState } from "./respiration-state.js";
export type { RhythmOptions } from "./rhythm.js";
export { updateRhythmRate } from "./rhythm-rate.js";
export type { RateFollow } from "./rate-follow.js";
export { createSnapshot } from "./snapshot.js";
export { activeTrends } from "./trends.js";
export type { ActiveTrend } from "./trends.js";
export { DEFAULT_EASING, evaluateVital } from "./vital-target.js";
export type { VitalEasing, VitalTarget } from "./vital-target.js";
export { NUMERIC_VITAL_KEYS, withoutHeartRate } from "./vital-values.js";
export type { NumericVitalKey, VitalRecord, VitalTargets, VitalValues } from "./vital-values.js";
