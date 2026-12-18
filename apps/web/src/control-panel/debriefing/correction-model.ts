import { EntryDoseTextSchema, EntryTextSchema, SessionTimeMsSchema } from "@openresus/protocol";
import type { InstructorCommand } from "@openresus/protocol";
import { findBuiltinCatalogueItem } from "@openresus/timeline";
import type { TimelineItem } from "@openresus/timeline";

import { parseRunTime } from "../events/parse-run-time.js";
import { formatRunTime } from "../shell/format-run-time.js";
import { runMsAt, sessionMsAtRunMs } from "../shell/run-clock.js";

import type { RunClock } from "../shell/run-clock.js";

interface AmendTag {
  readonly type: "amendEvent";
}

/** An `amendEvent` command. */
export type AmendCommand = Extract<InstructorCommand, AmendTag>;

/** The fields of "Edit entry" as the instructor sees and types them. */
export interface CorrectionFields {
  /** The run time, `m:ss`; empty for an entry from preparation. */
  readonly time: string;
  readonly dose: string;
  readonly text: string;
}

/** Which fields the dialog offers for an entry (DB-05): time always, dose for drugs, text for notes and free-text items. */
export interface CorrectionShape {
  readonly time: boolean;
  readonly dose: boolean;
  readonly text: boolean;
}

/** Why a field cannot be saved. */
export type FieldProblem = "format" | "range" | "empty";

/** The problem of each field that has one. */
export interface CorrectionProblems {
  readonly time?: FieldProblem;
  readonly dose?: FieldProblem;
  readonly text?: FieldProblem;
}

/** What "Save" would do. */
export interface CorrectionPlan {
  /** The amendment with the changed fields only; `undefined` when nothing changed or a field has a problem. */
  readonly command: AmendCommand | undefined;
  readonly problems: CorrectionProblems;
}

/** What {@link planCorrection} reads. */
export interface CorrectionInput {
  readonly item: TimelineItem;
  /** The run clock: the start of the run and its pauses; run times leave out paused time. */
  readonly clock: RunClock;
  /** The current session time. */
  readonly nowMs: number;
  readonly fields: CorrectionFields;
}

/**
 * Which fields the dialog offers for a manual entry.
 *
 * @param item - A `recordEvent` item.
 * @returns The fields.
 */
export function correctionShape(item: TimelineItem): CorrectionShape {
  const id = item.record?.catalogueItemId ?? null;
  const catalogueItem = id === null ? undefined : findBuiltinCatalogueItem(id);
  return {
    time: true,
    dose: catalogueItem?.category === "drug",
    text: catalogueItem === undefined || catalogueItem.freeText === true,
  };
}

/** The run time of an item for the field, without paused time; empty before the run started. */
function runTimeField(timeMs: number, clock: RunClock): string {
  return clock.startedAtMs === null || timeMs < clock.startedAtMs
    ? ""
    : formatRunTime(runMsAt(clock, timeMs));
}

/**
 * The values the dialog starts with: the run time, the dose and the text of the entry as they are
 * now.
 *
 * @param item - A `recordEvent` item.
 * @param clock - The run clock; its start is `null` in preparation.
 * @returns The fields.
 */
export function initialFields(item: TimelineItem, clock: RunClock): CorrectionFields {
  return {
    time: runTimeField(item.timeMs, clock),
    dose: item.record?.doseText ?? "",
    text: item.record?.text ?? "",
  };
}

/** What one field of the form comes to: nothing, a new value or a problem. */
interface FieldOutcome<TValue> {
  readonly value?: TValue;
  readonly problem?: FieldProblem;
}

function timeOutcome(input: CorrectionInput): FieldOutcome<number> {
  const { fields, clock, item, nowMs } = input;
  if (fields.time === runTimeField(item.timeMs, clock)) {
    return {};
  }
  const runMs = parseRunTime(fields.time);
  if (clock.startedAtMs === null || runMs === undefined) {
    return { problem: fields.time.trim() === "" ? "empty" : "format" };
  }
  const atMs = sessionMsAtRunMs(clock, runMs);
  if (atMs > Math.floor(nowMs)) {
    return { problem: "range" };
  }
  return atMs === item.timeMs ? {} : { value: atMs };
}

function textOutcome(
  typed: string,
  before: string | null,
  isValid: (value: string) => boolean,
): FieldOutcome<string> {
  const value = typed.trim();
  if (value === (before ?? "")) {
    return {};
  }
  return isValid(value) ? { value } : { problem: "empty" };
}

function isDose(value: string): boolean {
  return EntryDoseTextSchema.safeParse(value).success;
}

function isText(value: string): boolean {
  return EntryTextSchema.safeParse(value).success;
}

/** The outcome of each field the entry offers. */
interface Outcomes {
  readonly time: FieldOutcome<number>;
  readonly dose: FieldOutcome<string>;
  readonly text: FieldOutcome<string>;
}

function outcomesOf(input: CorrectionInput): Outcomes {
  const shape = correctionShape(input.item);
  const { record } = input.item;
  return {
    time: shape.time ? timeOutcome(input) : {},
    dose: shape.dose ? textOutcome(input.fields.dose, record?.doseText ?? null, isDose) : {},
    text: shape.text ? textOutcome(input.fields.text, record?.text ?? null, isText) : {},
  };
}

function problemsOf(outcomes: Outcomes): CorrectionProblems {
  return {
    ...(outcomes.time.problem === undefined ? {} : { time: outcomes.time.problem }),
    ...(outcomes.dose.problem === undefined ? {} : { dose: outcomes.dose.problem }),
    ...(outcomes.text.problem === undefined ? {} : { text: outcomes.text.problem }),
  };
}

function commandOf(seq: number, outcomes: Outcomes): AmendCommand | undefined {
  const { time, dose, text } = outcomes;
  if (time.value === undefined && dose.value === undefined && text.value === undefined) {
    return undefined;
  }
  return {
    type: "amendEvent",
    targetSeq: seq,
    ...(time.value === undefined ? {} : { occurredAtMs: SessionTimeMsSchema.parse(time.value) }),
    ...(dose.value === undefined ? {} : { doseText: dose.value }),
    ...(text.value === undefined ? {} : { text: text.value }),
  };
}

/**
 * Works out what "Save" sends: only the fields that changed (DB-05). A field with a problem stops
 * the save, and so does a dialog where nothing changed.
 *
 * @param input - The entry, the run, the time and what was typed.
 * @returns The amendment, or the problems.
 */
export function planCorrection(input: CorrectionInput): CorrectionPlan {
  const outcomes = outcomesOf(input);
  const problems = problemsOf(outcomes);
  const stopped = Object.keys(problems).length > 0;
  return { command: stopped ? undefined : commandOf(input.item.seq, outcomes), problems };
}
