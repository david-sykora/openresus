import { Show } from "solid-js";

import styles from "./LiveRegion.module.css";

import type { Component } from "solid-js";

/** Props of {@link LiveRegion} and {@link Toast}. */
export interface LiveRegionProps {
  /** The announced text. An empty string announces nothing. */
  readonly message: string;
}

/** A polite live region. Status changes are announced without moving focus. */
export const LiveRegion: Component<LiveRegionProps> = (props) => {
  return (
    <div class={styles["region"]} role="status" aria-live="polite">
      {props.message}
    </div>
  );
};

/** A polite toast. The message is text, not colour alone. */
export const Toast: Component<LiveRegionProps> = (props) => {
  return (
    <Show when={props.message.length > 0}>
      <div class={styles["toast"]} role="status" aria-live="polite">
        {props.message}
      </div>
    </Show>
  );
};
