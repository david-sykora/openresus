import { For, Show, createMemo } from "solid-js";

import type { ScenarioProgress } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useTextLocale } from "../../i18n/use-text-locale.js";
import { findScenarioDefinition } from "../checklist/scenario-checklist.js";
import { formatRunTime } from "../shell/format-run-time.js";
import { isStopped } from "./card-model.js";
import { EndBlock } from "./EndBlock.js";
import { PhaseCard } from "./PhaseCard.js";
import { liveScenarioMs } from "./scenario-time.js";
import styles from "./scenario-view.module.css";
import { taskNotesOf, transitionConditionsOf } from "./task-marks.js";
import { TransitionList } from "./TransitionList.js";
import { viewCardsOf } from "./view-model.js";

import type { ChecklistState } from "../checklist/use-checklist.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { CardModel } from "./card-model.js";
import type { ViewControls } from "./use-view-controls.js";
import type { Component } from "solid-js";

/** Props of {@link ViewCards}. */
export interface ViewCardsProps {
  readonly client: InstructorSessionClient;
  readonly view: ScenarioProgress;
  readonly card: CardModel;
  readonly state: ChecklistState;
  readonly controls: ViewControls;
  readonly enabled: boolean;
}

/** Props of the transition block. */
interface TransitionBlockProps {
  readonly card: CardModel;
  readonly controls: ViewControls;
  readonly enabled: boolean;
}

/** "TRANSITION TO THE NEXT PHASE" with "tap to force", the end block and the transitions (the same as the card). */
const TransitionBlock: Component<TransitionBlockProps> = (props) => {
  const { t } = useTranslator();
  const disabled = (): boolean => props.controls.disabled();
  return (
    <>
      <Show when={props.card.transitions.length > 0 || props.card.end !== undefined}>
        <p class={styles["section"]}>
          <span class={styles["sectionTitle"]}>{t("controlPanel.scenario.card.transitions")}</span>
          <Show when={props.card.transitions.length > 0}>
            <span class={styles["force"]}>{t("controlPanel.scenario.view.force")}</span>
          </Show>
        </p>
      </Show>
      <Show when={props.card.end}>
        {(end) => <EndBlock end={end()} disabled={disabled()} onEnd={props.controls.askEnd} />}
      </Show>
      <Show when={props.card.transitions.length > 0}>
        <TransitionList
          rows={props.card.transitions}
          disabled={disabled()}
          onFire={props.controls.actions.fire}
        />
      </Show>
    </>
  );
};

/** No condition marker: the cards of the past phases and of the extra groups name no transition. */
const NO_CONDITIONS: ReadonlyMap<string, string> = new Map();

/**
 * The cards under the phase row: the current phase with its description, its tasks and the
 * transitions of the card, then the past phases and the groups of extra tasks (SV-01, SV-03).
 */
export const ViewCards: Component<ViewCardsProps> = (props) => {
  const { t } = useTranslator();
  const textLocale = useTextLocale();
  const definition = createMemo(() => findScenarioDefinition(props.view.scenarioId));
  const cards = createMemo(() => viewCardsOf(props.view, props.state.checklist()));
  const notes = createMemo(() => taskNotesOf(definition(), textLocale()));
  const conditions = createMemo(() =>
    isStopped(props.view) ? NO_CONDITIONS : transitionConditionsOf(t, props.view, definition()),
  );
  const checklistId = (): string => props.state.checklist()?.id ?? "";
  const inPhase = (): string =>
    formatRunTime(
      Math.max(
        0,
        liveScenarioMs(props.client.sessionState()?.run, props.state.nowMs()) -
          props.view.current.enteredMs,
      ),
    );
  return (
    <>
      <PhaseCard
        card={cards().current}
        state={props.state}
        conditions={conditions()}
        badge={t("controlPanel.scenario.view.current", { time: inPhase() })}
        description={props.view.current.description}
        checklistId={checklistId()}
        notes={notes()}
      >
        <TransitionBlock card={props.card} controls={props.controls} enabled={props.enabled} />
      </PhaseCard>
      <div class={styles["columns"]}>
        <For each={cards().past}>
          {(card) => (
            <PhaseCard
              card={card}
              state={props.state}
              conditions={NO_CONDITIONS}
              checklistId={checklistId()}
              notes={notes()}
            />
          )}
        </For>
        <For each={cards().extra}>
          {(card) => (
            <PhaseCard
              card={card}
              state={props.state}
              conditions={NO_CONDITIONS}
              subtitle={t("controlPanel.scenario.view.extra")}
              checklistId={checklistId()}
              notes={notes()}
            />
          )}
        </For>
      </div>
    </>
  );
};
