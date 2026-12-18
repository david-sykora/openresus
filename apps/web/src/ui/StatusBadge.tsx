import { classNames } from "./class-names.js";
import styles from "./StatusBadge.module.css";

import type { Component } from "solid-js";

/**
 * A colour that accompanies the badge word. The word stays without it. `selected` is the pill of
 * the chosen item, in the selection colours with an accent border (PV-04).
 */
export type BadgeTone = "neutral" | "ok" | "warn" | "danger" | "selected";

/** Props of {@link StatusBadge}. */
export interface StatusBadgeProps {
  /** The state word. Colour never replaces it. */
  readonly label: string;
  /** Optional colour. Neutral uses the ordinary text colour. */
  readonly tone: BadgeTone;
}

function toneClass(tone: BadgeTone): string | undefined {
  switch (tone) {
    case "neutral":
      return undefined;
    case "ok":
      return styles["ok"];
    case "warn":
      return styles["warn"];
    case "danger":
      return styles["danger"];
    case "selected":
      return styles["selected"];
    default: {
      const unexpected: never = tone;
      return unexpected;
    }
  }
}

/** A status word, with an optional colour that repeats the word. */
export const StatusBadge: Component<StatusBadgeProps> = (props) => {
  return (
    <span class={classNames([styles["badge"], toneClass(props.tone)])}>
      <span class={styles["dot"]} aria-hidden="true" />
      {props.label}
    </span>
  );
};
