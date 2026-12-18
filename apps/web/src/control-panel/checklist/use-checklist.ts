import { createEffect, createSignal } from "solid-js";

import { SessionTimeMsSchema } from "@openresus/protocol";
import type { ChecklistCategoryId, CriterionId, InstructorCommand } from "@openresus/protocol";
import type { CriterionEvaluation, PauseInterval } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { NOW_CHOICE, resolveEntryTime } from "../events/time-offset.js";
import { createRunClock } from "../shell/run-clock.js";
import { useSessionNow } from "../shell/use-session-now.js";
import { createChecklistData, evaluationKey } from "./checklist-data.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { TimeChoice } from "../events/time-offset.js";
import type { ChecklistData, LocalMark } from "./checklist-data.js";
import type { RowModel } from "./row-model.js";
import type { Accessor } from "solid-js";

/** What {@link createChecklistState} needs. */
export interface ChecklistInput {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session. */
  readonly enabled: Accessor<boolean>;
}

/**
 * The state of the panel "Tasks" and the debriefing: rows, notes, the chosen time and the marks
 * (SV-03).
 */
export interface ChecklistState extends ChecklistData {
  readonly choice: Accessor<TimeChoice>;
  readonly setChoice: (choice: TimeChoice) => void;
  readonly nowMs: Accessor<number>;
  readonly startedAtMs: Accessor<number | null>;
  /** The pauses of the run, whose time the run times leave out. */
  readonly pauses: Accessor<readonly PauseInterval[]>;
  /** Marks and notes work: joined, and the whole log has been read. */
  readonly ready: Accessor<boolean>;
  /** The text of the refusal of the last mark or note; empty when there is none. */
  readonly refusal: Accessor<string>;
  /**
   * A tap on a row: not done becomes met (at the chosen time), an automatic tick becomes confirmed
   * (met at the time of its evidence), met becomes not met, not met becomes not done. The row shows
   * its next state at once; the server state replaces it when it arrives (SV-03).
   */
  readonly tap: (criterionId: string) => void;
  /** Saves a category note; resolves `true` when the session accepted it. */
  readonly saveNote: (categoryId: ChecklistCategoryId, text: string) => Promise<boolean>;
}

/** How long a state the instructor chose stays on the row without the server confirming it. */
const LOCAL_MARK_MS = 3000;

/** The state each tap leads to. */
const NEXT_STATE: Readonly<Record<LocalMark["state"], LocalMark["state"]>> = {
  notDone: "met",
  met: "notMet",
  notMet: "notDone",
};

/** The command that puts a criterion in a state. */
function markCommand(
  criterionId: CriterionId,
  next: LocalMark["state"],
  atMs: number | undefined,
): InstructorCommand {
  const mark = next === "notDone" ? "clear" : next;
  return {
    type: "markCriterion",
    criterionId,
    mark,
    ...(atMs === undefined ? {} : { atMs: SessionTimeMsSchema.parse(atMs) }),
  };
}

/** Sends commands of the tab and keeps the text of the last refusal. */
interface Sender {
  readonly refusal: Accessor<string>;
  readonly send: (command: InstructorCommand) => Promise<boolean>;
}

function createSender(client: InstructorSessionClient, refusedText: string): Sender {
  const [refusal, setRefusal] = createSignal("");
  return {
    refusal,
    send: async (command): Promise<boolean> => {
      setRefusal("");
      const result = await client.send(command);
      if (!result.ok) {
        setRefusal(refusedText);
      }
      return result.ok;
    },
  };
}

/** The states the instructor has chosen and the server has not confirmed yet. */
interface LocalMarks {
  readonly marks: Accessor<ReadonlyMap<string, LocalMark>>;
  readonly set: (criterionId: string, mark: LocalMark) => void;
  readonly drop: (criterionId: string) => void;
}

function createLocalMarks(client: InstructorSessionClient): LocalMarks {
  const [marks, setMarks] = createSignal<ReadonlyMap<string, LocalMark>>(new Map());
  const drop = (criterionId: string): void => {
    setMarks((current) => {
      const next = new Map(current);
      next.delete(criterionId);
      return next;
    });
  };
  return {
    marks,
    drop,
    set: (criterionId, mark): void => {
      setMarks((current) => new Map(current).set(criterionId, mark));
      client.clock.setTimeout(() => {
        // The server did not confirm the state in time: the row shows the server's again.
        if (marks().get(criterionId) === mark) {
          drop(criterionId);
        }
      }, LOCAL_MARK_MS);
    },
  };
}

/** The chosen time of the next mark and the clock it is read against. */
interface TapTime {
  readonly choice: Accessor<TimeChoice>;
  readonly setChoice: (choice: TimeChoice) => void;
  readonly startedAtMs: Accessor<number | null>;
  readonly pauses: Accessor<readonly PauseInterval[]>;
}

/** What {@link createTap} needs. */
interface TapInput {
  readonly client: InstructorSessionClient;
  readonly data: ChecklistData;
  readonly local: LocalMarks;
  readonly sender: Sender;
  readonly time: TapTime;
  readonly ready: Accessor<boolean>;
}

/**
 * The time a confirmed automatic tick keeps: the time of its evidence, clamped to the start of the
 * run once it started, so confirming does not move the task to the moment of the tap (OQ-327); no
 * time ("now") only when there is no evidence time.
 */
function confirmTime(evidenceMs: number | null, startedAtMs: number | null): number | undefined {
  if (evidenceMs === null) {
    return undefined;
  }
  return startedAtMs === null ? evidenceMs : Math.max(evidenceMs, startedAtMs);
}

/** The state a tap leads to and the time it is written with. */
interface PlannedMark {
  readonly next: LocalMark["state"];
  /** The tap confirms an automatic tick. */
  readonly confirming: boolean;
  readonly atMs: number | undefined;
  /** The evaluation the mark is made over. */
  readonly evaluation: CriterionEvaluation | undefined;
}

/**
 * Works out what a tap on a row does: the next state of the cycle, or the confirmation of an
 * automatic tick, with its time. `undefined` when the state needs a time and the choice has none.
 */
function planMark(input: TapInput, row: RowModel): PlannedMark | undefined {
  const { client, data, time } = input;
  const confirming = row.action === "auto";
  const next = confirming ? "met" : NEXT_STATE[row.state];
  const entry = resolveEntryTime(
    time.choice(),
    client.clock.now(),
    time.startedAtMs(),
    time.pauses(),
  );
  if (next === "met" && !confirming && entry.kind !== "ok") {
    return undefined;
  }
  const evaluation = data.evaluations().find((candidate) => candidate.criterionId === row.id);
  const chosenMs = entry.kind === "ok" ? entry.atMs : undefined;
  return {
    next,
    confirming,
    evaluation,
    atMs: confirming ? confirmTime(evaluation?.atMs ?? null, time.startedAtMs()) : chosenMs,
  };
}

/**
 * The tap on a row: the next state of the cycle is shown at once and sent; a refused mark gives the
 * row back to the server's state, an accepted one returns the chosen time to "now". A tap on an
 * automatic tick that nobody has confirmed confirms it (SV-03).
 */
function createTap(input: TapInput): (criterionId: string) => void {
  const { client, data, local, sender, time, ready } = input;
  return (criterionId): void => {
    const row = data.rows().get(criterionId);
    const plan = row === undefined || !ready() ? undefined : planMark(input, row);
    if (row === undefined || plan === undefined) {
      return;
    }
    const { next, confirming, atMs, evaluation } = plan;
    local.set(criterionId, {
      state: next,
      atMs: next === "met" ? (atMs ?? Math.floor(client.clock.now())) : null,
      baseline: evaluation === undefined ? "" : evaluationKey(evaluation),
    });
    void sender
      .send(markCommand(row.id, next, next === "met" ? atMs : undefined))
      .then((accepted) => {
        if (!accepted) {
          local.drop(criterionId);
        } else if (next === "met" && !confirming) {
          time.setChoice(NOW_CHOICE);
        }
      });
  };
}

/**
 * Creates the state of the panel "Tasks" and the debriefing: the derived rows and notes, the chosen
 * time, and the way marks and notes are sent. A mark waits until the panel is joined and the whole
 * log has been read.
 */
export function createChecklistState(input: ChecklistInput): ChecklistState {
  const { t } = useTranslator();
  const nowMs = useSessionNow(input.client.clock);
  const local = createLocalMarks(input.client);
  const data = createChecklistData(input.client, nowMs, local.marks);
  const runClock = createRunClock(input.client);
  const sender = createSender(input.client, t("controlPanel.shell.refusedCommand"));
  const [choice, setChoice] = createSignal<TimeChoice>(NOW_CHOICE);
  const startedAtMs = (): number | null => input.client.sessionState()?.run.startedAtMs ?? null;
  const ready = (): boolean => input.enabled() && input.client.history() === "ready";
  // A local state goes away as soon as the server's evaluation of the criterion is another one.
  createEffect(() => {
    for (const evaluation of data.evaluations()) {
      const mark = local.marks().get(evaluation.criterionId);
      if (mark !== undefined && mark.baseline !== evaluationKey(evaluation)) {
        local.drop(evaluation.criterionId);
      }
    }
  });
  const tap = createTap({
    client: input.client,
    data,
    local,
    sender,
    time: { choice, setChoice, startedAtMs, pauses: () => runClock().pauses },
    ready,
  });
  return {
    ...data,
    choice,
    setChoice,
    nowMs,
    startedAtMs,
    pauses: () => runClock().pauses,
    ready,
    refusal: sender.refusal,
    tap,
    saveNote: (categoryId, text) =>
      ready() ? sender.send({ type: "setCategoryNote", categoryId, text }) : Promise.resolve(false),
  };
}
