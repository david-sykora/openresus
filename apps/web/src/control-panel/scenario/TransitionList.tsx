import { Index, Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./transition-list.module.css";

import type { TransitionRowModel } from "./transition-rows.js";
import type { Component } from "solid-js";

/** Props of {@link TransitionList}. */
export interface TransitionListProps {
  readonly rows: readonly TransitionRowModel[];
  readonly disabled: boolean;
  readonly onFire: (transitionIndex: number) => void;
}

/** Props of one row. */
interface TransitionRowProps {
  readonly row: TransitionRowModel;
  readonly disabled: boolean;
  readonly onFire: (transitionIndex: number) => void;
}

/**
 * One transition. The row is a button over the whole box; the text is hidden from
 * assistive technology because the name of the button says it all, and the source badge stands
 * above the button: focusable, with its tooltip.
 */
const TransitionRow: Component<TransitionRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <li
      class={styles["row"]}
      data-deterioration={props.row.deterioration ? "true" : undefined}
      data-proposed={props.row.proposed ? "true" : undefined}
      data-suppressed={props.row.suppressed ? "true" : undefined}
      style={{ "--fill": `${String(Math.round(props.row.fill * 100))}%` }}
    >
      <button
        type="button"
        class={styles["hit"]}
        disabled={props.disabled}
        aria-label={props.row.accessibleName}
        onClick={() => {
          props.onFire(props.row.index);
        }}
      />
      <span class={styles["target"]} aria-hidden="true">
        <Show when={props.row.deterioration}>
          <span class={styles["prefix"]}>{t("controlPanel.scenario.card.deterioration")} </span>
        </Show>
        {t("controlPanel.scenario.card.target", { phase: props.row.target })}
      </span>
      <Show when={props.row.countdown}>
        {(countdown) => (
          <span class={styles["countdown"]} aria-hidden="true">
            {countdown()}
          </span>
        )}
      </Show>
      <span class={styles["detail"]}>
        <span class={styles["source"]} tabIndex={0} title={props.row.sourceHint}>
          {props.row.sourceWord}
        </span>
        <span class={styles["label"]} aria-hidden="true">
          {props.row.label}
          <Show when={props.row.suppressed}>
            {" · "}
            {t("controlPanel.scenario.card.suppressed")}
          </Show>
        </span>
      </span>
    </li>
  );
};

/** The rows of the transitions of the current phase. */
export const TransitionList: Component<TransitionListProps> = (props) => {
  return (
    <ul class={styles["rows"]}>
      <Index each={props.rows}>
        {(row) => <TransitionRow row={row()} disabled={props.disabled} onFire={props.onFire} />}
      </Index>
    </ul>
  );
};
