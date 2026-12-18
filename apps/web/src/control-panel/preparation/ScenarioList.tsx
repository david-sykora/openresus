import { For, Show, createUniqueId, onCleanup, onMount, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { InlineAlert } from "../../ui/InlineAlert.js";
import { TextField } from "../../ui/TextField.js";
import { CategoryCard } from "./CategoryCard.js";
import { ImportBlock } from "./ImportBlock.js";
import { ImportedGroup } from "./ImportedGroup.js";
import { LockedGroup } from "./LockedGroup.js";
import styles from "./scenario-list.module.css";
import { createScenarioPageState } from "./use-scenario-page.js";

import type { ScenarioSectionContext } from "./scenario-context.js";
import type { ScenarioPageState } from "./use-scenario-page.js";
import type { ScenarioSectionState } from "./use-scenario-section.js";
import type { Component } from "solid-js";

/** Props of {@link ScenarioList}. */
export interface ScenarioListProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
}

/** Props of the cards. */
interface CardsProps extends ScenarioListProps {
  readonly state: ScenarioPageState;
}

/** The category cards and, at the end, the locked group (SX-62, SX-64). */
const Cards: Component<CardsProps> = (props) => {
  return (
    <div class={styles["cards"]}>
      <Show when={props.state.imported().length > 0}>
        <ImportedGroup
          ctx={props.ctx}
          section={props.section}
          items={props.state.imported()}
          open={props.state.importedOpen()}
          onToggle={props.state.toggleImported}
        />
      </Show>
      <For each={props.state.groups()}>
        {(group) => (
          <CategoryCard
            ctx={props.ctx}
            section={props.section}
            group={group}
            open={props.state.isOpen(group.category)}
            onToggle={() => {
              props.state.toggle(group.category);
            }}
          />
        )}
      </For>
      <Show when={props.state.locked().length > 0}>
        <LockedGroup
          locked={props.state.locked()}
          reasons={props.state.reasons()}
          open={props.state.lockedOpen()}
          onToggle={props.state.toggleLocked}
        />
      </Show>
    </div>
  );
};

/**
 * The list under the mode choice (SX-62, SX-63): the label "Search scenarios" with the search
 * field, the line "No scenario matches." while nothing matches, the refusal of a tap (an alert
 * under the field, the list stays), the category cards, the locked group and, at the end, the block
 * "Custom scenario" (SI-60). While the list loads it says so, when it could not be read it says
 * that and asks the server again. A list that "Change" opened puts the focus into the search field
 * when it appears. The search and the folds are the state of one appearance of the list: a new list
 * starts empty with its first card open.
 */
export const ScenarioList: Component<ScenarioListProps> = (props) => {
  const { t } = useTranslator();
  const searchId = createUniqueId();
  const ctx = untrack(() => props.ctx);
  const state = createScenarioPageState({ list: ctx.list, models: ctx.models });
  // The problems of the last upload stay until the next upload or until the list is left (SI-65).
  onCleanup(() => {
    ctx.importer.clear();
  });
  onMount(() => {
    if (ctx.list.status() === "failed") {
      ctx.list.retry();
    }
    if (props.section.focusSearch()) {
      document.getElementById(searchId)?.focus();
    }
  });
  return (
    <div class={styles["list"]}>
      <div class={styles["search"]}>
        <TextField
          id={searchId}
          variant="search"
          analyticsMask
          label={t("controlPanel.preparation.scenario.searchLabel")}
          placeholder={t("controlPanel.preparation.scenario.searchPlaceholder")}
          value={state.query()}
          onInput={state.setQuery}
        />
        <p class={styles["noMatch"]} role="status">
          {state.noMatch() ? t("controlPanel.scenario.picker.noMatch") : ""}
        </p>
        <Show when={ctx.pick.refusal()}>
          {(text) => <InlineAlert tone="error" text={text()} />}
        </Show>
      </div>
      <Show
        when={ctx.list.status() === "ready"}
        fallback={
          <InlineAlert
            tone={ctx.list.status() === "failed" ? "error" : "status"}
            text={
              ctx.list.status() === "failed"
                ? t("controlPanel.scenario.picker.failed")
                : t("controlPanel.preparation.scenario.loading")
            }
          />
        }
      >
        <Cards {...props} state={state} />
      </Show>
      <ImportBlock ctx={ctx} section={props.section} />
    </div>
  );
};
