import { createEffect, createSignal, onCleanup } from "solid-js";

import type { TimerHandle } from "@openresus/kernel";
import type { PacingResponse, SetPacingResponsePayload } from "@openresus/protocol";

import { PENDING_CONFIRM_MS } from "../../pending-value.js";
import { sendInstructorCommand } from "../send-command.js";
import { changesOf, formOf } from "./pacing-form.js";

import type { InstructorSessionClient } from "../../client/instructor-session-client.js";
import type { PacedVitalKey } from "./pacing-form.js";
import type { Accessor } from "solid-js";

/** What the form reads. */
export interface PacingFormInput {
  readonly client: Accessor<InstructorSessionClient>;
  /** The panel is joined. */
  readonly enabled: Accessor<boolean>;
  /** The text shown when the session refuses the command. */
  readonly refusalText: Accessor<string>;
}

/** The form of the pacing response and what it does (PS-02). */
export interface PacingFormState {
  /** The values the controls show; `undefined` before the first snapshot. */
  readonly form: Accessor<PacingResponse | undefined>;
  /** Something differs from the snapshot and nothing is in flight. */
  readonly dirty: Accessor<boolean>;
  /** A `setPacingResponse` is in flight. */
  readonly sending: Accessor<boolean>;
  /** Why the last command was refused; empty otherwise. */
  readonly refusal: Accessor<string>;
  readonly setThreshold: (valueMa: number) => void;
  readonly setMechanical: (on: boolean) => void;
  readonly setPacedVital: (key: PacedVitalKey, value: number) => void;
  /** Sends the changed fields. */
  readonly apply: () => void;
  /** Restores the snapshot's values. */
  readonly cancel: () => void;
}

/** The sent values the form keeps until a newer snapshot carries them. */
interface Hold {
  readonly active: Accessor<boolean>;
  /** Starts holding at the snapshot the acknowledgement saw. */
  readonly start: () => void;
}

/**
 * Holds the form after an accepted command until the snapshot `seq` changes (the snapshot with the
 * new response) or 3 s have passed, then calls `onRelease`.
 */
function createHold(client: Accessor<InstructorSessionClient>, onRelease: () => void): Hold {
  const [heldSeq, setHeldSeq] = createSignal<number | undefined>();
  let timer: TimerHandle | undefined;
  const stopTimer = (): void => {
    if (timer !== undefined) {
      client().clock.clearTimeout(timer);
      timer = undefined;
    }
  };
  onCleanup(stopTimer);
  const release = (): void => {
    stopTimer();
    setHeldSeq(undefined);
    onRelease();
  };
  createEffect(() => {
    const held = heldSeq();
    if (held !== undefined && client().snapshot()?.seq !== held) {
      release();
    }
  });
  return {
    active: () => heldSeq() !== undefined,
    start: (): void => {
      setHeldSeq(client().snapshot()?.seq ?? -1);
      stopTimer();
      timer = client().clock.setTimeout(release, PENDING_CONFIRM_MS);
    },
  };
}

/** The values the controls show: the snapshot with the touched fields on top. */
interface FormValues {
  readonly form: Accessor<PacingResponse | undefined>;
  /** The fields that differ from the snapshot; `undefined` when none does. */
  readonly changes: Accessor<SetPacingResponsePayload | undefined>;
  readonly edit: (next: (shown: PacingResponse) => PacingResponse) => void;
  /** Forgets the touched fields: the form follows the snapshot again. */
  readonly reset: () => void;
}

function createFormValues(client: Accessor<InstructorSessionClient>): FormValues {
  const [edits, setEdits] = createSignal<SetPacingResponsePayload>({});
  const response = (): PacingResponse | undefined => client().snapshot()?.pacingResponse;
  const form = (): PacingResponse | undefined => {
    const current = response();
    return current === undefined ? undefined : formOf(current, edits());
  };
  return {
    form,
    changes: (): SetPacingResponsePayload | undefined => {
      const current = response();
      const shown = form();
      return current === undefined || shown === undefined ? undefined : changesOf(current, shown);
    },
    edit: (next: (shown: PacingResponse) => PacingResponse): void => {
      const current = response();
      const shown = form();
      if (current !== undefined && shown !== undefined) {
        setEdits(changesOf(current, next(shown)) ?? {});
      }
    },
    reset: (): void => {
      setEdits({});
    },
  };
}

/**
 * The form follows the snapshot until a field is touched. "Apply" sends the changed fields; once
 * the session accepts them the form keeps its values until the next snapshot carries them (or 3 s),
 * so the controls do not jump back and forth. A refusal keeps the edits (PS-02).
 *
 * @param input - The client and what the form reads.
 */
export function createPacingForm(input: PacingFormInput): PacingFormState {
  const values = createFormValues(input.client);
  const hold = createHold(input.client, values.reset);
  const [sending, setSending] = createSignal(false);
  const [refusal, setRefusal] = createSignal("");
  const edit = (next: (shown: PacingResponse) => PacingResponse): void => {
    if (!hold.active()) {
      values.edit(next);
    }
  };
  const apply = (): void => {
    const payload = values.changes();
    if (payload === undefined || sending() || hold.active() || !input.enabled()) {
      return;
    }
    setRefusal("");
    void sendInstructorCommand(
      input.client(),
      { type: "setPacingResponse", ...payload },
      setSending,
      () => {
        setRefusal(input.refusalText());
      },
    ).then((result) => {
      if (result.ok) {
        hold.start();
      }
    });
  };
  return {
    form: values.form,
    dirty: () => !hold.active() && !sending() && values.changes() !== undefined,
    sending,
    refusal,
    setThreshold: (valueMa: number): void => {
      edit((shown) => ({ ...shown, captureThresholdMa: valueMa }));
    },
    setMechanical: (on: boolean): void => {
      edit((shown) => ({ ...shown, mechanicalCapture: on }));
    },
    setPacedVital: (key: PacedVitalKey, value: number): void => {
      edit((shown) => ({ ...shown, pacedVitals: { ...shown.pacedVitals, [key]: value } }));
    },
    apply,
    cancel: (): void => {
      values.reset();
      setRefusal("");
    },
  };
}
