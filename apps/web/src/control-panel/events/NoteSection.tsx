import { createSignal } from "solid-js";

import { MAX_ENTRY_TEXT_LENGTH } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { noteCommand } from "./entry-commands.js";
import styles from "./event-sheet.module.css";

import type { EventSheetState } from "./use-event-sheet.js";
import type { Component } from "solid-js";

/** Props of {@link NoteSection}. */
export interface NoteSectionProps {
  readonly state: EventSheetState;
}

/** "Note": a free note, 1 to 500 characters; "Save" is disabled while the field is empty. */
export const NoteSection: Component<NoteSectionProps> = (props) => {
  const { t } = useTranslator();
  const [text, setText] = createSignal("");
  const trimmed = (): string => text().trim();
  const save = (): void => {
    const note = trimmed();
    if (note === "") {
      return;
    }
    void props.state
      .record("note", (atMs) => noteCommand(note, atMs))
      .then((accepted) => {
        if (accepted) {
          setText("");
        }
      });
  };
  return (
    <section class={styles["section"]} aria-labelledby="event-note-heading">
      <h3 id="event-note-heading" class={styles["sectionTitle"]}>
        {t("controlPanel.events.note")}
      </h3>
      <div class={styles["noteForm"]}>
        <textarea
          data-analytics-mask=""
          class={styles["textInput"]}
          rows={1}
          maxLength={MAX_ENTRY_TEXT_LENGTH}
          aria-label={t("controlPanel.events.noteField")}
          placeholder={t("controlPanel.events.notePlaceholder")}
          value={text()}
          onInput={(event) => {
            setText(event.currentTarget.value);
          }}
        />
        <Button
          variant="secondary"
          label={t("controlPanel.events.noteSave")}
          disabled={trimmed() === "" || !props.state.canRecord()}
          onClick={save}
        />
      </div>
    </section>
  );
};
