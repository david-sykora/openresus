/**
 * Exports of the ECG pathology: the presets, the value of a `setEcgPathology` command and the field
 * of the patient snapshot. The package entry re-exports this file.
 *
 * @packageDocumentation
 */
export {
  DEFAULT_ECG_PATHOLOGY_STAGE,
  ECG_PATHOLOGY_PRESETS,
  ECG_PATHOLOGY_VALUE_MESSAGE,
  EcgPathologyLeadSchema,
  EcgPathologyPresetSchema,
  EcgPathologySchema,
  EcgPathologyStageSchema,
  EcgPathologyValueSchema,
  NO_ECG_PATHOLOGY,
  STEMI_PRESETS,
  isStemiPreset,
  isValidEcgPathologyValue,
} from "./ecg-pathology.js";
export type {
  EcgPathology,
  EcgPathologyGroup,
  EcgPathologyLead,
  EcgPathologyPreset,
  EcgPathologyPresetId,
  EcgPathologyPresetInfo,
  EcgPathologyStDirection,
  EcgPathologyStRange,
  EcgPathologyStage,
  EcgPathologyValue,
} from "./ecg-pathology.js";
