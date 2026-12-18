import { createMemo } from "solid-js";

import { pacingRows } from "@openresus/timeline";
import type { PacingRow } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { useTextLocale } from "../../i18n/use-text-locale.js";
import { useServices } from "../../services/services-context.js";
import { modelNamer } from "../preparation/default-monitor-model.js";
import { chronologyRows, samePacingRows } from "./chronology-model.js";
import { deviceModelsOf } from "./device-models.js";
import { shockNumbersBySeq } from "./shock-numbers.js";

import type { ChecklistData } from "../checklist/checklist-data.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { RunClock } from "../shell/run-clock.js";
import type { ChronologyRow } from "./chronology-model.js";
import type { FormatContext } from "./formatter-support.js";
import type { Accessor } from "solid-js";

/** What {@link createChronology} reads. */
export interface ChronologyState {
  /** The context of the run-record texts. */
  readonly context: Accessor<FormatContext>;
  /** The rows of the chronological list in the order of the timeline. */
  readonly rows: Accessor<readonly ChronologyRow[]>;
}

/** What {@link createChronology} needs. */
export interface ChronologyOptions {
  readonly client: InstructorSessionClient;
  /** The folded timeline and the evaluation of the checklist. */
  readonly data: ChecklistData;
  /** The session time now, which the derived pacing events are read up to while the run goes. */
  readonly nowMs: Accessor<number>;
  /** The run clock, whose pauses the row times leave out. */
  readonly clock: Accessor<RunClock>;
  /** "Only A–E": only evidence of a criterion and the marks. */
  readonly onlyAssessment: Accessor<boolean>;
}

/**
 * The context of the run-record texts: the devices of the session and their models (CC-14), the
 * names of the models, the number of each shock and the pauses the times leave out.
 */
function formatContextOf(
  client: InstructorSessionClient,
  base: Pick<
    FormatContext,
    "t" | "locale" | "startedAtMs" | "modelNameOf" | "pauses" | "checklist"
  >,
  shockNumbers: ReadonlyMap<number, number>,
): FormatContext {
  return {
    ...base,
    devices: client.sessionState()?.devices ?? [],
    deviceModels: deviceModelsOf(
      client.sessionState()?.devices ?? [],
      client.statuses(),
      client.conditions(),
    ),
    shockNumberOf: (shockSeq) => shockNumbers.get(shockSeq),
  };
}

/**
 * The chronological rows of the run record (DB-04): the same model the Debriefing and the
 * run log use. Everything is derived from the folded timeline, so it updates while the run goes
 * and keeps working after it ends.
 *
 * @param options - Client, timeline data, time and clock.
 */
export function createChronology(options: ChronologyOptions): ChronologyState {
  const translator = useTranslator();
  const { t } = translator;
  const textLocale = useTextLocale();
  const services = useServices();
  const modelNameOf = modelNamer(translator, services.devices);
  const shockNumbers = createMemo((): ReadonlyMap<number, number> =>
    shockNumbersBySeq(options.data.items()),
  );
  const context = createMemo((): FormatContext =>
    formatContextOf(
      options.client,
      {
        t,
        locale: textLocale(),
        startedAtMs: options.clock().startedAtMs,
        pauses: options.clock().pauses,
        modelNameOf,
        checklist: options.data.checklist(),
      },
      shockNumbers(),
    ),
  );
  // The derived pacing events are read up to the end of the run, or the session time now; the
  // memo passes on only a change of the rows, not every tick of the clock (NX-03, TS-70).
  const pacing = createMemo(
    (): readonly PacingRow[] =>
      pacingRows(options.data.items(), {
        untilMs: options.client.sessionState()?.run.endedAtMs ?? options.nowMs(),
      }),
    [],
    { equals: samePacingRows },
  );
  const rows = createMemo((): readonly ChronologyRow[] =>
    chronologyRows({
      context: context(),
      items: options.data.items(),
      pacing: pacing(),
      categories: options.data.categories(),
      evaluations: options.data.evaluations(),
      onlyAssessment: options.onlyAssessment(),
    }),
  );
  return { context, rows };
}
