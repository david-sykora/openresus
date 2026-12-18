import { createSignal, untrack } from "solid-js";

import type { TimelineItem } from "@openresus/timeline";

import { formatRunTime } from "../shell/format-run-time.js";
import { runMsAt } from "../shell/run-clock.js";
import { correctionShape, initialFields, planCorrection } from "./correction-model.js";

import type { RunClock } from "../shell/run-clock.js";
import type { CorrectionFields, CorrectionPlan, CorrectionShape } from "./correction-model.js";
import type { DebriefingState } from "./use-debriefing.js";
import type { Accessor } from "solid-js";

/** What {@link createCorrectionForm} needs. */
export interface CorrectionFormInput {
  readonly state: DebriefingState;
  /** The entry, followed live. */
  readonly item: Accessor<TimelineItem>;
}

/** The "originally" notes: what an amendment replaced, per field; `undefined` when it did not change. */
export interface Originals {
  readonly time: string | undefined;
  readonly dose: string | undefined;
  readonly text: string | undefined;
}

/** The state of the form of "Edit entry". */
export interface CorrectionForm {
  readonly shape: CorrectionShape;
  readonly fields: Accessor<CorrectionFields>;
  readonly setField: (field: keyof CorrectionFields, value: string) => void;
  readonly plan: Accessor<CorrectionPlan>;
  /** The latest run time a typed time may have, as text. */
  readonly maxText: Accessor<string>;
  readonly originals: Accessor<Originals>;
  /** "Retract the entry?" is asked. */
  readonly confirming: Accessor<boolean>;
  readonly setConfirming: (value: boolean) => void;
  /** Fields and buttons wait: not joined, or a request is in flight. */
  readonly disabled: Accessor<boolean>;
  /** The run has not started, so no run time can be typed. */
  readonly timeLocked: Accessor<boolean>;
}

function originalsOf(item: TimelineItem, clock: RunClock): Originals {
  const first = item.history.at(0);
  if (first === undefined) {
    return { time: undefined, dose: undefined, text: undefined };
  }
  const current = initialFields(item, clock);
  const before = initialFields(
    { ...item, timeMs: first.timeMs, record: first.record, history: [] },
    clock,
  );
  return {
    time: before.time === current.time ? undefined : before.time,
    dose: before.dose === current.dose ? undefined : before.dose,
    text: before.text === current.text ? undefined : before.text,
  };
}

/**
 * Creates the state of the form: what was typed, what "Save" would send, the earlier values of an
 * amended entry and the question before a retraction (DB-05). The fields start from the entry as it
 * is when the dialog opens and are not reset by later entries of the log.
 */
export function createCorrectionForm(input: CorrectionFormInput): CorrectionForm {
  const { state } = input;
  const startedAtMs = (): number | null => state.checklist.startedAtMs();
  const clock = (): RunClock => ({
    startedAtMs: startedAtMs(),
    endedAtMs: null,
    pauses: state.checklist.pauses(),
  });
  const [fields, setFields] = createSignal<CorrectionFields>(
    untrack(() => initialFields(input.item(), clock())),
  );
  const [confirming, setConfirming] = createSignal(false);
  return {
    shape: untrack(() => correctionShape(input.item())),
    fields,
    setField: (field, value): void => {
      setFields({ ...fields(), [field]: value });
    },
    plan: () =>
      planCorrection({
        item: input.item(),
        clock: clock(),
        nowMs: state.checklist.nowMs(),
        fields: fields(),
      }),
    maxText: (): string => {
      return formatRunTime(runMsAt(clock(), state.checklist.nowMs()));
    },
    originals: () => originalsOf(input.item(), clock()),
    confirming,
    setConfirming,
    disabled: () => !state.corrections.ready() || state.corrections.busy(),
    timeLocked: () => startedAtMs() === null,
  };
}
