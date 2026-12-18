import { Index, Show, createEffect, on } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { LiveRegion } from "../../ui/LiveRegion.js";
import styles from "./phase-cards.module.css";
import { scrollCurrentIntoView } from "./scroll-current.js";
import { TasksButton } from "./TasksButton.js";

import type { PhaseCardModel } from "./phase-cards-model.js";
import type { TasksButtonModel } from "./tasks-button-model.js";
import type { Component } from "solid-js";

/** Props of {@link PhaseCards}. */
export interface PhaseCardsProps {
  readonly cards: readonly PhaseCardModel[];
  /** The button "Tasks m/n" before the cards (MX-20). */
  readonly tasks: TasksButtonModel;
  /** Every card is greyed: the scenario ended, the panel is not joined or an answer is awaited. */
  readonly disabled: boolean;
  /** A command of the scenario is in flight (`aria-busy`). */
  readonly busy: boolean;
  /** The words of the last refusal, or that the panel is offline, for the live region under the row. */
  readonly message: string;
  /** A tap on a card that is not current. */
  readonly onJump: (card: PhaseCardModel) => void;
  /** A tap on "Tasks m/n". */
  readonly onTasks: () => void;
}

/** Props of the details of a card. */
interface CardDetailsProps {
  readonly card: PhaseCardModel;
}

/** Props of one card. */
interface CardProps {
  readonly card: PhaseCardModel;
  readonly disabled: boolean;
  readonly onJump: (card: PhaseCardModel) => void;
}

/** The pill "AUTO" before the label of an automatic transition. */
const AutoWord: Component = () => {
  const { t } = useTranslator();
  return <span class={styles["autoWord"]}>{t("controlPanel.scenario.card.auto")}</span>;
};

/** Line 2 and line 3 of a card. */
const CardDetails: Component<CardDetailsProps> = (props) => (
  <>
    <Show when={props.card.sets !== undefined || props.card.flag !== undefined}>
      <span class={styles["sets"]}>
        <Show when={props.card.sets}>
          {(sets) => <span class={styles["setsText"]}>{sets()}</span>}
        </Show>
        <Show when={props.card.flag}>{(flag) => <span class={styles["flag"]}>{flag()}</span>}</Show>
      </span>
    </Show>
    <Show when={props.card.tag}>
      {(tag) => (
        <span class={styles["tag"]}>
          <Show when={tag().auto}>
            <AutoWord />
          </Show>
          <span class={styles["tagLabel"]}>{tag().label}</span>
        </span>
      )}
    </Show>
  </>
);

/** One card: a button of its own, `aria-current` while it is the current phase. */
const Card: Component<CardProps> = (props) => (
  <li class={styles["item"]}>
    <button
      type="button"
      class={styles["card"]}
      data-state={props.card.state}
      data-deterioration={props.card.deterioration ? "true" : undefined}
      disabled={props.disabled}
      aria-current={props.card.state === "current" ? "step" : undefined}
      aria-label={props.card.accessibleName}
      onClick={() => {
        if (props.card.state !== "current") {
          props.onJump(props.card);
        }
      }}
    >
      <span class={styles["heading"]}>{props.card.heading}</span>
      <CardDetails card={props.card} />
    </button>
  </li>
);

/**
 * The phase strip (MX-10..MX-14): one card per phase in a row that scrolls sideways inside itself.
 * The row itself takes the focus while every card is disabled, so a keyboard user can still scroll
 * it. The current phase is scrolled into view when it changes (smoothly, instantly under
 * `prefers-reduced-motion`, by the CSS of the row). A tap on a card that is not current asks the
 * owner to jump; the current card does nothing. The button "Tasks m/n" stands before the cards,
 * separated by a hairline (MX-20).
 */
export const PhaseCards: Component<PhaseCardsProps> = (props) => {
  const { t } = useTranslator();
  let row: HTMLOListElement | undefined;
  createEffect(
    on(
      () => props.cards.find((card) => card.state === "current")?.id,
      () => {
        if (row !== undefined) {
          scrollCurrentIntoView(row);
        }
      },
    ),
  );
  return (
    <div class={styles["strip"]} data-modal-inert="" data-region="phases" aria-busy={props.busy}>
      <div class={styles["slot"]}>
        <TasksButton model={props.tasks} onOpen={props.onTasks} />
      </div>
      <div class={styles["main"]}>
        <ol
          ref={(element) => {
            row = element;
          }}
          class={styles["row"]}
          tabindex={props.disabled ? 0 : undefined}
          aria-label={t("controlPanel.scenario.strip.label")}
        >
          <Index each={props.cards}>
            {(card) => <Card card={card()} disabled={props.disabled} onJump={props.onJump} />}
          </Index>
        </ol>
        <div class={styles["message"]}>
          <LiveRegion message={props.message} />
        </div>
      </div>
    </div>
  );
};
