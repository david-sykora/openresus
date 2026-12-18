import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { classNames } from "../../ui/class-names.js";
import { checkSymbol } from "../checklist/check-symbol.js";
import styles from "./debriefing.module.css";

import type { RowModel } from "../checklist/row-model.js";
import type { Component } from "solid-js";

/** Props of {@link DebriefRow}. */
export interface DebriefRowProps {
  readonly row: RowModel;
  /** The time of the evaluation, or `undefined` for an item not done. */
  readonly time: string | undefined;
  /** "written by hand": the source line of an item met by hand. */
  readonly manualWord: string;
}

type Translate = ReturnType<typeof useTranslator>["t"];

function stateWord(t: Translate, state: RowModel["state"]): string {
  switch (state) {
    case "met":
      return t("controlPanel.debriefing.row.met");
    case "notMet":
      return t("controlPanel.checklist.state.notMet");
    case "notDone":
      return t("controlPanel.checklist.state.notDone");
    default: {
      const unexpected: never = state;
      return unexpected;
    }
  }
}

function stateClass(state: RowModel["state"]): string | undefined {
  switch (state) {
    case "met":
      return styles["met"];
    case "notMet":
      return styles["notMet"];
    case "notDone":
      return undefined;
    default: {
      const unexpected: never = state;
      return unexpected;
    }
  }
}

/**
 * One criterion of an expanded card, read-only: the state box, the name, the source line (AUTO
 * badge and evidence, or "written by hand") and the time at the right. States change in the
 * panel "Tasks" (DB-03). The box has the state in words as its name.
 */
export const DebriefRow: Component<DebriefRowProps> = (props) => {
  const { t } = useTranslator();
  // The AUTO badge and the evidence, "written by hand", or the state in words.
  const line = (): string => {
    if (props.row.state !== "met") {
      return props.row.line;
    }
    return props.row.evidence ?? props.manualWord;
  };
  return (
    <li class={classNames([styles["row"], stateClass(props.row.state)])}>
      <span class={styles["box"]} role="img" aria-label={stateWord(t, props.row.state)}>
        {checkSymbol(props.row.state)}
      </span>
      <span class={styles["rowText"]}>
        <span class={styles["rowName"]}>{props.row.name}</span>
        <span class={styles["rowLine"]}>
          <Show when={props.row.badge}>
            {(badge) => <span class={styles["badge"]}>{badge()}</span>}
          </Show>
          <span>{line()}</span>
        </span>
      </span>
      <Show when={props.time}>
        {(time) => (
          <span class={styles["rowTime"]}>
            {props.row.late === undefined ? time() : `${time()} · ${props.row.late}`}
          </span>
        )}
      </Show>
    </li>
  );
};
