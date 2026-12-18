import { createUniqueId } from "solid-js";

import styles from "./advanced-section.module.css";

import type { Component, JSX } from "solid-js";

/** Props of {@link AdvancedSection}. */
export interface AdvancedSectionProps {
  /** Bold title and accessible name of the section. */
  readonly title: string;
  readonly children: JSX.Element;
}

/**
 * A block of "Advanced" in the rhythm column (MX-32): a bold title and its controls one under the
 * other, `--app-space-3` apart, with no card around them.
 */
export const AdvancedSection: Component<AdvancedSectionProps> = (props) => {
  const titleId = createUniqueId();
  return (
    <section class={styles["section"]} aria-labelledby={titleId}>
      <h3 id={titleId} class={styles["title"]}>
        {props.title}
      </h3>
      {props.children}
    </section>
  );
};
