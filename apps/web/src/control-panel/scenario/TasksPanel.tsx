import { Show, untrack } from "solid-js";

import type { ScenarioProgress } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Dialog } from "../../ui/Dialog.js";
import { useNoteDrafts } from "../checklist/note-drafts.js";
import { createChecklistState } from "../checklist/use-checklist.js";
import { createNoteGuard } from "../checklist/use-note-guard.js";
import styles from "./scenario-view.module.css";
import { ScenarioContent } from "./ScenarioContent.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { CardModel } from "./card-model.js";
import type { Component } from "solid-js";

/** Props of {@link TasksPanel}. */
export interface TasksPanelProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session. */
  readonly enabled: boolean;
  readonly open: boolean;
  readonly view: ScenarioProgress;
  readonly card: CardModel;
  readonly onClose: () => void;
}

/** The open panel: the checklist state and the note guard live as long as it is open. */
const OpenPanel: Component<TasksPanelProps> = (props) => {
  const { t } = useTranslator();
  const client = untrack(() => props.client);
  const state = untrack(() => createChecklistState({ client, enabled: () => props.enabled }));
  const noteGuard = createNoteGuard({
    checklistId: untrack(() => state.checklist()?.id ?? ""),
    memory: useNoteDrafts(),
    saved: () => state.notes(),
  });
  // Every way of closing (×, Escape, a click outside) asks about an unsaved note first (MX-22).
  const close = (): void => {
    if (!noteGuard.intercept(props.onClose)) {
      props.onClose();
    }
  };
  return (
    <Dialog
      open
      presentation="panel"
      title={t("controlPanel.scenario.tasks.title", { title: props.view.title })}
      titleId="tasks-panel-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={close}
    >
      <div class={styles["tab"]}>
        <ScenarioContent
          client={props.client}
          enabled={props.enabled}
          view={props.view}
          card={props.card}
          state={state}
          noteGuard={noteGuard}
        />
      </div>
    </Dialog>
  );
};

/**
 * The panel "Tasks" (MX-21, MX-22): the tasks, the transitions and the notes of the scenario, in
 * the `panel` presentation of the dialog (from the right from 700 px, over the window below it),
 * one column at every width. It is built only while it is open, so the time of the marks starts at
 * "now" each time. Closing it with an unsaved category note asks "Discard changes?" first.
 */
export const TasksPanel: Component<TasksPanelProps> = (props) => (
  <Show when={props.open}>
    <OpenPanel {...props} />
  </Show>
);
