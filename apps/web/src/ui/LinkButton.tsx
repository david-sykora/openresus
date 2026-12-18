import { Show } from "solid-js";

import { classNames } from "./class-names.js";
import styles from "./LinkButton.module.css";

import type { Component, JSX } from "solid-js";

/** The values of `aria-current` a link or button may carry. */
export type LinkButtonCurrent = "page" | "step" | "location" | "true";

/** Props of {@link LinkButton}. */
export interface LinkButtonProps {
  /** Visible label. It is also the accessible name. */
  readonly label: string;
  /** Called on activation of the button. Not used by a link. */
  readonly onClick?: () => void;
  /** Makes the action a link to this address. An address with a scheme or `//` opens in a new tab. */
  readonly href?: string | undefined;
  /** An icon before the label. It is decoration and hidden from assistive technology. */
  readonly leadingIcon?: JSX.Element;
  /** An icon after the label. It is decoration and hidden from assistive technology. */
  readonly trailingIcon?: JSX.Element;
  /** 44 px high instead of 48 px, for the head of a dialog. */
  readonly compact?: boolean;
  /** Id of the element. */
  readonly id?: string | undefined;
  /** `aria-expanded`, when the action opens or closes a region. */
  readonly expanded?: boolean | undefined;
  /** `aria-controls`: the id of the region the action opens or closes. */
  readonly controls?: string | undefined;
  /** `aria-current`, for an action that marks where the visitor is. */
  readonly current?: LinkButtonCurrent | undefined;
  /** `aria-describedby`: the id of the element that describes the action. */
  readonly describedBy?: string | undefined;
}

/** Whether an address leaves the app: it has a scheme (`https:`, `mailto:`) or starts with `//`. */
export function isExternalHref(href: string): boolean {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/)/iu.test(href);
}

/** Props of {@link Content}. */
interface ContentProps {
  readonly props: LinkButtonProps;
}

/** The label with its two optional icons. */
const Content: Component<ContentProps> = (content) => {
  return (
    <>
      <Show when={content.props.leadingIcon}>
        {(icon) => (
          <span class={styles["icon"]} aria-hidden="true">
            {icon()}
          </span>
        )}
      </Show>
      <span>{content.props.label}</span>
      <Show when={content.props.trailingIcon}>
        {(icon) => (
          <span class={styles["icon"]} aria-hidden="true">
            {icon()}
          </span>
        )}
      </Show>
    </>
  );
};

/**
 * An underlined action in the text colour (LK-06): a `<button type="button">`, or an `<a>` when
 * `href` is given. An external address opens in a new tab with `rel="noopener noreferrer"`. It is
 * at least 48 px high (44 px with `compact`), never as wide as its container, and shows the ink
 * ring on keyboard focus.
 */
export const LinkButton: Component<LinkButtonProps> = (props) => {
  const className = (): string =>
    classNames([styles["link"], props.compact === true ? styles["compact"] : undefined]);
  return (
    <Show
      when={props.href}
      fallback={
        <button
          type="button"
          id={props.id}
          class={className()}
          aria-expanded={props.expanded}
          aria-controls={props.controls}
          aria-current={props.current}
          aria-describedby={props.describedBy}
          onClick={() => {
            props.onClick?.();
          }}
        >
          <Content props={props} />
        </button>
      }
    >
      {(href) => (
        <a
          id={props.id}
          class={className()}
          href={href()}
          target={isExternalHref(href()) ? "_blank" : undefined}
          rel={isExternalHref(href()) ? "noopener noreferrer" : undefined}
          aria-expanded={props.expanded}
          aria-controls={props.controls}
          aria-current={props.current}
          aria-describedby={props.describedBy}
        >
          <Content props={props} />
        </a>
      )}
    </Show>
  );
};
