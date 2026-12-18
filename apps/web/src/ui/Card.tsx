import { Show, createUniqueId } from "solid-js";

import styles from "./Card.module.css";
import { classNames } from "./class-names.js";

import type { Component, JSX } from "solid-js";

/** How a {@link Card} stands out from the page. */
export type CardVariant = "raised" | "flat";

/** Props of {@link Card}. */
export interface CardProps {
  /** Bold heading of the card. Without a title and `actions` there is no head row. */
  readonly title?: string;
  /**
   * Keeps the title as the accessible name of the card but does not draw it; the head row then
   * holds only the `actions`, if any.
   */
  readonly titleHidden?: boolean;
  /** Controls at the right end of the head row. */
  readonly actions?: JSX.Element;
  /** `raised` has the card shadow, `flat` has only the hairline. */
  readonly variant: CardVariant;
  /** The content. */
  readonly children?: JSX.Element;
}

/** A surface that groups related content, with an optional head row. */
export const Card: Component<CardProps> = (props) => {
  const titleId = createUniqueId();
  const hidden = (): boolean => props.titleHidden === true;
  return (
    <section
      class={classNames([
        styles["card"],
        props.variant === "raised" ? styles["raised"] : undefined,
      ])}
      data-variant={props.variant}
      aria-labelledby={props.title === undefined ? undefined : titleId}
    >
      <Show when={props.title}>
        {(title) => (
          <Show
            when={!hidden()}
            fallback={
              <h3 id={titleId} class={styles["hidden"]}>
                {title()}
              </h3>
            }
          >
            <div class={styles["head"]}>
              <h3 id={titleId} class={styles["title"]}>
                {title()}
              </h3>
              <Show when={props.actions}>
                {(actions) => <div class={styles["actions"]}>{actions()}</div>}
              </Show>
            </div>
          </Show>
        )}
      </Show>
      <Show when={props.title === undefined || hidden() ? props.actions : undefined}>
        {(actions) => (
          <div class={styles["head"]}>
            <div class={styles["actions"]}>{actions()}</div>
          </div>
        )}
      </Show>
      {props.children}
    </section>
  );
};
