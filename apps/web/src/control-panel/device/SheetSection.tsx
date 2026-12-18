import { createUniqueId } from "solid-js";

import styles from "./device.module.css";

import type { Component, JSX } from "solid-js";

/** Props of {@link SheetSection}. */
export interface SheetSectionProps {
  /** The number in the circle; decoration, the sections are in reading order. */
  readonly number: number;
  readonly title: string;
  readonly hint: string;
  /** Called with the heading when the section should be in view and focused. */
  readonly onHeading?: (heading: HTMLElement) => void;
  readonly children: JSX.Element;
}

/** A numbered section of the add-monitor sheet: the number in a circle, the bold title and the muted hint on one line (UI-30). */
export const SheetSection: Component<SheetSectionProps> = (props) => {
  const titleId = createUniqueId();
  return (
    <div role="group" class={styles["sheetSection"]} aria-labelledby={titleId}>
      <div class={styles["sectionHead"]}>
        <span class={styles["sectionNumber"]} aria-hidden="true">
          {props.number}
        </span>
        <h3
          id={titleId}
          class={styles["sectionTitle"]}
          tabIndex={-1}
          ref={(heading) => {
            props.onHeading?.(heading);
          }}
        >
          {props.title}
        </h3>
        <p class={styles["sectionHint"]}>{props.hint}</p>
      </div>
      {props.children}
    </div>
  );
};
