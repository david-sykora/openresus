import { classNames } from "../../ui/class-names.js";
import styles from "./device.module.css";

import type { Component } from "solid-js";

/** Props of {@link ModelTile}. */
export interface ModelTileProps {
  /** A dashed tile for a monitor that has not connected yet (PV-07). */
  readonly dashed?: boolean;
}

/** A 36 px tile with a small monitor glyph: the icon of a monitor in a list (PV-04, PV-07). */
export const ModelTile: Component<ModelTileProps> = (props) => {
  return (
    <span
      class={classNames([
        styles["modelTile"],
        props.dashed === true ? styles["tileDashed"] : undefined,
      ])}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" class={styles["modelGlyph"]}>
        <rect
          x="3"
          y="5"
          width="18"
          height="12"
          rx="2"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        />
        <path d="M6 11h3l2-3 2 5 2-3h3" fill="none" stroke="currentColor" stroke-width="1.5" />
        <path d="M9 20h6" fill="none" stroke="currentColor" stroke-width="2" />
      </svg>
    </span>
  );
};
