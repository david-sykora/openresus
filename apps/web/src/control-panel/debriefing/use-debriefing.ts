import { createSignal } from "solid-js";

import type { RhythmSummary } from "@openresus/protocol";

import { createChecklistState } from "../checklist/use-checklist.js";
import { createRunClock } from "../shell/run-clock.js";
import { createChronology } from "./use-chronology.js";
import { createCorrections } from "./use-corrections.js";
import { createRunSummary } from "./use-run-summary.js";

import type { ChecklistState } from "../checklist/use-checklist.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ChronologyRow } from "./chronology-model.js";
import type { FormatContext } from "./formatter-support.js";
import type { KeyTileModel } from "./key-time-model.js";
import type { PresetRhythm, TimelineModel } from "./timeline-model.js";
import type { Corrections } from "./use-corrections.js";
import type { Accessor } from "solid-js";

/** What {@link createDebriefingState} needs. */
export interface DebriefingInput {
  readonly client: InstructorSessionClient;
  /** The rhythm catalogue, for the names and the colours of the timeline. */
  readonly rhythms: readonly RhythmSummary[];
  /** The presets, for the rhythm a preset sets on the timeline. */
  readonly presets: readonly PresetRhythm[];
  /** The panel is joined to the session. */
  readonly enabled: Accessor<boolean>;
}

/** Which half the compact layout shows (DB-04, compact segmented control). */
export type DebriefingPane = "assessment" | "chronology";

/** The state of the debriefing (DB-02..DB-05). */
export interface DebriefingState {
  /** The evaluation: rows, notes and marks, as in the panel "Tasks". */
  readonly checklist: ChecklistState;
  readonly corrections: Corrections;
  readonly context: Accessor<FormatContext>;
  readonly tiles: Accessor<readonly KeyTileModel[]>;
  /** The lanes of the run timeline; `undefined` before the run started (CR-26). */
  readonly timeline: Accessor<TimelineModel | undefined>;
  /** "Course: …" under the lanes; `undefined` without a scenario (DB-01). */
  readonly course: Accessor<string | undefined>;
  /** "met 3/12 · late 1" over the accordion; `undefined` without a scenario (DB-01). */
  readonly summary: Accessor<string | undefined>;
  /** "from a file · <file name>" for a run of an imported scenario; `undefined` for any other run (SI-69). */
  readonly importedFrom: Accessor<string | undefined>;
  /** The rows of the chronological list with the "Only A–E" filter applied. */
  readonly rows: Accessor<readonly ChronologyRow[]>;
  readonly onlyAssessment: Accessor<boolean>;
  readonly setOnlyAssessment: (value: boolean) => void;
  /** The half shown in the compact layout. */
  readonly pane: Accessor<DebriefingPane>;
  readonly setPane: (pane: DebriefingPane) => void;
  /** The run is over; the late-entry sheet then sits on the bottom edge. */
  readonly ended: Accessor<boolean>;
}

/**
 * Creates the state of the debriefing from the event log: the key-time tiles, the evaluation of
 * the checklist, the rows of the chronological list and the corrections. Everything is derived from
 * the folded timeline, so it updates while the run goes and keeps working after it ends (DB-02).
 */
export function createDebriefingState(input: DebriefingInput): DebriefingState {
  const checklist = createChecklistState({ client: input.client, enabled: input.enabled });
  const runClock = createRunClock(input.client);
  const [onlyAssessment, setOnlyAssessment] = createSignal(false);
  const [pane, setPane] = createSignal<DebriefingPane>("assessment");
  const chronology = createChronology({
    client: input.client,
    data: checklist,
    nowMs: checklist.nowMs,
    clock: runClock,
    onlyAssessment,
  });
  const summary = createRunSummary({
    client: input.client,
    checklist,
    runClock,
    rhythms: input.rhythms,
    presets: input.presets,
  });
  return {
    checklist,
    ...summary,
    corrections: createCorrections({
      client: input.client,
      items: checklist.items,
      ready: checklist.ready,
    }),
    context: chronology.context,
    rows: chronology.rows,
    onlyAssessment,
    setOnlyAssessment,
    pane,
    setPane,
    ended: () => input.client.sessionState()?.run.phase === "ended",
  };
}
