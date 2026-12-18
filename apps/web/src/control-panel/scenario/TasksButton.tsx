import { Show } from "solid-js";

import styles from "./phase-cards.module.css";

import type { TasksButtonModel } from "./tasks-button-model.js";
import type { Component } from "solid-js";

/** Props of {@link TasksButton}. */
export interface TasksButtonProps {
  readonly model: TasksButtonModel;
  readonly onOpen: () => void;
}

/**
 * "Tasks m/n", the first item of the phase strip (MX-20): it opens the panel "Tasks". The word and
 * the counts are two lines on a phone and one line from 700 px (by the CSS of the strip).
 */
export const TasksButton: Component<TasksButtonProps> = (props) => (
  <button
    type="button"
    class={styles["tasks"]}
    aria-haspopup="dialog"
    aria-label={props.model.name}
    onClick={() => {
      props.onOpen();
    }}
  >
    <span>{props.model.label}</span>
    <Show when={props.model.counts}>{(counts) => <span>{counts()}</span>}</Show>
  </button>
);
