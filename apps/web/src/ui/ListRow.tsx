import { Show } from "solid-js";

import { classNames } from "./class-names.js";
import styles from "./ListRow.module.css";

import type { Component, JSX } from "solid-js";

/** The colour of the title and the subtitle of a {@link ListRow}. */
export type ListRowTone = "ok" | "warn" | "danger" | "accent";

/** Props of {@link ListRow}. */
export interface ListRowProps {
  /** Icon before the text; decorative. */
  readonly icon?: JSX.Element;
  /** First line. */
  readonly title: string;
  /** Second line, smaller. */
  readonly subtitle?: string;
  /** Colour of both lines; the ordinary text colours when omitted. */
  readonly tone?: ListRowTone;
  /** A value in the monospace font, large; for example a rate or a timer. */
  readonly value?: string;
  /**
   * Makes the value a button that calls this; `valueLabel` is then its accessible name. The
   * value is a plain text without it.
   */
  readonly onValueClick?: () => void;
  /** Accessible name of the value button; the value text itself when omitted. */
  readonly valueLabel?: string;
  /** Greys the value button and keeps it from reacting. */
  readonly valueDisabled?: boolean;
  /** A short line under the value, for example a trend or a warning. */
  readonly valueNote?: string | undefined;
  /** Colours the note `warn`; the muted colour otherwise. */
  readonly valueNoteTone?: "warn" | undefined;
  /** Controls at the right end of the row. */
  readonly actions?: JSX.Element;
  /** A line under the whole row, inside its box, for example a chip with a button. */
  readonly footer?: JSX.Element;
}

/** A row of a list: icon, two lines, a mono value and actions. */
export const ListRow: Component<ListRowProps> = (props) => {
  return (
    <div class={styles["row"]} data-tone={props.tone}>
      <div class={styles["main"]}>
        <Show when={props.icon}>
          {(icon) => (
            <span class={styles["icon"]} aria-hidden="true">
              {icon()}
            </span>
          )}
        </Show>
        <div class={styles["text"]}>
          <span class={styles["title"]}>{props.title}</span>
          <Show when={props.subtitle}>
            {(subtitle) => <span class={styles["subtitle"]}>{subtitle()}</span>}
          </Show>
        </div>
        <Show when={props.value}>
          {(value) => (
            <div class={styles["valueBox"]}>
              <Show
                when={props.onValueClick}
                fallback={<span class={styles["value"]}>{value()}</span>}
              >
                {(onClick) => (
                  <button
                    type="button"
                    class={classNames([styles["value"], styles["valueButton"]])}
                    aria-label={props.valueLabel}
                    disabled={props.valueDisabled === true}
                    onClick={() => {
                      onClick()();
                    }}
                  >
                    {value()}
                  </button>
                )}
              </Show>
              <Show when={props.valueNote}>
                {(note) => (
                  <span class={styles["note"]} data-tone={props.valueNoteTone}>
                    {note()}
                  </span>
                )}
              </Show>
            </div>
          )}
        </Show>
        <Show when={props.actions}>
          {(actions) => <div class={styles["actions"]}>{actions()}</div>}
        </Show>
      </div>
      <Show when={props.footer}>{(footer) => <div class={styles["footer"]}>{footer()}</div>}</Show>
    </div>
  );
};
