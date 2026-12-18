import { classNames } from "./class-names.js";
import styles from "./ItemCard.module.css";

import type { Component, JSX } from "solid-js";

/** Props of {@link ItemCard}. */
export interface ItemCardProps {
  /** Draws the 2 px accent edge of the chosen item. */
  readonly selected?: boolean;
  /** Draws an empty slot: dashed edge, no surface. */
  readonly dashed?: boolean;
  /** Accessible name of the card when it is a group of controls. */
  readonly label?: string | undefined;
  /** The name on the left and the actions on the right. */
  readonly children: JSX.Element;
}

/**
 * A card of a repeated item, such as a monitor of the session: surface, hairline edge, radius and
 * 0.75 rem padding; the name stands on the left, the actions on the right (UI-29). It is a group
 * named by `label`.
 */
export const ItemCard: Component<ItemCardProps> = (props) => {
  return (
    <div
      role="group"
      aria-label={props.label}
      class={classNames([
        styles["card"],
        props.selected === true ? styles["selected"] : undefined,
        props.dashed === true ? styles["dashed"] : undefined,
      ])}
      data-selected={props.selected === true ? "true" : undefined}
      data-empty={props.dashed === true ? "true" : undefined}
    >
      {props.children}
    </div>
  );
};
