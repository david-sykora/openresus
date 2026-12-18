import { For } from "solid-js";

import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { useLinkReason } from "./link-reason.js";
import styles from "./scenario-list.module.css";
import { ScenarioListRow } from "./ScenarioListRow.js";

import type { ScenarioSectionContext } from "./scenario-context.js";
import type { ScenarioSectionState } from "./use-scenario-section.js";
import type { Component } from "solid-js";

/** Props of {@link ScenarioRows}. */
export interface ScenarioRowsProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
  readonly items: readonly ScenarioListItem[];
}

/**
 * The rows of one card of the list (SX-62): a button row per scenario that is disabled while a command
 * is in flight and while the panel is not joined, except the chosen scenario's row, which sends nothing
 * and only returns to the card.
 */
export const ScenarioRows: Component<ScenarioRowsProps> = (props) => {
  const linkReason = useLinkReason();
  return (
    <div class={styles["rows"]}>
      <For each={props.items}>
        {(item) => {
          const chosen = (): boolean => item.id === props.ctx.chosenId();
          return (
            <ScenarioListRow
              title={item.title}
              chosen={chosen()}
              busy={props.section.pickingId() === item.id}
              disabled={props.ctx.busy() || (!chosen() && props.ctx.offline())}
              describedBy={props.ctx.offline() && !chosen() ? linkReason() : undefined}
              onPick={() => {
                props.section.pickRow(item.id);
              }}
            />
          );
        }}
      </For>
    </div>
  );
};
