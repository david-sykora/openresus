import { createMemo } from "solid-js";

import type { RhythmSummary } from "@openresus/protocol";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";
import { keyTimes } from "@openresus/timeline";
import type { CriterionEvaluation, KeyTimes } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { useTextLocale } from "../../i18n/use-text-locale.js";
import { scenarioDefinition } from "../checklist/scenario-checklist.js";
import { keyTaskTiles, keyTiles } from "./key-time-model.js";
import { courseText, keyTasksOf } from "./scenario-course.js";
import { timelineModel } from "./timeline-model.js";

import type { ChecklistState } from "../checklist/use-checklist.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { RunClock } from "../shell/run-clock.js";
import type { Translate } from "./formatter-support.js";
import type { KeyTileModel } from "./key-time-model.js";
import type { PresetRhythm, ScenarioLaneInput, TimelineModel } from "./timeline-model.js";
import type { Accessor } from "solid-js";

/** What {@link createRunSummary} reads. */
export interface RunSummaryInput {
  readonly client: InstructorSessionClient;
  readonly checklist: ChecklistState;
  readonly runClock: Accessor<RunClock>;
  /** The rhythm catalogue, for the names and the colours of the timeline. */
  readonly rhythms: readonly RhythmSummary[];
  /** The presets, for the rhythm a preset sets on the timeline. */
  readonly presets: readonly PresetRhythm[];
}

/** The top of the Debriefing: the tiles, the timeline, and what a scenario adds to them. */
export interface RunSummary {
  readonly tiles: Accessor<readonly KeyTileModel[]>;
  /** The lanes of the run timeline; `undefined` before the run started (CR-26). */
  readonly timeline: Accessor<TimelineModel | undefined>;
  /** "Course: …" under the lanes; `undefined` without a scenario (DB-01). */
  readonly course: Accessor<string | undefined>;
  /** "met 3/12 · late 1" over the accordion; `undefined` without a scenario (DB-01). */
  readonly summary: Accessor<string | undefined>;
  /** "from a file · <file name>" for a run of an imported scenario; `undefined` for any other run (SI-69). */
  readonly importedFrom: Accessor<string | undefined>;
}

/** "met 3/12 · late 1": the tasks met, all tasks, and the tasks met late. */
function totalsText(t: Translate, evaluations: readonly CriterionEvaluation[]): string {
  return t("controlPanel.debriefing.summary.total", {
    met: evaluations.filter((evaluation) => evaluation.state === "met").length,
    total: evaluations.length,
    late: evaluations.filter((evaluation) => evaluation.late).length,
  });
}

/** "from a file · <file name>" for the scenario of the run when the training imported it from a file (SI-69). */
function importedFromOf(
  client: InstructorSessionClient,
  t: Translate,
  scenario: Accessor<ScenarioDefinition | undefined>,
): Accessor<string | undefined> {
  return createMemo((): string | undefined => {
    const id = scenario()?.id;
    const fileName = id === undefined ? undefined : client.imports.entryOf(id)?.fileName;
    return fileName === undefined
      ? undefined
      : t("controlPanel.debriefing.importedFrom", { file: fileName });
  });
}

/** The lane of the phases: the phases entered, for a session with a scenario only. */
function scenarioLane(
  definition: ScenarioDefinition | undefined,
  times: KeyTimes | undefined,
): ScenarioLaneInput | undefined {
  return definition === undefined || times === undefined
    ? undefined
    : { instances: times.phases, overrides: times.overrides, definition };
}

/**
 * The key-time tiles (and one per key task of a scenario), the timeline with the lane of the
 * phases, the line about the course and the summary of the checklist, all derived from the folded
 * log (DB-01, DB-02, CR-26).
 *
 * @param input - The client, the checklist state, the run clock and the rhythm catalogue.
 */
export function createRunSummary(input: RunSummaryInput): RunSummary {
  const { t } = useTranslator();
  const textLocale = useTextLocale();
  const { client, checklist, runClock } = input;
  const scenario = createMemo((): ScenarioDefinition | undefined => {
    const id = checklist.checklist()?.id;
    return id === undefined ? undefined : scenarioDefinition(id);
  });
  const times = createMemo((): KeyTimes | undefined => {
    const run = client.sessionState()?.run;
    return run === undefined ? undefined : keyTimes(checklist.items(), run, checklist.nowMs());
  });
  const tiles = createMemo((): readonly KeyTileModel[] => {
    const current = times();
    if (current === undefined) {
      return [];
    }
    return [
      ...keyTiles(t, current),
      ...keyTaskTiles(t, {
        tasks: keyTasksOf(scenario(), textLocale()),
        evaluations: checklist.evaluations(),
        scenarioStartMs: current.scenarioStartMs,
        pauses: runClock().pauses,
      }),
    ];
  });
  const timeline = createMemo((): TimelineModel | undefined =>
    timelineModel({
      t,
      locale: textLocale(),
      items: checklist.items(),
      clock: runClock(),
      nowMs: checklist.nowMs(),
      rhythms: input.rhythms,
      presets: input.presets,
      currentRhythmId: client.snapshot()?.rhythm.id,
      scenario: scenarioLane(scenario(), times()),
    }),
  );
  const course = createMemo((): string | undefined => {
    const current = times();
    return scenario() === undefined || current === undefined
      ? undefined
      : courseText({
          t,
          definition: scenario(),
          phases: current.phases,
          scenarioEnd: current.scenarioEnd,
          clock: runClock(),
        });
  });
  const summary = createMemo((): string | undefined =>
    scenario() === undefined ? undefined : totalsText(t, checklist.evaluations()),
  );
  return { tiles, timeline, course, summary, importedFrom: importedFromOf(client, t, scenario) };
}
