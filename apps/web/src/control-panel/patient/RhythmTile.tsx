import type { RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { rhythmName } from "../shell/message-keys.js";
import { rhythmTileSubtitle } from "./rhythm-tile-model.js";
import styles from "./rhythm-tile.module.css";

import type { Component } from "solid-js";

/** Props of {@link RhythmTile}. */
export interface RhythmTileProps {
  readonly rhythm: RhythmSummary;
  /** The rhythm of the patient: drawn in the selection colours. */
  readonly current: boolean;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly onSelect: (rhythm: RhythmSummary) => void;
}

/**
 * A rhythm as a tile sized to its text: the name, under it whether the rhythm is perfusing
 * with its rate range or has no pulse. A rhythm without perfusion has a 4 px danger edge on the
 * left; the current rhythm is in the selection colours.
 */
export const RhythmTile: Component<RhythmTileProps> = (props) => {
  const { t } = useTranslator();
  return (
    <button
      type="button"
      class={styles["tile"]}
      data-category={props.rhythm.category}
      aria-pressed={props.current}
      disabled={props.disabled || props.busy}
      aria-busy={props.busy && props.current ? true : undefined}
      onClick={() => {
        props.onSelect(props.rhythm);
      }}
    >
      <span class={styles["name"]}>{rhythmName(t, props.rhythm.labelKey) ?? props.rhythm.id}</span>
      <span class={styles["subtitle"]}>{rhythmTileSubtitle(t, props.rhythm)}</span>
    </button>
  );
};
