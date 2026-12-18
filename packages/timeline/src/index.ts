/**
 * The run record as a pure function of the event log: the built-in event catalogue, the evaluation
 * of a checklist against a run, and the fold that turns the log into the timeline of a run.
 *
 * @packageDocumentation
 */
export { BUILTIN_EVENT_CATALOGUE } from "./builtin-event-catalogue.js";
export { doseTextOf, formatDose, localizeDoseText, parseDoseText } from "./dose-text.js";
export { findBuiltinCatalogueItem, findCatalogueItem } from "./lookup.js";
export { foldCategoryNotes } from "./category-notes.js";
export { deviceStateRow } from "./fold-device-state.js";
export { drugTally } from "./drug-tally.js";
export { evaluateChecklist, matchesChecklistMatcher } from "./evaluate-checklist.js";
export { foldTimeline } from "./fold-timeline.js";
export { keyTimes } from "./key-times.js";
export { scenarioTimes } from "./scenario-times.js";
export { pauseIntervals, pausedBetween } from "./pauses.js";
export { PACING_SET_DELAY_MS, pacingRows } from "./pacing-rows.js";
export type {
  DeviceStateContext,
  DeviceStateLabelKey,
  DeviceStateLabelName,
  DeviceStateParams,
  DeviceStateRow,
  DeviceStateRowKind,
  PacingEventKind,
  PacingMode,
  PacingRow,
  PacingRowKind,
  PacingRowsOptions,
} from "./device-state-types.js";
export type { PauseInterval } from "./pauses.js";
export type { PhaseInstance, ScenarioEnd, ScenarioTimes } from "./scenario-times.js";
export type { CriterionEvaluation, CriterionSource, CriterionState } from "./evaluate-checklist.js";
export type {
  AdrenalineKeyTime,
  FirstShockKeyTime,
  KeyTime,
  KeyTimes,
  RunLength,
  ShockSummary,
} from "./key-times.js";
export type {
  CategoryNote,
  DeviceTimelineSource,
  DrugTallyRow,
  EntryTimelineSource,
  FoldTimelineOptions,
  InstructorTimelineSource,
  ServerTimelineSource,
  TimelineAnnotation,
  TimelineItem,
  TimelineRecord,
  TimelineRevision,
  TimelineSource,
} from "./timeline-types.js";
