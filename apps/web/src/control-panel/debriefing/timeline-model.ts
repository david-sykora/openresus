import type { Translator } from "@openresus/i18n";
import { resolveLocalizedText } from "@openresus/protocol";
import type { RhythmSummary, TextLocale } from "@openresus/protocol";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";
import { findBuiltinCatalogueItem } from "@openresus/timeline";
import type { PhaseInstance, TimelineItem } from "@openresus/timeline";

import { formatRunTime } from "../shell/format-run-time.js";
import { eventName, rhythmName } from "../shell/message-keys.js";
import { runMsAt } from "../shell/run-clock.js";
import { phaseLaneKind } from "./scenario-course.js";

import type { RunClock } from "../shell/run-clock.js";
import type { PhaseLaneKind } from "./scenario-course.js";

/** Translates one key. */
type Translate = Translator["t"];

/** A span of a lane, in run milliseconds. */
export interface TimelineSpan {
  readonly startMs: number;
  readonly endMs: number;
}

/** A span of the rhythm lane: named, and perfusing or not (CR-26). */
export interface RhythmSpan extends TimelineSpan {
  readonly name: string;
  readonly perfusing: boolean;
}

/** A point on a lane: a shock or a drug, with its run time. */
export interface TimelineMark {
  readonly atMs: number;
  /** The drug name; empty for a shock. */
  readonly name: string;
}

/** A phase of the scenario on the lane "Phases": its title and how it is tinted (DB-01). */
export interface PhaseSpan extends TimelineSpan {
  readonly title: string;
  readonly kind: PhaseLaneKind;
}

/** What the "Run timeline" card draws (CR-26, DB-01). */
export interface TimelineModel {
  /** The length of the axis: the run time at the end of the run, or now. */
  readonly lengthMs: number;
  /** The phases of the scenario, in the order they were entered; empty without a scenario (no lane). */
  readonly phases: readonly PhaseSpan[];
  /** The run times the patient was changed by hand during the scenario (a tick on the rhythm lane). */
  readonly overrides: readonly number[];
  readonly rhythms: readonly RhythmSpan[];
  readonly cpr: readonly TimelineSpan[];
  readonly shocks: readonly TimelineMark[];
  readonly drugs: readonly TimelineMark[];
  /** The run time of the first ROSC; `undefined` when there is none. */
  readonly roscMs: number | undefined;
}

/** The course of the scenario that {@link timelineModel} lays out in the lane "Phases". */
export interface ScenarioLaneInput {
  readonly instances: readonly PhaseInstance[];
  /** The session times the patient was changed by hand. */
  readonly overrides: readonly number[];
  /** The scenario file, for the tint of each phase; `undefined` gives every phase the plain tint. */
  readonly definition: ScenarioDefinition | undefined;
}

/** What the rhythm lane needs of a preset: its id and the rhythm it sets, if it sets one. */
export interface PresetRhythm {
  readonly id: string;
  readonly rhythmId?: string | undefined;
}

/** What {@link timelineModel} reads. */
export interface TimelineInput {
  readonly t: Translate;
  /** The language of the viewer, for the titles of the phases the entries carry in every language. */
  readonly locale: TextLocale;
  /** The folded timeline of the whole log. */
  readonly items: readonly TimelineItem[];
  /** The run start, the pauses and the end; the times leave out the pauses (RP-03). */
  readonly clock: RunClock;
  /** The session time now, the end of the axis while the run goes. */
  readonly nowMs: number;
  /** The catalogue of rhythms, for the names and whether a rhythm is perfusing. */
  readonly rhythms: readonly RhythmSummary[];
  /** The presets with the rhythm each sets, for a preset applied by hand or as a shock outcome. */
  readonly presets: readonly PresetRhythm[];
  /** The rhythm of the patient now, for a record that does not say what the run started with. */
  readonly currentRhythmId: string | undefined;
  /** The course of the scenario; none for a session without one. */
  readonly scenario?: ScenarioLaneInput | undefined;
}

/** One change of rhythm in the record, at a session time. */
interface RhythmChange {
  readonly timeMs: number;
  readonly rhythmId: string;
}

function byTimeThenSeq(left: TimelineItem, right: TimelineItem): number {
  const byTime = left.timeMs - right.timeMs;
  return byTime === 0 ? left.seq - right.seq : byTime;
}

/** The rhythm an entry sets: `setRhythm`, a preset with a rhythm and the outcome of a shock. */
function rhythmOf(item: TimelineItem, presets: readonly PresetRhythm[]): string | undefined {
  const { entry } = item;
  const presetRhythm = (presetId: string): string | undefined =>
    presets.find((preset) => preset.id === presetId)?.rhythmId;
  if (entry.type === "setRhythm") {
    return entry.payload.rhythmId;
  }
  if (entry.type === "applyPreset") {
    // With its vitals only, a preset keeps the rhythm.
    return entry.payload.vitalsOnly === true ? undefined : presetRhythm(entry.payload.presetId);
  }
  if (entry.type !== "shockOutcomeApplied") {
    return undefined;
  }
  const { outcome } = entry.payload;
  if (outcome.kind === "rhythm") {
    return outcome.rhythmId;
  }
  return outcome.kind === "preset" ? presetRhythm(outcome.presetId) : undefined;
}

/**
 * The rhythm changes of the record: `setRhythm`, a preset that sets a rhythm, applied by hand or
 * as the outcome of a shock, and the rhythm a shock outcome applied.
 */
function rhythmChanges(
  items: readonly TimelineItem[],
  presets: readonly PresetRhythm[],
): readonly RhythmChange[] {
  return items.flatMap((item): readonly RhythmChange[] => {
    const rhythmId = rhythmOf(item, presets);
    return rhythmId === undefined ? [] : [{ timeMs: item.timeMs, rhythmId }];
  });
}

function spanOf(
  rhythms: readonly RhythmSummary[],
  t: Translate,
  rhythmId: string,
  startMs: number,
  endMs: number,
): RhythmSpan {
  const summary = rhythms.find((rhythm) => rhythm.id === rhythmId);
  return {
    startMs,
    endMs,
    name: summary === undefined ? rhythmId : (rhythmName(t, summary.labelKey) ?? rhythmId),
    perfusing: summary?.category === "perfusing",
  };
}

/**
 * The rhythm lane: the rhythm at the start of the run first (the last change before the start), then
 * each change up to the end of the axis. The rhythm of the patient now stands in only for a record
 * that has no rhythm change at all; when the first change comes during the run, the lane is empty
 * up to it, because what the run started with is not in the record. A preset sets the rhythm of
 * its `rhythmId`; a preset without one, or applied with its vitals only, keeps the rhythm.
 */
function rhythmSpans(input: TimelineInput, lengthMs: number): readonly RhythmSpan[] {
  const { clock, rhythms, t } = input;
  const startedAtMs = clock.startedAtMs ?? 0;
  const changes = [...rhythmChanges(input.items, input.presets)].sort(
    (left, right) => left.timeMs - right.timeMs,
  );
  const before = changes.filter((change) => change.timeMs <= startedAtMs);
  const during = changes.filter((change) => change.timeMs > startedAtMs);
  const first =
    before.at(-1)?.rhythmId ?? (changes.length === 0 ? input.currentRhythmId : undefined);
  const points = [
    ...(first === undefined ? [] : [{ rhythmId: first, atMs: 0 }]),
    ...during.map((change) => ({ rhythmId: change.rhythmId, atMs: runMsAt(clock, change.timeMs) })),
  ];
  return points.map((point, index) =>
    spanOf(rhythms, t, point.rhythmId, point.atMs, points.at(index + 1)?.atMs ?? lengthMs),
  );
}

/** The CPR spans: from a `setFlags` that put CPR on to the one that put it off, or to the end. */
function cprSpans(input: TimelineInput, lengthMs: number): readonly TimelineSpan[] {
  const spans: TimelineSpan[] = [];
  let startMs: number | undefined;
  for (const item of [...input.items].sort(byTimeThenSeq)) {
    const { entry } = item;
    if (entry.type !== "setFlags" || entry.payload.flags.cprInProgress === undefined) {
      continue;
    }
    const atMs = runMsAt(input.clock, item.timeMs);
    if (entry.payload.flags.cprInProgress && startMs === undefined) {
      startMs = atMs;
    } else if (!entry.payload.flags.cprInProgress && startMs !== undefined) {
      spans.push({ startMs, endMs: atMs });
      startMs = undefined;
    }
  }
  return startMs === undefined ? spans : [...spans, { startMs, endMs: lengthMs }];
}

/** The drugs given, by their run time; a drug of the catalogue only. */
function drugMarks(input: TimelineInput): readonly TimelineMark[] {
  return [...input.items].sort(byTimeThenSeq).flatMap((item): readonly TimelineMark[] => {
    const id = item.record?.catalogueItemId;
    const catalogueItem =
      id === undefined || id === null ? undefined : findBuiltinCatalogueItem(id);
    if (item.retracted || catalogueItem?.category !== "drug") {
      return [];
    }
    return [
      {
        atMs: runMsAt(input.clock, item.timeMs),
        name: eventName(input.t, catalogueItem.labelKey) ?? id ?? "",
      },
    ];
  });
}

/** The lane "Phases": one span per phase the run entered, up to the time it was left or the end of the axis. */
function phaseSpans(input: TimelineInput, lengthMs: number): readonly PhaseSpan[] {
  const { scenario, clock } = input;
  if (scenario === undefined) {
    return [];
  }
  return scenario.instances.map((instance) => ({
    startMs: runMsAt(clock, instance.enteredAtMs),
    endMs: instance.leftAtMs === null ? lengthMs : runMsAt(clock, instance.leftAtMs),
    title:
      instance.title === null
        ? instance.phaseId
        : resolveLocalizedText(instance.title, input.locale),
    kind: phaseLaneKind(scenario.definition, instance.phaseId),
  }));
}

/**
 * The model of the run timeline (CR-26): the lanes Phases (with a scenario), Rhythm, CPR, Shocks
 * and Drugs over a minute axis from 0:00 to the end of the run (or now). Every time is a run time
 * without paused time. A pure function of the record.
 *
 * @param input - The record, the clock and the catalogues.
 * @returns The lanes; `undefined` before the run started.
 */
export function timelineModel(input: TimelineInput): TimelineModel | undefined {
  const { clock } = input;
  if (clock.startedAtMs === null) {
    return undefined;
  }
  const lengthMs = runMsAt(clock, clock.endedAtMs ?? input.nowMs);
  const live = input.items.filter((item) => !item.retracted);
  const rosc = live.find((item) => item.record?.catalogueItemId === "rosc");
  return {
    lengthMs,
    phases: phaseSpans(input, lengthMs),
    overrides: (input.scenario?.overrides ?? []).map((atMs) => runMsAt(clock, atMs)),
    rhythms: rhythmSpans({ ...input, items: live }, lengthMs),
    cpr: cprSpans({ ...input, items: live }, lengthMs),
    shocks: live
      .filter((item) => item.entry.type === "defibrillate")
      .map((item) => ({ atMs: runMsAt(clock, item.timeMs), name: "" })),
    drugs: drugMarks({ ...input, items: live }),
    roscMs: rosc === undefined ? undefined : runMsAt(clock, rosc.timeMs),
  };
}

/** The label of a minute on the axis, "2:00" (CR-26). */
export function axisLabel(minute: number): string {
  return formatRunTime(minute * 60_000);
}
