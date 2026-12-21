import {
  LocalizedTextSchema,
  MAX_CHECKLIST_ITEMS,
  MAX_IMPORT_PROBLEMS,
  MAX_SCENARIO_IMPORT_BYTES,
  PacedVitalsSchema,
  PartialNumericVitalsSchema,
} from "@openresus/protocol";
import {
  AutoMatcherSchema,
  ExtraTaskSchema,
  ExtraTasksSchema,
  FindingSchema,
  MAX_LIST_ITEMS,
  MAX_YAML_DEPTH,
  MAX_YAML_TOKENS,
  PatientConditionSchema,
  PhasePatientSchema,
  PhaseSchema,
  ScenarioFileSchema,
  ScenarioPatientSchema,
  TaskConditionSchema,
  TaskSchema,
  TimeConditionSchema,
  TransitionSchema,
} from "@openresus/scenario-engine/authoring";

import type { TableSource } from "./scenario-format-model.js";
import type { LimitRow } from "./scenario-format-render.js";

const BYTES_PER_KIB = 1024;

/**
 * The maps of the scenario file in the order of the page. Every schema is the one the import
 * checks, so a field that is added or changed shows in the tables after `pnpm data:gen`.
 */
export const FORMAT_SOURCES: readonly TableSource[] = [
  {
    kind: "object",
    title: "Top level",
    purpose: "the whole file: one map with the story of one patient",
    schema: ScenarioFileSchema,
  },
  {
    kind: "object",
    title: "Patient",
    purpose: "the patient of the whole scenario",
    schema: ScenarioPatientSchema,
  },
  {
    kind: "object",
    title: "Phase",
    purpose:
      "one phase of the story: the state of the patient, the tasks of the team and the ways on",
    schema: PhaseSchema,
  },
  {
    kind: "object",
    title: "Phase patient",
    purpose: "what the patient is like when the phase starts; the values apply at once",
    schema: PhasePatientSchema,
  },
  {
    kind: "object",
    title: "Task",
    purpose: "a task of the team in a phase; it becomes an item of the evaluation",
    schema: TaskSchema,
  },
  {
    kind: "object",
    title: "Extra-task group",
    purpose: "a group of tasks that belong to no phase, for example communication",
    schema: ExtraTasksSchema,
  },
  {
    kind: "object",
    title: "Extra task",
    purpose: "a task of an extra-task group; like a task of a phase, but with no deadline",
    schema: ExtraTaskSchema,
  },
  {
    kind: "union",
    title: "Transition",
    purpose:
      "a way from a phase to a later phase; `source` says what starts it and `condition` holds the details",
    discriminator: "source",
    schema: TransitionSchema,
    options: TransitionSchema.options,
  },
  {
    kind: "union",
    title: "Matcher",
    purpose:
      "an action of the device that a task or a transition with source `monitor` waits for; `type` says which",
    discriminator: "type",
    schema: AutoMatcherSchema,
    options: AutoMatcherSchema.options,
  },
  {
    kind: "object",
    title: "Task condition",
    purpose: "the `condition` of a transition with source `task`",
    schema: TaskConditionSchema,
  },
  {
    kind: "object",
    title: "Patient condition",
    purpose: "the `condition` of a transition with source `patient`",
    schema: PatientConditionSchema,
  },
  {
    kind: "object",
    title: "Time condition",
    purpose: "the `condition` of a transition with source `time`",
    schema: TimeConditionSchema,
  },
  {
    kind: "object",
    title: "Finding",
    purpose: "something the team could examine in a phase",
    schema: FindingSchema,
  },
  {
    kind: "object",
    title: "Text",
    purpose: "a short text in one or more languages; every text of the file has this form",
    schema: LocalizedTextSchema,
    typeName: "text",
  },
  {
    kind: "object",
    title: "Vitals",
    purpose: "the numeric vitals of the patient; every one is optional",
    schema: PartialNumericVitalsSchema,
  },
  {
    kind: "object",
    title: "Paced vitals",
    purpose: "the vitals of a patient whose paced beats give a pulse; all three are required",
    schema: PacedVitalsSchema,
  },
];

/** The limits of the file and of the upload that no schema holds. */
export const FORMAT_LIMITS: readonly LimitRow[] = [
  {
    limit: "Tasks in the file",
    value: String(MAX_CHECKLIST_ITEMS),
    appliesTo: "the tasks of all phases and all extra-task groups together",
  },
  {
    limit: "Size of the file",
    value: `${String(MAX_SCENARIO_IMPORT_BYTES / BYTES_PER_KIB)} KiB`,
    appliesTo: "the text of an uploaded file in UTF-8",
  },
  {
    limit: "Tokens of the YAML text",
    value: String(MAX_YAML_TOKENS),
    appliesTo: "words, indentations, line ends and indicators of an uploaded file",
  },
  {
    limit: "Nesting",
    value: String(MAX_YAML_DEPTH),
    appliesTo: "open collections and values at one place of an uploaded file",
  },
  {
    limit: "Items in a list",
    value: String(MAX_LIST_ITEMS),
    appliesTo: "every list of an uploaded file, before the limits of the tables apply",
  },
  {
    limit: "Problems listed",
    value: String(MAX_IMPORT_PROBLEMS),
    appliesTo: "the answer to an upload and the output of the check command; the rest is counted",
  },
];
