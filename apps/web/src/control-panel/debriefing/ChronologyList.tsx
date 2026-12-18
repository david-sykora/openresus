import { For, Index, Show, createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { classNames } from "../../ui/class-names.js";
import styles from "./debriefing.module.css";

import type { ChronologyRow } from "./chronology-model.js";
import type { Component } from "solid-js";

/** How many rows the list shows at first, and how many more "Show older entries" adds (TS-72). */
export const CHRONOLOGY_WINDOW = 200;

/** Props of {@link ChronologyList}. */
export interface ChronologyListProps {
  readonly rows: readonly ChronologyRow[];
  /** A tap on a row. */
  readonly onOpen: (row: ChronologyRow) => void;
}

/** Props of one row. */
interface RowProps {
  readonly row: ChronologyRow;
  readonly onOpen: (row: ChronologyRow) => void;
}

/** One row: the run time, the text with its marks "retracted" and "edited", and the tag at the right. */
const Item: Component<RowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <li class={styles["entry"]}>
      <button
        type="button"
        id={`debrief-row-${props.row.key}`}
        class={classNames([
          styles["entryButton"],
          props.row.retracted ? styles["retracted"] : undefined,
        ])}
        onClick={() => {
          props.onOpen(props.row);
        }}
      >
        <span class={styles["entryTime"]}>{props.row.timeText}</span>
        <span class={styles["entryText"]}>
          <span
            data-analytics-mask=""
            class={classNames([
              styles["entryLabel"],
              props.row.manual ? styles["manual"] : undefined,
            ])}
          >
            {props.row.text}
          </span>
          <Show when={props.row.retracted}>
            <span class={styles["flag"]}>{t("controlPanel.debriefing.chronology.retracted")}</span>
          </Show>
          <Show when={props.row.edited}>
            <span class={styles["flag"]}>{t("controlPanel.debriefing.chronology.edited")}</span>
          </Show>
          <For each={props.row.annotations}>
            {(text) => (
              <span class={styles["annotation"]} data-analytics-mask="">
                {t("controlPanel.debriefing.chronology.annotation", { text })}
              </span>
            )}
          </For>
        </span>
        <span
          class={classNames([
            styles["entryTag"],
            props.row.tagKind === "letters" ? styles["letters"] : undefined,
          ])}
        >
          {props.row.tag}
        </span>
      </button>
    </li>
  );
};

/**
 * The chronological list (DB-04): the rows in the order of the timeline. A run has hundreds of
 * entries, so the list shows the latest 200 and a button that adds 200 older ones (TS-72).
 */
export const ChronologyList: Component<ChronologyListProps> = (props) => {
  const { t } = useTranslator();
  const [shown, setShown] = createSignal(CHRONOLOGY_WINDOW);
  const hidden = (): number => Math.max(0, props.rows.length - shown());
  const visible = (): readonly ChronologyRow[] => props.rows.slice(-shown());
  return (
    <Show
      when={props.rows.length > 0}
      fallback={<p class={styles["empty"]}>{t("controlPanel.debriefing.chronology.empty")}</p>}
    >
      <Show when={hidden() > 0}>
        <Button
          variant="quiet"
          label={t("controlPanel.debriefing.chronology.showOlder", { count: hidden() })}
          onClick={() => {
            setShown((current) => current + CHRONOLOGY_WINDOW);
          }}
        />
      </Show>
      <ol class={styles["entries"]}>
        <Index each={visible()}>{(row) => <Item row={row()} onOpen={props.onOpen} />}</Index>
      </ol>
    </Show>
  );
};
