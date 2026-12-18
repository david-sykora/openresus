import { Show, createSignal, untrack } from "solid-js";

import { MAX_CATEGORY_NOTE_LENGTH } from "@openresus/protocol";
import type { ChecklistCategoryId } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./checklist.module.css";
import { useNoteDrafts } from "./note-drafts.js";

import type { Accessor, Component } from "solid-js";

/** Props of {@link CategoryNote}. */
export interface CategoryNoteProps {
  readonly checklistId: string;
  readonly categoryId: ChecklistCategoryId;
  readonly categoryName: string;
  /** The saved note; empty when there is none. */
  readonly saved: string;
  /** Marks and notes work: joined, and the whole log has been read. */
  readonly ready: boolean;
  readonly onSave: (categoryId: ChecklistCategoryId, text: string) => Promise<boolean>;
}

/** The editor of one note: whether it is open, its text and what it does with them. */
export interface NoteEditor {
  readonly editing: Accessor<boolean>;
  readonly text: Accessor<string>;
  readonly open: () => void;
  readonly change: (value: string) => void;
  readonly finish: () => void;
  readonly save: () => void;
}

/**
 * The state of the editor of a note. An unsaved text is kept in the draft memory of the run screen,
 * bound to this checklist and category, so a change of layout that mounts the tab again brings the
 * editor back with the same text.
 */
export function createNoteEditor(props: CategoryNoteProps): NoteEditor {
  const drafts = useNoteDrafts();
  const kept = untrack(() => drafts.get(props.checklistId, props.categoryId));
  const [editing, setEditing] = createSignal(kept !== undefined);
  const [text, setText] = createSignal(kept ?? untrack(() => props.saved));
  const finish = (): void => {
    drafts.set(props.checklistId, props.categoryId, undefined);
    setEditing(false);
  };
  return {
    editing,
    text,
    open: (): void => {
      setText(props.saved);
      setEditing(true);
    },
    change: (value): void => {
      setText(value);
      drafts.set(props.checklistId, props.categoryId, value === props.saved ? undefined : value);
    },
    finish,
    save: (): void => {
      void props.onSave(props.categoryId, text().trim()).then((accepted) => {
        if (accepted) {
          finish();
        }
      });
    },
  };
}

/** Props of the parts of the note. */
export interface NotePartProps {
  readonly note: CategoryNoteProps;
  readonly editor: NoteEditor;
}

/** "Note…" in the head row of the card. */
export const NoteOpenButton: Component<NotePartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Show when={!props.editor.editing()}>
      <Button
        variant="quiet"
        label={t("controlPanel.checklist.note.open")}
        accessibleName={`${t("controlPanel.checklist.note.open")} ${props.note.categoryName}`}
        disabled={!props.note.ready}
        onClick={props.editor.open}
      />
    </Show>
  );
};

/**
 * The note under the head row: the saved text (two lines at most) or the editor with "Save". The
 * tab asks before a navigation throws an unsaved note away.
 */
export const NoteBody: Component<NotePartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <>
      <Show when={props.editor.editing()}>
        <div class={styles["note"]}>
          <textarea
            data-analytics-mask=""
            class={styles["noteField"]}
            rows={3}
            maxLength={MAX_CATEGORY_NOTE_LENGTH}
            aria-label={t("controlPanel.checklist.note.field", {
              category: props.note.categoryName,
            })}
            value={props.editor.text()}
            onInput={(event) => {
              props.editor.change(event.currentTarget.value);
            }}
          />
          <div class={styles["noteActions"]}>
            <Button
              variant="secondary"
              label={t("controlPanel.checklist.note.save")}
              disabled={!props.note.ready || props.editor.text().trim() === props.note.saved}
              onClick={props.editor.save}
            />
            <Button
              variant="quiet"
              label={t("controlPanel.checklist.note.cancel")}
              onClick={props.editor.finish}
            />
          </div>
        </div>
      </Show>
      <Show when={!props.editor.editing() && props.note.saved !== ""}>
        <p class={styles["noteText"]} data-analytics-mask="">
          {props.note.saved}
        </p>
      </Show>
    </>
  );
};

/**
 * The note of a category as one block, the saved text above "Note…" or the editor in its place; the
 * Debriefing shows it in the expanded card.
 */
export const CategoryNote: Component<CategoryNoteProps> = (props) => {
  const editor = createNoteEditor(props);
  return (
    <div class={styles["noteInline"]}>
      <NoteBody note={props} editor={editor} />
      <NoteOpenButton note={props} editor={editor} />
    </div>
  );
};
