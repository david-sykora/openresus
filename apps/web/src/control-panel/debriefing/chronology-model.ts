import { deviceStateRow } from "@openresus/timeline";
import type {
  CriterionEvaluation,
  DeviceStateRow,
  PacingRow,
  TimelineItem,
  TimelineSource,
} from "@openresus/timeline";

import { timeWord } from "../checklist/evidence-text.js";
import { deviceTitle } from "../shell/device-title.js";
import { deviceStateText } from "./device-state-text.js";
import { formatEntry } from "./entry-formatters.js";

import type { CategoryModel } from "../checklist/checklist-categories.js";
import type { FormatContext } from "./formatter-support.js";

/** What kind of entry a row shows; it decides what a tap on the row opens (DB-05). */
export type ChronologyKind = "manual" | "mark" | "other";

/** One line of the chronological list (DB-04). */
export interface ChronologyRow {
  /** `seq` of the entry the row comes from. */
  readonly seq: number;
  /** Identifies the row in the list: the `seq`, with the pacing event for a derived pacing row. */
  readonly key: string;
  /** The run time, or the preparation word. */
  readonly timeText: string;
  /** The translated one-line text of the entry. */
  readonly text: string;
  /** What is shown at the right: the letters of the categories the entry is evidence for, else the source. */
  readonly tag: string;
  /** `letters` when the entry is evidence of a criterion (or is a mark), `source` otherwise. */
  readonly tagKind: "letters" | "source";
  /** An entry the instructor wrote by hand (bold). */
  readonly manual: boolean;
  readonly kind: ChronologyKind;
  /** The criterion a mark is about. */
  readonly criterionId: string | undefined;
  readonly retracted: boolean;
  readonly edited: boolean;
  /** The comments on the entry, in the order they were written. */
  readonly annotations: readonly string[];
}

/** What {@link chronologyRows} reads besides the timeline. */
export interface ChronologyInput {
  readonly context: FormatContext;
  readonly items: readonly TimelineItem[];
  readonly categories: readonly CategoryModel[];
  readonly evaluations: readonly CriterionEvaluation[];
  /**
   * The derived pacing rows (`pacingRows`, read up to the current session time or the end of the
   * run). They stand in for the raw `pacingChanged` entries, which are not rows (NX-03).
   */
  readonly pacing: readonly PacingRow[];
  /** "Only A–E": only evidence of a criterion and the marks. */
  readonly onlyAssessment: boolean;
}

function letterOf(categories: readonly CategoryModel[], criterionId: string): string | undefined {
  return categories.find((category) =>
    category.criteria.some((criterion) => criterion.id === criterionId),
  )?.letter;
}

/** The letters of the categories each entry is evidence for, by `seq`, in category order. */
function evidenceLetters(
  categories: readonly CategoryModel[],
  evaluations: readonly CriterionEvaluation[],
): ReadonlyMap<number, readonly string[]> {
  const letters = new Map<number, string[]>();
  for (const evaluation of evaluations) {
    const letter = letterOf(categories, evaluation.criterionId);
    if (evaluation.evidenceSeq === null || letter === undefined) {
      continue;
    }
    const known = letters.get(evaluation.evidenceSeq) ?? [];
    if (!known.includes(letter)) {
      letters.set(evaluation.evidenceSeq, [...known, letter]);
    }
  }
  return letters;
}

function sourceWord(context: FormatContext, source: TimelineSource): string {
  const { t } = context;
  switch (source.kind) {
    case "device": {
      const instance = source.deviceInstanceId;
      const device = context.devices.find((candidate) => candidate.deviceInstanceId === instance);
      return device === undefined
        ? t("controlPanel.debriefing.chronology.source.device")
        : deviceTitle(device, context.modelNameOf);
    }
    case "entry":
      return t("controlPanel.debriefing.chronology.source.entry");
    case "instructor":
      return t("controlPanel.debriefing.chronology.source.instructor");
    case "server":
      return t("controlPanel.debriefing.chronology.source.server");
    default: {
      const unexpected: never = source;
      return unexpected;
    }
  }
}

/** What a row of a device state shows as its source: "patient" for what the patient did, else the source of the entry. */
function stateSourceWord(
  context: FormatContext,
  state: DeviceStateRow | null,
  source: TimelineSource,
): string {
  return state?.sourceLabel === "patient"
    ? context.t("controlPanel.debriefing.chronology.source.patient")
    : sourceWord(context, source);
}

function kindOf(item: TimelineItem): ChronologyKind {
  if (item.entry.type === "recordEvent") {
    return "manual";
  }
  return item.entry.type === "markCriterion" ? "mark" : "other";
}

function criterionOf(item: TimelineItem): string | undefined {
  return item.entry.type === "markCriterion" ? item.entry.payload.criterionId : undefined;
}

/**
 * The device-state rows of the record and whether the list names the model of the reporting
 * device: only when the rows come from two models (CC-14).
 */
interface DeviceStates {
  /** The device-state row of each timeline item, by `seq`. */
  readonly ofItem: ReadonlyMap<number, DeviceStateRow | null>;
  /** The device-state row of each derived pacing row. */
  readonly ofPacing: ReadonlyMap<PacingRow, DeviceStateRow | null>;
  readonly showModel: boolean;
}

function deviceStatesOf(input: ChronologyInput): DeviceStates {
  const { deviceModels } = input.context;
  const options = deviceModels === undefined ? {} : { deviceModels };
  const ofItem = new Map(input.items.map((item) => [item.seq, deviceStateRow(item, options)]));
  const ofPacing = new Map(input.pacing.map((row) => [row, deviceStateRow(row, options)]));
  const models = new Set(
    [...ofItem.values(), ...ofPacing.values()].flatMap((state) =>
      state?.deviceId === undefined ? [] : [state.deviceId],
    ),
  );
  return { ofItem, ofPacing, showModel: models.size > 1 };
}

/** The text of a device-state row, with " · <model>" when the list names the models (CC-14). */
function stateText(context: FormatContext, state: DeviceStateRow, showModel: boolean): string {
  const text = deviceStateText(context.t, state);
  return showModel && state.deviceId !== undefined
    ? context.t("controlPanel.debriefing.entry.deviceModelSuffix", {
        text,
        model: context.modelNameOf(state.deviceId),
      })
    : text;
}

function rowOf(
  input: ChronologyInput,
  states: DeviceStates,
  letters: ReadonlyMap<number, readonly string[]>,
  item: TimelineItem,
): ChronologyRow {
  const { context, categories } = input;
  const criterionId = criterionOf(item);
  const markLetter = criterionId === undefined ? undefined : letterOf(categories, criterionId);
  const found = markLetter === undefined ? (letters.get(item.seq) ?? []) : [markLetter];
  // Sync, analysis, NIBP and capture are device-state rows: their text and source come from that
  // row, not from the entry.
  const state = states.ofItem.get(item.seq) ?? null;
  return {
    seq: item.seq,
    key: String(item.seq),
    timeText: timeWord(context, item.timeMs),
    text: state === null ? formatEntry(context, item) : stateText(context, state, states.showModel),
    tag: found.length > 0 ? found.join(" ") : stateSourceWord(context, state, item.source),
    tagKind: found.length > 0 ? "letters" : "source",
    manual: item.entry.type === "recordEvent",
    kind: kindOf(item),
    criterionId,
    retracted: item.retracted,
    edited: item.edited,
    annotations: item.annotations.map((annotation) => annotation.text),
  };
}

/**
 * The row of a derived pacing event. It carries the notes on the `pacingChanged` entry it comes
 * from (not on the closing "set" row), so a note on that entry does not vanish from the list.
 */
function pacingRowOf(input: ChronologyInput, states: DeviceStates, row: PacingRow): ChronologyRow {
  const { context } = input;
  const state = states.ofPacing.get(row) ?? null;
  const source = input.items.find((item) => item.seq === row.sourceSeq);
  return {
    seq: row.sourceSeq,
    key: `${String(row.sourceSeq)}-${row.kind}`,
    timeText: timeWord(context, row.timeMs),
    text: state === null ? "" : stateText(context, state, states.showModel),
    tag: sourceWord(context, { kind: "device", deviceInstanceId: row.deviceInstanceId }),
    tagKind: "source",
    manual: false,
    kind: "other",
    criterionId: undefined,
    // Only a recorded event or a mark can be taken back or edited; a device entry only gets notes.
    retracted: false,
    edited: false,
    annotations: row.kind === "set" ? [] : (source?.annotations.map((note) => note.text) ?? []),
  };
}

/** A row with the effective time and `seq` it is ordered by. */
interface PlacedRow {
  readonly timeMs: number;
  readonly seq: number;
  readonly row: ChronologyRow;
}

function byTimeThenSeq(left: PlacedRow, right: PlacedRow): number {
  const byTime = left.timeMs - right.timeMs;
  return byTime === 0 ? left.seq - right.seq : byTime;
}

function samePacingRow(row: PacingRow, other: PacingRow | undefined): boolean {
  return (
    row.kind === other?.kind &&
    row.timeMs === other.timeMs &&
    row.sourceSeq === other.sourceSeq &&
    row.deviceInstanceId === other.deviceInstanceId
  );
}

/**
 * Tells whether two lists of derived pacing rows are the same rows, so the chronological list is
 * not rebuilt every second just because the session time moved (TS-70).
 *
 * @param left - One list of `pacingRows`.
 * @param right - The other.
 */
export function samePacingRows(left: readonly PacingRow[], right: readonly PacingRow[]): boolean {
  return (
    left.length === right.length && left.every((row, index) => samePacingRow(row, right.at(index)))
  );
}

/**
 * The rows of the chronological list in the order of the timeline (effective time, then `seq`).
 * Every folded item is a row, except a `pacingChanged` entry: the pacing events derived from them
 * (`pacingRows`) are rows in its place (NX-03). "Only A–E" keeps only the entries that are evidence
 * of a criterion and the marks (DB-04).
 *
 * @param input - The timeline, the categories, the evaluation and the filter.
 * @returns The rows.
 */
export function chronologyRows(input: ChronologyInput): readonly ChronologyRow[] {
  const letters = evidenceLetters(input.categories, input.evaluations);
  const states = deviceStatesOf(input);
  const entries: readonly PlacedRow[] = input.items
    .filter((item) => item.entry.type !== "pacingChanged")
    .map((item) => ({
      timeMs: item.timeMs,
      seq: item.seq,
      row: rowOf(input, states, letters, item),
    }));
  const pacing: readonly PlacedRow[] = input.pacing.map((row) => ({
    timeMs: row.timeMs,
    seq: row.sourceSeq,
    row: pacingRowOf(input, states, row),
  }));
  return [...entries, ...pacing]
    .sort(byTimeThenSeq)
    .map((placed) => placed.row)
    .filter((row) => !input.onlyAssessment || row.tagKind === "letters" || row.kind === "mark");
}
