import { Show } from "solid-js";

import styles from "./Screen.module.css";

import type { Component } from "solid-js";

/** Props of {@link NumberedLine}. */
export interface NumberedLineProps {
  /** The whole text of the line, for example `PR 72 /min`. */
  readonly text: string;
  /** The number inside the text; it is drawn Bold (G1-SCR-011, G1-SCR-012). */
  readonly value: string;
}

/**
 * The text of a small line under a value, with the number inside it in Bold. The text is split
 * around the first place where the number stands; a text that does not contain it is drawn whole.
 * The parts sit in one inline element, because the box of the line is a flex container that drops
 * the spaces at the edges of its items.
 */
export const NumberedLine: Component<NumberedLineProps> = (props) => {
  const at = (): number => props.text.indexOf(props.value);
  return (
    <span>
      <Show when={at() >= 0} fallback={props.text}>
        {props.text.slice(0, at())}
        <span class={styles["lineNumber"]}>{props.value}</span>
        {props.text.slice(at() + props.value.length)}
      </Show>
    </span>
  );
};
