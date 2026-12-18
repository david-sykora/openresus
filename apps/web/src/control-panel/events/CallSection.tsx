import { For } from "solid-js";

import type { EventCatalogueItem } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./event-sheet.module.css";
import { ItemTile } from "./ItemTile.js";

import type { EventSheetState } from "./use-event-sheet.js";
import type { Component } from "solid-js";

/** Props of {@link CallSection}. */
export interface CallSectionProps {
  readonly state: EventSheetState;
  readonly callGrid: readonly EventCatalogueItem[];
  readonly wideCalls: readonly EventCatalogueItem[];
}

/** "Calls": the four calls in a 2 x 2 grid and a full-width tile for the resuscitation team. */
export const CallSection: Component<CallSectionProps> = (props) => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]} aria-labelledby="event-calls-heading">
      <h3 id="event-calls-heading" class={styles["sectionTitle"]}>
        {t("controlPanel.events.calls")}
      </h3>
      <div class={styles["callGrid"]}>
        <For each={props.callGrid}>{(item) => <ItemTile item={item} state={props.state} />}</For>
        <For each={props.wideCalls}>
          {(item) => <ItemTile item={item} state={props.state} wide />}
        </For>
      </div>
    </section>
  );
};
