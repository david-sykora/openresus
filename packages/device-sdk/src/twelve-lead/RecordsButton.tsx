import { For, Show, createMemo } from "solid-js";

import type { Translator } from "@openresus/i18n";
import type { ReportId } from "@openresus/protocol";

import styles from "./TwelveLeadView.module.css";

import type { TwelveLeadRecord } from "./twelve-lead-types.js";
import type { Component } from "solid-js";

/** A record with its number on this page (`#n`). */
export interface TwelveLeadEntry {
  /** The record. */
  readonly record: TwelveLeadRecord;
  /** The number of the record on this page, from 1 in the order the records appeared. */
  readonly number: number;
}

/** Props of {@link RecordsButton}. */
export interface RecordsButtonProps {
  /** The records of the page, in the order they appeared. */
  readonly entries: readonly TwelveLeadEntry[];
  /** The display name of the device model, shown in every row. */
  readonly modelName: string;
  /** The translator of the device page. */
  readonly translator: Translator;
  /** Whether the list is open. */
  readonly open: boolean;
  /** Called when the button is pressed. */
  readonly onToggle: () => void;
  /** Called with the id of the record a row asks to open. */
  readonly onOpenRecord: (id: ReportId) => void;
  /** Receives the button element, so the owner can give it the focus back. */
  readonly buttonRef?: (element: HTMLButtonElement) => void;
}

/**
 * The "Records (n)" button at the bottom right of the device page and its list (TL-11): the button
 * exists only while the page has a record; the list shows the newest record first, one row per
 * record with its number, acquisition time and the model name, and a row asks to open the record.
 */
export const RecordsButton: Component<RecordsButtonProps> = (props) => {
  const newestFirst = createMemo(() =>
    props.entries.toSorted((left, right) => right.number - left.number),
  );
  return (
    <Show when={props.entries.length > 0}>
      <button
        type="button"
        class={styles["button"]}
        aria-expanded={props.open}
        ref={(element) => {
          props.buttonRef?.(element);
        }}
        onClick={() => {
          props.onToggle();
        }}
      >
        {props.translator.t("common.deviceHost.twelveLead.recordsButton", {
          n: props.entries.length,
        })}
      </button>
      <Show when={props.open}>
        <ul
          class={styles["list"]}
          aria-label={props.translator.t("common.deviceHost.twelveLead.recordsTitle")}
        >
          <For each={newestFirst()}>
            {(entry) => (
              <li class={styles["item"]}>
                <button
                  type="button"
                  class={styles["row"]}
                  onClick={() => {
                    props.onOpenRecord(entry.record.id);
                  }}
                >
                  {props.translator.t("common.deviceHost.twelveLead.listRow", {
                    n: entry.number,
                    time: entry.record.acquiredClockText,
                    model: props.modelName,
                  })}
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </Show>
  );
};
