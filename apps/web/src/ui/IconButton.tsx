import { classNames } from "./class-names.js";
import styles from "./IconButton.module.css";

import type { Component, JSX } from "solid-js";

/** How big an {@link IconButton} is drawn: `default` is a 44 px square, `compact` a 32 x 28 px box. */
export type IconButtonSize = "default" | "compact";

/** Props of {@link IconButton}. */
export interface IconButtonProps {
  /** Accessible name; the icon itself is decorative. */
  readonly label: string;
  /** The icon, a glyph or an SVG. */
  readonly children: JSX.Element;
  /** Greyed and not activatable. */
  readonly disabled?: boolean;
  /** Id of the element that describes the button, for example why it is disabled. */
  readonly describedBy?: string | undefined;
  /**
   * `compact` is the box that stands beside a channel name (MX-07): 32 x 28 px visible, with a target
   * of at least 44 x 44 px made by a pseudo element. The default is 44 px square.
   */
  readonly size?: IconButtonSize;
  /** Called on activation. */
  readonly onClick: () => void;
}

/**
 * A small button with an icon and no visible label, 44 px square (UI-25): the "⚙" of a device row.
 * The `compact` size is 32 x 28 px with a 44 px target (MX-07). The accessible name is `label` (PV-04).
 */
export const IconButton: Component<IconButtonProps> = (props) => {
  return (
    <button
      type="button"
      class={classNames([
        styles["button"],
        props.size === "compact" ? styles["compact"] : undefined,
      ])}
      aria-label={props.label}
      aria-describedby={props.describedBy}
      disabled={props.disabled === true}
      onClick={() => {
        props.onClick();
      }}
    >
      <span aria-hidden="true">{props.children}</span>
    </button>
  );
};
