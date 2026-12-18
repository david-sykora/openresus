/**
 * Exports of the schemas of the scenario model: the phase and transition vocabulary, the
 * payloads of the scenario commands and of the server-written scenario entries, the progress view
 * model and the localized text. The package entry re-exports this file.
 *
 * @packageDocumentation
 */
export { PhaseIdSchema } from "./catalogue-ids.js";
export type { PhaseId } from "./catalogue-ids.js";
export {
  MAX_LOCALIZED_TEXT_LENGTH,
  LocalizedTextSchema,
  TEXT_LOCALES,
  TextLocaleSchema,
  resolveLocalizedText,
} from "./localized-text.js";
export type { CompleteLocalizedText, LocalizedText, TextLocale } from "./localized-text.js";
export {
  MAX_PHASE_TRANSITIONS,
  MAX_SCENARIO_PHASES,
  MAX_TRANSITION_REASON_LENGTH,
  PhaseEntryCauseSchema,
  ScenarioEndCauseSchema,
  ScenarioMsSchema,
  ScenarioPatientCommandSchema,
  ScenarioRefusalReasonSchema,
  ScenarioStatusSchema,
  TRANSITION_HOLD_MS,
  TransitionDismissCauseSchema,
  TransitionIndexSchema,
  TransitionModeSchema,
  TransitionSourceSchema,
} from "./scenario-model.js";
export type {
  PhaseEntryCause,
  ScenarioEndCause,
  ScenarioPatientCommand,
  ScenarioRefusalReason,
  ScenarioStatus,
  TransitionDismissCause,
  TransitionMode,
  TransitionSource,
} from "./scenario-model.js";
export {
  FireTransitionPayloadSchema,
  GoToPhasePayloadSchema,
  SelectScenarioPayloadSchema,
  SetTransitionModePayloadSchema,
} from "./scenario-commands.js";
export {
  ScenarioEndedPayloadSchema,
  ScenarioModeChangedPayloadSchema,
  ScenarioPatientOverriddenPayloadSchema,
  ScenarioPatientReappliedPayloadSchema,
  ScenarioPhaseEnteredPayloadSchema,
  ScenarioSelectedPayloadSchema,
  ScenarioTransitionDismissedPayloadSchema,
  ScenarioTransitionProposedPayloadSchema,
} from "./scenario-entries.js";
export type {
  ScenarioEndedPayload,
  ScenarioModeChangedPayload,
  ScenarioPatientOverriddenPayload,
  ScenarioPatientReappliedPayload,
  ScenarioPhaseEnteredPayload,
  ScenarioSelectedPayload,
  ScenarioTransitionDismissedPayload,
  ScenarioTransitionProposedPayload,
} from "./scenario-entries.js";
export type {
  FireTransitionPayload,
  GoToPhasePayload,
  SelectScenarioPayload,
  SetTransitionModePayload,
} from "./scenario-commands.js";
export {
  CurrentPhaseProgressSchema,
  ExtraCategoryProgressSchema,
  MAX_EXTRA_CATEGORIES,
  MAX_PROGRESS_TASKS,
  MAX_PROGRESS_TEXT_LENGTH,
  PendingProgressSchema,
  PhaseProgressSchema,
  PhaseStateSchema,
  ProgressSummarySchema,
  ProposalProgressSchema,
  ScenarioProgressSchema,
  TaskProgressSchema,
  TaskStateSchema,
  TransitionProgressSchema,
} from "./scenario-progress.js";
export type {
  PhaseProgress,
  ScenarioProgress,
  TaskProgress,
  TransitionProgress,
} from "./scenario-progress.js";
export { InstructorLocaleSchema } from "./instructor-locale.js";
export type { InstructorLocale } from "./instructor-locale.js";
export {
  ImportedDefinitionSchema,
  ImportedScenarioSchema,
  ImportedScenariosResponseSchema,
  MAX_IMPORT_FILE_NAME_LENGTH,
  MAX_IMPORT_ISSUE_TEXT_LENGTH,
  MAX_IMPORT_PROBLEMS,
  MAX_IMPORT_WARNINGS,
  MAX_SCENARIO_IMPORT_BYTES,
  SCENARIO_IMPORT_BODY_LIMIT_BYTES,
  STORED_IMPORT_FILE_NAME_LENGTH,
  ScenarioImportAnswerSchema,
  ScenarioImportImportedAnswerSchema,
  ScenarioImportInvalidAnswerSchema,
  ScenarioImportIssueSchema,
  ScenarioImportProblemSchema,
  ScenarioImportRequestSchema,
  ScenarioImportedPayloadSchema,
} from "./scenario-import.js";
export type {
  ImportedScenario,
  ImportedScenariosResponse,
  ScenarioImportAnswer,
  ScenarioImportImportedAnswer,
  ScenarioImportInvalidAnswer,
  ScenarioImportIssue,
  ScenarioImportProblem,
  ScenarioImportRequest,
  ScenarioImportedPayload,
} from "./scenario-import.js";
