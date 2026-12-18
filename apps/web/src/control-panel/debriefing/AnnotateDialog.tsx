import { For, Show, createSignal } from "solid-js";

import { MAX_ENTRY_TEXT_LENGTH } from "@openresus/protocol";
import type { TimelineItem } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./debriefing.module.css";
import { formatEntry } from "./entry-formatters.js";

import type { DebriefingState } from "./use-debriefing.js";
import type { Component } from "solid-js";

/** Props of {@link AnnotateDialog}. */
export interface AnnotateDialogProps {
  readonly state: DebriefingState;
}

/** Props of the form of the open dialog. */
interface FormProps {
  readonly state: DebriefingState;
  readonly item: TimelineItem;
}

/** The notes already on the entry. */
const EarlierNotes: Component<FormProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Show when={props.item.annotations.length > 0}>
      <p class={styles["fieldLabel"]}>{t("controlPanel.debriefing.annotate.earlier")}</p>
      <ul class={styles["earlier"]}>
        <For each={props.item.annotations}>
          {(annotation) => <li data-analytics-mask="">{annotation.text}</li>}
        </For>
      </ul>
    </Show>
  );
};

/** Props of {@link NoteField}. */
interface NoteFieldProps {
  readonly text: string;
  readonly disabled: boolean;
  readonly onInput: (text: string) => void;
}

/** The text area of the new note. */
const NoteField: Component<NoteFieldProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["field"]}>
      <label class={styles["fieldLabel"]} for="debrief-annotate-text">
        {t("controlPanel.debriefing.annotate.field")}
      </label>
      <textarea
        id="debrief-annotate-text"
        data-analytics-mask=""
        class={styles["fieldInput"]}
        rows={3}
        maxLength={MAX_ENTRY_TEXT_LENGTH}
        value={props.text}
        disabled={props.disabled}
        onInput={(event) => {
          props.onInput(event.currentTarget.value);
        }}
      />
    </div>
  );
};

/** The entry, its earlier notes, the field of the new note and the buttons. */
const Form: Component<FormProps> = (props) => {
  const { t } = useTranslator();
  const [text, setText] = createSignal("");
  const trimmed = (): string => text().trim();
  const disabled = (): boolean =>
    !props.state.corrections.ready() || props.state.corrections.busy();
  return (
    <>
      <p class={styles["dialogEntry"]}>
        {t("controlPanel.debriefing.annotate.entry", {
          entry: formatEntry(props.state.context(), props.item),
        })}
      </p>
      <EarlierNotes {...props} />
      <Show when={props.state.corrections.refusal()}>
        {(refusal) => (
          <p class={styles["refusal"]} role="alert">
            {refusal()}
          </p>
        )}
      </Show>
      <NoteField text={text()} disabled={disabled()} onInput={setText} />
      <div class={styles["dialogActions"]}>
        <Button
          variant="primary"
          label={t("controlPanel.debriefing.annotate.save")}
          disabled={disabled() || trimmed() === ""}
          onClick={() => {
            void props.state.corrections.send({
              type: "annotateEvent",
              targetSeq: props.item.seq,
              text: trimmed(),
            });
          }}
        />
        <Button
          variant="secondary"
          label={t("controlPanel.debriefing.annotate.cancel")}
          onClick={props.state.corrections.close}
        />
      </div>
    </>
  );
};

/**
 * "Note on entry": a comment on any entry, also an automatic one or one that was taken back. It
 * sends an `annotateEvent`; the note shows under the row (DB-05).
 */
export const AnnotateDialog: Component<AnnotateDialogProps> = (props) => {
  const { t } = useTranslator();
  const open = (): TimelineItem | undefined =>
    props.state.corrections.mode() === "annotate" ? props.state.corrections.item() : undefined;
  return (
    <Dialog
      open={open() !== undefined}
      title={t("controlPanel.debriefing.annotate.title")}
      titleId="debrief-annotate-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.state.corrections.close}
    >
      <Show when={open()}>{(item) => <Form state={props.state} item={item()} />}</Show>
    </Dialog>
  );
};
