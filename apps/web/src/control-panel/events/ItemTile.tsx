import { Show, createMemo } from "solid-js";

import type { EventCatalogueItem } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { classNames } from "../../ui/class-names.js";
import { itemCommand } from "./entry-commands.js";
import { lastEntryOf, shownEntryTime } from "./entry-state.js";
import styles from "./event-sheet.module.css";
import { itemName } from "./item-text.js";

import type { EventSheetState } from "./use-event-sheet.js";
import type { Component } from "solid-js";

/** Props of {@link ItemTile}. */
export interface ItemTileProps {
  readonly item: EventCatalogueItem;
  readonly state: EventSheetState;
  /** The tile takes the whole row (the resuscitation team call). */
  readonly wide?: boolean;
  /** Called after the session accepted the entry. */
  readonly onRecorded?: () => void;
}

/**
 * A call, procedure or state item: one tap records it. An item that was entered shows the time of
 * its last entry that was not retracted and a bar on its left edge. The time since the call of a
 * paired item is left to the history (OQ-328).
 */
export const ItemTile: Component<ItemTileProps> = (props) => {
  const { t } = useTranslator();
  const last = createMemo(() => lastEntryOf(props.state.items(), props.item.id));
  const timeText = (): string => {
    const entry = last();
    if (entry === undefined) {
      return "";
    }
    const shown = shownEntryTime(entry, props.state.startedAtMs(), props.state.pauses());
    return shown.kind === "run" ? shown.text : t("controlPanel.shell.beforeRun");
  };
  return (
    <button
      type="button"
      class={classNames([
        styles["tile"],
        last() === undefined ? undefined : styles["entered"],
        props.wide === true ? styles["wideTile"] : undefined,
      ])}
      disabled={!props.state.canRecord()}
      onClick={() => {
        const { item } = props;
        void props.state
          .record(`item:${item.id}`, (atMs) => itemCommand(item, atMs))
          .then((accepted) => {
            if (accepted) {
              props.onRecorded?.();
            }
          });
      }}
    >
      <span class={styles["tileName"]}>{itemName(t, props.item)}</span>
      <Show when={last()}>
        <span class={styles["tileTime"]}>{timeText()}</span>
      </Show>
    </button>
  );
};
