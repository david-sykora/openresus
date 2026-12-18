import { FeatureList } from "./FeatureList.js";
import styles from "./HowStep.module.css";

import type { Component, JSX } from "solid-js";

/** Props of {@link HowStep}. */
export interface HowStepProps {
  /** Position of the step. The circle is decoration; the ordered list gives the number to readers. */
  readonly number: number;
  readonly heading: string;
  /** One sentence under the heading. */
  readonly lead: string;
  readonly features: readonly string[];
  /** The features are short: two columns, the last across both. */
  readonly shortFeatures?: boolean;
  /** The picture of the step and, for steps 2 and 3, its selector. */
  readonly children: JSX.Element;
}

/**
 * One step of "How it works" (LL-21, LL-22): a number in an outlined circle beside the heading, the
 * sentence, the picture with its selector, and the bullets, in this order (so the Tab order is the
 * picture, then the selector). Below `--split` they are one under the other; from `--split` the
 * heading, the sentence and the bullets stand in the left column and the picture in the right one. No
 * card, no rail.
 */
export const HowStep: Component<HowStepProps> = (props) => {
  return (
    <li class={styles["step"]}>
      <div class={styles["head"]}>
        <span class={styles["number"]} aria-hidden="true">
          {props.number}
        </span>
        <h3 class={styles["heading"]}>{props.heading}</h3>
      </div>
      <p class={styles["lead"]}>{props.lead}</p>
      <div class={styles["media"]}>{props.children}</div>
      <FeatureList
        class={styles["features"]}
        items={props.features}
        short={props.shortFeatures === true}
      />
    </li>
  );
};
