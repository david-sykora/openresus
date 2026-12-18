import { Show } from "solid-js";
import { Dynamic } from "solid-js/web";

import { classNames } from "./class-names.js";
import styles from "./Disclosure.module.css";
import { LinkButton } from "./LinkButton.js";
import { ChevronDownIcon } from "./paper-icons.js";

import type { Component, JSX } from "solid-js";

/** The heading level a page may wrap the toggle of a {@link Disclosure} in. */
export type DisclosureHeadingLevel = "h2" | "h3";

/**
 * How a {@link Disclosure} looks (SX-34): `link` is the underlined action of the landing page, `card`
 * a bordered card whose head has the label on the left and a muted count on the right, `row` a
 * full-width row between two hairlines with an underlined label and a muted line under it, `section`
 * the toggle of a page section (SX-79): a bold heading-size row, at least 56 px high, the label on the
 * left and the chevron on the right, with no frame.
 */
export type DisclosureVariant = "link" | "card" | "row" | "section";

/** Props of {@link DisclosureToggle}. */
export interface DisclosureToggleProps {
  /** Visible label of the toggle. It is also its accessible name. */
  readonly label: string;
  /** Whether the content is open. The page owns the state. */
  readonly open: boolean;
  /** Called with the requested state when the toggle is activated. */
  readonly onToggle: (open: boolean) => void;
  /** Id of the region the toggle opens (`aria-controls`). */
  readonly regionId: string;
  /** Wraps the toggle in a heading of this level. Without it the toggle stands alone. */
  readonly headingLevel?: DisclosureHeadingLevel | undefined;
  /** The id of the heading, so that a section can be labelled by it; only with `headingLevel`. */
  readonly headingId?: string | undefined;
  /** The look of the toggle; `link` when absent. */
  readonly variant?: DisclosureVariant | undefined;
  /** A muted text at the right of a `card` toggle, for example a count. */
  readonly meta?: string | undefined;
  /** A muted line under the label of a `card` or `row` toggle. */
  readonly description?: string | undefined;
  /**
   * The `description` keeps its line breaks, one muted line for each, so a card can name several
   * reasons (the locked group of the scenario list, SX-64). Without it a line break is a space.
   */
  readonly descriptionLines?: boolean | undefined;
  /** An icon before the label of a `card` toggle. It is decoration and hidden from assistive technology. */
  readonly leadingIcon?: JSX.Element;
}

/** Props of {@link DisclosureRegion}. */
export interface DisclosureRegionProps {
  /** Whether the content is open. The page owns the state. */
  readonly open: boolean;
  /** Id of the region, the one the toggle names in `aria-controls`. */
  readonly regionId: string;
  /**
   * Mounts the content only while it is open (the default), so nothing inside is requested before
   * the first opening. With `false` the content is always mounted and hidden while closed.
   */
  readonly mountWhenOpen?: boolean | undefined;
  /** The content of the region. */
  readonly children: JSX.Element;
}

/** Props of {@link Disclosure}: the props of the toggle and of the region. */
export interface DisclosureProps
  extends DisclosureToggleProps, Omit<DisclosureRegionProps, "open" | "regionId"> {}

/** Props of {@link Chevron}. */
interface ChevronProps {
  readonly open: boolean;
}

/** The chevron of a toggle; it turns when the region is open. */
const Chevron: Component<ChevronProps> = (props) => {
  return (
    <ChevronDownIcon
      class={classNames([styles["chevron"], props.open ? styles["chevronOpen"] : undefined])}
    />
  );
};

/** The classes of a full-width toggle: the button and its label. */
interface BoxClasses {
  readonly toggle: string | undefined;
  readonly label: string | undefined;
}

/** The classes of the `card`, `row` and `section` variants. */
function boxClasses(variant: DisclosureVariant | undefined): BoxClasses {
  switch (variant) {
    case "row":
      return { toggle: styles["rowToggle"], label: styles["rowLabel"] };
    case "section":
      return { toggle: styles["sectionToggle"], label: styles["sectionLabel"] };
    case "link":
    case "card":
    case undefined:
      return { toggle: styles["cardToggle"], label: styles["cardLabel"] };
    default: {
      const unexpected: never = variant;
      return unexpected;
    }
  }
}

/** The toggle of the `card`, `row` and `section` variants: a full-width button with its label, lines and chevron. */
const BoxToggle: Component<DisclosureToggleProps> = (props) => {
  const classes = (): BoxClasses => boxClasses(props.variant);
  return (
    <button
      type="button"
      class={classes().toggle}
      aria-expanded={props.open}
      aria-controls={props.regionId}
      onClick={() => {
        props.onToggle(!props.open);
      }}
    >
      <Show when={props.leadingIcon}>
        {(icon) => (
          <span class={styles["lead"]} aria-hidden="true">
            {icon()}
          </span>
        )}
      </Show>
      <span class={styles["text"]}>
        <span class={classes().label}>{props.label}</span>
        <Show when={props.description}>
          {(text) => (
            <span
              class={classNames([
                styles["description"],
                props.descriptionLines === true ? styles["descriptionLines"] : undefined,
              ])}
            >
              {text()}
            </span>
          )}
        </Show>
      </span>
      <Show when={props.meta}>{(text) => <span class={styles["meta"]}>{text()}</span>}</Show>
      <Chevron open={props.open} />
    </button>
  );
};

/** The toggle of the `link` variant: a {@link LinkButton} with a chevron. */
const LinkToggle: Component<DisclosureToggleProps> = (props) => {
  return (
    <LinkButton
      label={props.label}
      expanded={props.open}
      controls={props.regionId}
      trailingIcon={<Chevron open={props.open} />}
      onClick={() => {
        props.onToggle(!props.open);
      }}
    />
  );
};

/**
 * The toggle of a disclosure, drawn as a {@link LinkButton} with a chevron that turns when the region
 * is open (LK-07), or, with the `card`, `row` or `section` variant, as a full-width button (SX-34, SX-79). It has
 * `aria-expanded` and `aria-controls`. A page that wants the region elsewhere than next to the toggle
 * uses it with {@link DisclosureRegion}; {@link Disclosure} puts both together.
 */
export const DisclosureToggle: Component<DisclosureToggleProps> = (props) => {
  return (
    <Dynamic component={props.headingLevel ?? "div"} id={props.headingId} class={styles["head"]}>
      <Show
        when={props.variant !== undefined && props.variant !== "link"}
        fallback={<LinkToggle {...props} />}
      >
        <BoxToggle {...props} />
      </Show>
    </Dynamic>
  );
};

/** The region a {@link DisclosureToggle} opens: a plain block that holds the content while it is open. */
export const DisclosureRegion: Component<DisclosureRegionProps> = (props) => {
  return (
    <div id={props.regionId} hidden={!props.open}>
      <Show when={props.open || props.mountWhenOpen === false}>{props.children}</Show>
    </div>
  );
};

/**
 * A toggle and the region it opens, one after the other (LK-07). Opening neither moves the focus nor
 * scrolls: the focus stays on the toggle. The `card` variant draws toggle and region as one bordered
 * card (SX-34).
 */
export const Disclosure: Component<DisclosureProps> = (props) => {
  return (
    <div
      class={classNames([
        styles["disclosure"],
        props.variant === "card" ? styles["card"] : undefined,
      ])}
    >
      <DisclosureToggle
        label={props.label}
        open={props.open}
        onToggle={props.onToggle}
        regionId={props.regionId}
        headingLevel={props.headingLevel}
        headingId={props.headingId}
        variant={props.variant}
        meta={props.meta}
        description={props.description}
        descriptionLines={props.descriptionLines}
        leadingIcon={props.leadingIcon}
      />
      <DisclosureRegion
        open={props.open}
        regionId={props.regionId}
        mountWhenOpen={props.mountWhenOpen}
      >
        {props.children}
      </DisclosureRegion>
    </div>
  );
};
