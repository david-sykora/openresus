import { Index } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./debriefing.module.css";

import type { KeyTileModel } from "./key-time-model.js";
import type { Component } from "solid-js";

/** Props of {@link KeyTimeTiles}. */
export interface KeyTimeTilesProps {
  readonly tiles: readonly KeyTileModel[];
}

/**
 * The six key-time tiles: a small label, the value in large type and a detail line (DB-02). The
 * tiles are a list of plain text, so a screen reader reads each as "label value detail".
 */
export const KeyTimeTiles: Component<KeyTimeTilesProps> = (props) => {
  const { t } = useTranslator();
  return (
    <ul class={styles["tiles"]} aria-label={t("controlPanel.debriefing.keyTimes.group")}>
      <Index each={props.tiles}>
        {(tile) => (
          <li class={styles["tile"]} data-tile={tile().id}>
            <span class={styles["tileLabel"]}>{tile().label}</span>
            <span class={styles["tileValue"]}>{tile().value}</span>
            <span class={styles["tileDetail"]}>{tile().detail}</span>
          </li>
        )}
      </Index>
    </ul>
  );
};
