import { Show, createUniqueId } from "solid-js";

import { classNames } from "../../ui/class-names.js";
import styles from "./more-section.module.css";

import type { Component, JSX } from "solid-js";

/** Props of {@link MoreSection}. */
export interface MoreSectionProps {
  /** The `h2` of the section. Without it the heading is drawn by the content and named by `labelledBy`. */
  readonly title?: string | undefined;
  /**
   * The id of a heading that the content draws itself (the toggle of "Advanced", SX-79). The
   * section is labelled by it and has 8 px above instead of 20 px (24 px from `--split`), because
   * the toggle is 56 px high and brings its own space.
   */
  readonly labelledBy?: string | undefined;
  /** More air between the parts (14 px, 16 px from `--split`), for the section with the QR code (SX-77). */
  readonly loose?: boolean | undefined;
  /** The content under the heading. */
  readonly children: JSX.Element;
}

/**
 * One section of the page "More" (SX-76): a `section` labelled by its `h2` (17 px, 18 px from
 * `--split`, bold) with 20 px above, 24 px below and a 1 px hairline under it.
 */
export const MoreSection: Component<MoreSectionProps> = (props) => {
  const headingId = createUniqueId();
  return (
    <section
      class={classNames([
        styles["section"],
        props.loose === true ? styles["loose"] : undefined,
        props.title === undefined ? styles["toggle"] : undefined,
      ])}
      aria-labelledby={props.title === undefined ? props.labelledBy : headingId}
    >
      <Show when={props.title}>
        {(title) => (
          <h2 id={headingId} class={styles["title"]}>
            {title()}
          </h2>
        )}
      </Show>
      {props.children}
    </section>
  );
};
