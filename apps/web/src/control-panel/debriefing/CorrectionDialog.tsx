import { Show, untrack } from "solid-js";

import { MAX_ENTRY_DOSE_TEXT_LENGTH, MAX_ENTRY_TEXT_LENGTH } from "@openresus/protocol";
import type { TimelineItem } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./debriefing.module.css";
import { formatEntry } from "./entry-formatters.js";
import { createCorrectionForm } from "./use-correction-form.js";

import type { FieldProblem } from "./correction-model.js";
import type { CorrectionForm } from "./use-correction-form.js";
import type { DebriefingState } from "./use-debriefing.js";
import type { Component } from "solid-js";

/** Props of {@link CorrectionDialog}. */
export interface CorrectionDialogProps {
  readonly state: DebriefingState;
}

/** Props of the form of the open dialog. */
interface EntryProps {
  readonly state: DebriefingState;
  readonly item: TimelineItem;
}

/** Props of the parts of the form. */
interface FormProps {
  readonly state: DebriefingState;
  readonly form: CorrectionForm;
}

/** Props of one field. */
interface FieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly maxLength: number;
  readonly problem: string | undefined;
  /** "originally 07:50", shown when an amendment replaced the value. */
  readonly was: string | undefined;
  readonly disabled: boolean;
  readonly inputMode?: "numeric" | "text";
  readonly onInput: (value: string) => void;
}

/** A labelled text field with its problem and the value it had before an amendment. */
const Field: Component<FieldProps> = (props) => {
  return (
    <div class={styles["field"]}>
      <label class={styles["fieldLabel"]} for={props.id}>
        {props.label}
      </label>
      <input
        id={props.id}
        data-analytics-mask=""
        class={styles["fieldInput"]}
        type="text"
        autocomplete="off"
        inputmode={props.inputMode ?? "text"}
        maxLength={props.maxLength}
        value={props.value}
        disabled={props.disabled}
        aria-invalid={props.problem !== undefined}
        aria-describedby={`${props.id}-note`}
        onInput={(event) => {
          props.onInput(event.currentTarget.value);
        }}
      />
      <p id={`${props.id}-note`} class={styles["fieldNote"]} role="status" data-analytics-mask="">
        {props.problem ?? props.was ?? ""}
      </p>
    </div>
  );
};

function problemText(
  t: ReturnType<typeof useTranslator>["t"],
  problem: FieldProblem | undefined,
  maxText: string,
): string | undefined {
  switch (problem) {
    case undefined:
      return undefined;
    case "format":
      return t("controlPanel.events.time.errorFormat");
    case "range":
      return t("controlPanel.events.time.errorRange", { max: maxText });
    case "empty":
      return t("controlPanel.debriefing.correct.errorEmpty");
    default: {
      const unexpected: never = problem;
      return unexpected;
    }
  }
}

/** The fields the entry offers: time always, dose for a drug, text for a note or a free-text item. */
const Fields: Component<FormProps> = (props) => {
  const { t } = useTranslator();
  const was = (value: string | undefined): string | undefined =>
    value === undefined || value === ""
      ? undefined
      : t("controlPanel.debriefing.correct.was", { value });
  return (
    <>
      <Show when={props.form.shape.time}>
        <Field
          id="debrief-correct-time"
          label={t("controlPanel.debriefing.correct.time")}
          value={props.form.fields().time}
          maxLength={8}
          inputMode="numeric"
          problem={problemText(t, props.form.plan().problems.time, props.form.maxText())}
          was={was(props.form.originals().time)}
          disabled={props.form.disabled() || props.form.timeLocked()}
          onInput={(value) => {
            props.form.setField("time", value);
          }}
        />
      </Show>
      <Show when={props.form.shape.dose}>
        <Field
          id="debrief-correct-dose"
          label={t("controlPanel.debriefing.correct.dose")}
          value={props.form.fields().dose}
          maxLength={MAX_ENTRY_DOSE_TEXT_LENGTH}
          problem={problemText(t, props.form.plan().problems.dose, props.form.maxText())}
          was={was(props.form.originals().dose)}
          disabled={props.form.disabled()}
          onInput={(value) => {
            props.form.setField("dose", value);
          }}
        />
      </Show>
      <Show when={props.form.shape.text}>
        <Field
          id="debrief-correct-text"
          label={t("controlPanel.debriefing.correct.text")}
          value={props.form.fields().text}
          maxLength={MAX_ENTRY_TEXT_LENGTH}
          problem={problemText(t, props.form.plan().problems.text, props.form.maxText())}
          was={was(props.form.originals().text)}
          disabled={props.form.disabled()}
          onInput={(value) => {
            props.form.setField("text", value);
          }}
        />
      </Show>
    </>
  );
};

/** "Save" and "Retract entry". */
const Actions: Component<FormProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["dialogActions"]}>
      <Button
        variant="primary"
        label={t("controlPanel.debriefing.correct.save")}
        disabled={props.form.disabled() || props.form.plan().command === undefined}
        onClick={() => {
          const { command } = props.form.plan();
          if (command !== undefined) {
            void props.state.corrections.send(command);
          }
        }}
      />
      <Button
        variant="danger"
        label={t("controlPanel.debriefing.correct.retract")}
        disabled={props.form.disabled()}
        onClick={() => {
          props.form.setConfirming(true);
        }}
      />
    </div>
  );
};

/** Props of {@link Refusal}. */
interface RefusalProps {
  readonly state: DebriefingState;
}

/** The refusal of the last command, when there is one. */
const Refusal: Component<RefusalProps> = (props) => {
  return (
    <Show when={props.state.corrections.refusal()}>
      {(text) => (
        <p class={styles["refusal"]} role="alert">
          {text()}
        </p>
      )}
    </Show>
  );
};

/** The form of "Edit entry": the entry, its fields, "Save" and "Retract entry". */
const Form: Component<EntryProps> = (props) => {
  const form = untrack(() => createCorrectionForm({ state: props.state, item: () => props.item }));
  const entryText = (): string => formatEntry(props.state.context(), props.item);
  return (
    <Show
      when={!form.confirming()}
      fallback={
        <RetractQuestion
          state={props.state}
          entry={entryText()}
          seq={props.item.seq}
          onBack={() => {
            form.setConfirming(false);
          }}
        />
      }
    >
      <p class={styles["dialogEntry"]}>{entryText()}</p>
      <Refusal state={props.state} />
      <Fields form={form} state={props.state} />
      <Actions form={form} state={props.state} />
    </Show>
  );
};

/** Props of {@link RetractQuestion}. */
interface RetractProps {
  readonly state: DebriefingState;
  readonly entry: string;
  readonly seq: number;
  readonly onBack: () => void;
}

/** The question before an entry is taken back: it stays in the record, marked "retracted". */
const RetractQuestion: Component<RetractProps> = (props) => {
  const { t } = useTranslator();
  return (
    <>
      <p class={styles["dialogEntry"]}>
        {t("controlPanel.debriefing.correct.retractBody", { entry: props.entry })}
      </p>
      <Refusal state={props.state} />
      <div class={styles["dialogActions"]}>
        <Button
          variant="secondary"
          label={t("controlPanel.debriefing.correct.cancel")}
          onClick={props.onBack}
        />
        <Button
          variant="danger"
          label={t("controlPanel.debriefing.correct.retractConfirm")}
          disabled={!props.state.corrections.ready() || props.state.corrections.busy()}
          onClick={() => {
            void props.state.corrections.send({ type: "retractEvent", targetSeq: props.seq });
          }}
        />
      </div>
    </>
  );
};

/**
 * "Edit entry": the correction of a manual entry. "Save" sends an `amendEvent` with the fields that
 * changed only; "Retract entry" asks, then sends a `retractEvent`. The earlier values of an amended
 * entry are shown next to the fields ("originally 7:50") (DB-05).
 */
export const CorrectionDialog: Component<CorrectionDialogProps> = (props) => {
  const { t } = useTranslator();
  const open = (): TimelineItem | undefined =>
    props.state.corrections.mode() === "amend" ? props.state.corrections.item() : undefined;
  return (
    <Dialog
      open={open() !== undefined}
      title={t("controlPanel.debriefing.correct.title")}
      titleId="debrief-correct-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.state.corrections.close}
    >
      <Show when={open()}>{(item) => <Form state={props.state} item={item()} />}</Show>
    </Dialog>
  );
};
