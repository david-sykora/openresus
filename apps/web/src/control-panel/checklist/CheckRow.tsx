import { Show, createUniqueId } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { classNames } from "../../ui/class-names.js";
import { CheckBox } from "./CheckBox.js";
import styles from "./checklist.module.css";

import type { RowModel } from "./row-model.js";
import type { Component } from "solid-js";

/** Props of {@link CheckRow}. */
export interface CheckRowProps {
  readonly row: RowModel;
  readonly disabled: boolean;
  readonly onTap: () => void;
  /** The yellow text under the name: what the team's action should change in the patient. */
  readonly note?: string | undefined;
  /** "condition for the transition to …": the task is named by a transition of the phase (accent). */
  readonly condition?: string | undefined;
}

/** The ids of the elements that describe the button of a row. */
interface RowIds {
  readonly deadline: string;
  readonly note: string;
  readonly condition: string;
  readonly late: string;
}

/** Props of the parts of a row: the props of the row and the ids of its descriptions. */
interface RowPartProps extends CheckRowProps {
  readonly ids: RowIds;
}

/** Whether the row is met by an automatic evaluation (it has the AUTO badge). */
function autoMet(row: RowModel): boolean {
  return row.badge !== undefined && row.state === "met";
}

/** The ids of the elements that describe the button: the deadline, the note, the condition, "late". */
function describedBy(props: CheckRowProps, ids: RowIds): string | undefined {
  const list = [
    ...(props.row.deadline === undefined ? [] : [ids.deadline]),
    ...(props.note === undefined ? [] : [ids.note]),
    ...(props.condition === undefined ? [] : [ids.condition]),
    ...(props.row.late === undefined ? [] : [ids.late]),
  ];
  return list.length === 0 ? undefined : list.join(" ");
}

/** The text column of a row: the name, the yellow note, the second line and the condition. */
const RowText: Component<RowPartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <span class={styles["rowText"]}>
      <span class={styles["name"]}>{props.row.name}</span>
      <Show when={props.note}>
        {(note) => (
          <span id={props.ids.note} class={styles["rowNote"]}>
            {note()}
          </span>
        )}
      </Show>
      <span class={styles["line"]}>
        <Show when={props.row.badge}>
          {(badge) => <span class={styles["badge"]}>{badge()}</span>}
        </Show>
        <span>{props.row.line}</span>
        <Show when={props.row.action === "auto"}>
          <span>{`· ${t("controlPanel.scenario.view.confirmHint")}`}</span>
        </Show>
      </span>
      <Show when={props.condition}>
        {(condition) => (
          <span id={props.ids.condition} class={styles["condition"]}>
            {condition()}
          </span>
        )}
      </Show>
    </span>
  );
};

/** The right end of a row: the deadline note, or "late by m:ss". */
const RowSide: Component<RowPartProps> = (props) => (
  <span class={styles["side"]}>
    <Show when={props.row.deadline}>
      {(deadline) => (
        <span
          id={props.ids.deadline}
          class={classNames([
            styles["deadline"],
            deadline().overdue ? styles["overdue"] : undefined,
          ])}
        >
          {deadline().text}
        </span>
      )}
    </Show>
    <Show when={props.row.late}>
      {(late) => (
        <span id={props.ids.late} class={styles["late"]}>
          {late()}
        </span>
      )}
    </Show>
  </span>
);

/**
 * One criterion: a plain button (the state is three-valued, so no `aria-pressed`) with a 30 px
 * check box, the name in regular weight, the yellow note, a second line in the caption size with
 * the AUTO badge, the time and the source ("tap to confirm" for an automatic tick nobody has
 * confirmed), the marker of a transition condition, and the deadline or "late" at the right. A tap
 * cycles the state. Its accessible name has the state in words (SV-03).
 */
export const CheckRow: Component<CheckRowProps> = (props) => {
  const baseId = createUniqueId();
  const ids: RowIds = {
    deadline: `${baseId}-deadline`,
    note: `${baseId}-note`,
    condition: `${baseId}-condition`,
    late: `${baseId}-late`,
  };
  return (
    <li class={styles["row"]}>
      <button
        type="button"
        id={`check-row-${props.row.id}`}
        class={styles["rowButton"]}
        data-state={props.row.state}
        data-auto={autoMet(props.row) ? "" : undefined}
        disabled={props.disabled}
        aria-label={props.row.accessibleName}
        aria-describedby={describedBy(props, ids)}
        onClick={() => {
          props.onTap();
        }}
      >
        <CheckBox state={props.row.state} dashed={autoMet(props.row)} />
        <RowText {...props} ids={ids} />
        <RowSide {...props} ids={ids} />
      </button>
    </li>
  );
};
