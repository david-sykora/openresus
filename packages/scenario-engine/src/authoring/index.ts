/**
 * Authoring entry of the scenario engine: the schema, the validator, the compilation, the texts and
 * the engine. It does not contain the generated built-in scenarios, so the data codegen can import
 * it before any generated file exists.
 *
 * @packageDocumentation
 */
export { compileChecklist, checklistIdOf } from "../compile-checklist.js";
export { currentPhase } from "../current-phase.js";
export { ScenarioEngineError } from "../errors.js";
export type { ScenarioEngineErrorCode } from "../errors.js";
export {
  IMPORT_ID_HEX_DIGITS,
  IMPORT_ID_PREFIX,
  IMPORT_PLACEHOLDER_ID,
  canonicalJson,
  checkImportedScenario,
  importedScenarioId,
  parseImportedDefinition,
  withImportedId,
} from "../import-scenario.js";
export type { ImportCheck } from "../import-scenario.js";
export { MAX_LIST_ITEMS, MAX_YAML_DEPTH, MAX_YAML_TOKENS } from "../import-limits.js";
export { normalizeImportedTexts } from "../import-texts.js";
export type { NormalizedImport } from "../import-texts.js";
export { initialState } from "../initial-state.js";
export {
  ScenarioListItemSchema,
  ScenarioListResponseSchema,
  ScenarioLocaleQuerySchema,
  ScenarioLocaleSchema,
  listItemOf,
} from "../list-item.js";
export type { ScenarioListItem } from "../list-item.js";
export { localizeScenario } from "../localize.js";
export type {
  LocalizedExtraTasks,
  LocalizedPatient,
  LocalizedPhase,
  LocalizedScenario,
  LocalizedTask,
  LocalizedTransition,
} from "../localize.js";
export { phaseEffects } from "../phase-entry.js";
export { progress } from "../progress.js";
export { scenarioEntryOf } from "../recorded-entry.js";
export { replay } from "../replay.js";
export {
  lockedDevicesOf,
  matcherAction,
  requiredDeviceActions,
  unsupportedActions,
} from "../required-actions.js";
export {
  AutoMatcherSchema,
  ExtraTaskSchema,
  ExtraTasksSchema,
  FindingSchema,
  PatientConditionSchema,
  PhasePatientSchema,
  PhaseSchema,
  SCENARIO_CATEGORIES,
  SCENARIO_SCHEMA_VERSION,
  ScenarioFileSchema,
  ScenarioPatientSchema,
  TaskConditionSchema,
  TaskSchema,
  TimeConditionSchema,
  TransitionSchema,
} from "../schema.js";
export type {
  AutoMatcher,
  ScenarioCategory,
  ScenarioDefinition,
  ScenarioExtraTasks,
  ScenarioFileInput,
  ScenarioPhase,
  ScenarioTask,
  ScenarioTransition,
} from "../schema.js";
export { step } from "../step.js";
export { summarizeScenario } from "../summarize.js";
export type { ScenarioSummary } from "../summarize.js";
export { formatDuration } from "../time-text.js";
export { SCENARIO_ERROR_CODES, SCENARIO_ISSUE_CODES, SCENARIO_WARNING_CODES } from "../issues.js";
export type {
  IssueParamValue,
  ScenarioErrorCode,
  ScenarioIssue,
  ScenarioIssueCode,
  ScenarioWarningCode,
} from "../issues.js";
export { validateScenario } from "../validate.js";
export type { ScenarioValidation } from "../validate.js";
export type { ScenarioReferences } from "../validate-references.js";
export type {
  CommandInput,
  EngineInput,
  EngineState,
  EntryInput,
  PendingTransition,
  ScenarioCommand,
  ScenarioEffect,
  ScenarioEntry,
  ScenarioEntryOf,
  StartedInput,
  StepResult,
  TickInput,
  TickVitals,
  TransitionProposal,
} from "../engine-types.js";
