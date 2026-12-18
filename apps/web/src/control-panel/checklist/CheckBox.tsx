import type { CriterionState } from "@openresus/timeline";

import styles from "./check-box.module.css";
import { checkSymbol } from "./check-symbol.js";

import type { Component } from "solid-js";

/** Props of {@link CheckBox}. */
export interface CheckBoxProps {
  readonly state: CriterionState;
  /** A dashed edge: the tick of an automatic evaluation. */
  readonly dashed: boolean;
}

/**
 * The 30 px check box with a 2 px border of a task row and a checklist row: ✓ in the accent
 * colours, ✗ in the danger colours, empty for not done. It is hidden from assistive technology; the
 * button of the row has the state in words.
 */
export const CheckBox: Component<CheckBoxProps> = (props) => (
  <span
    class={styles["box"]}
    data-state={props.state}
    data-dashed={props.dashed ? "" : undefined}
    aria-hidden="true"
  >
    {checkSymbol(props.state)}
  </span>
);
