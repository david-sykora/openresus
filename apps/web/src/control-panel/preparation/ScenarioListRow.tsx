import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./scenario-list-row.module.css";
import { SpinnerArcIcon } from "./setup-icons.js";
import spinner from "./setup-spinner.module.css";

import type { Component } from "solid-js";

/** Props of {@link ScenarioListRow}. */
export interface ScenarioListRowProps {
  readonly title: string;
  /** The training has this scenario: the row says "Chosen" instead of "Choose". */
  readonly chosen: boolean;
  /** A tap on this row is in flight: the row is busy and shows the spinner instead of "Choose". */
  readonly busy: boolean;
  /** The row is greyed: another command is in flight, or the panel is not joined. */
  readonly disabled: boolean;
  /** The id of the element that says why the row is disabled, for assistive technology. */
  readonly describedBy: string | undefined;
  readonly onPick: () => void;
}

/**
 * One scenario of the list (SX-62): one button, at least 44 px high, with the title and, on the
 * right, the underlined "Choose"; the chosen scenario's row shows "Chosen" while the list is open
 * after "Change". Its accessible name is the title followed by the word. A busy row shows the
 * spinner of the shared busy look and `aria-busy`.
 */
export const ScenarioListRow: Component<ScenarioListRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <button
      type="button"
      class={styles["row"]}
      disabled={props.disabled}
      aria-busy={props.busy ? true : undefined}
      aria-describedby={props.describedBy}
      onClick={() => {
        props.onPick();
      }}
    >
      <span class={styles["title"]}>{props.title}</span>{" "}
      <Show
        when={props.busy}
        fallback={
          <span class={styles["action"]}>
            {props.chosen
              ? t("controlPanel.preparation.chosen")
              : t("controlPanel.preparation.scenario.pick")}
          </span>
        }
      >
        <SpinnerArcIcon class={spinner["turn"]} size={18} />
      </Show>
    </button>
  );
};
