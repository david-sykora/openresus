import { Show } from "solid-js";

import { NIBP_BAR_SCALE_MMHG, nibpViewOf } from "../machine/index.js";
import controls from "./Controls.module.css";
import { NumberedLine } from "./NumberedLine.js";
import { classes, regionAttributes } from "./regions.js";
import {
  nibpButtonText,
  nibpLabelText,
  nibpMeanText,
  nibpNumberText,
  nibpStatusText,
  wholeNumberText,
} from "./screen-texts.js";
import styles from "./Screen.module.css";

import type { ScreenPartProps } from "./screen-props.js";
import type { Component } from "solid-js";

/**
 * The NIBP row (G1-STG-024, G1-STG-034): the name, the button, the status text, the cuff bar with
 * its fill, and the value block with the label, the number and the mean line. It renders the phase
 * of the machine (05-nibp.md, "Phases"); every rectangle stays where the layout table puts it in
 * every phase (G1-NBP-016).
 */
export const NibpRow: Component<ScreenPartProps> = (props) => {
  const view = (): ReturnType<typeof nibpViewOf> => nibpViewOf(props.context);
  /** G1-SCR-020: the cuff pressure over 180 mmHg of the bar width, in whole px. */
  const fillWidth = (): number =>
    Math.round((props.layout.regions["nibp.bar"].width * view().barMmHg) / NIBP_BAR_SCALE_MMHG);
  return (
    <div class={styles["card"]} {...regionAttributes(props.layout, "nibp.row")}>
      <span
        class={classes(styles["name"], styles["nibp"])}
        {...regionAttributes(props.layout, "nibp.name", "nibp.row")}
      >
        {props.i18n.t("device.monitorG1.nibp.title")}
      </span>
      <button
        type="button"
        class={controls["nibpButton"]}
        disabled={!view().buttonEnabled}
        {...regionAttributes(props.layout, "nibp.button", "nibp.row")}
        onClick={() => {
          props.send({ type: "nibp.press" });
        }}
      >
        {nibpButtonText(props.i18n, view().buttonKind)}
      </button>
      <span class={styles["status"]} {...regionAttributes(props.layout, "nibp.status", "nibp.row")}>
        {nibpStatusText(props.i18n, view().statusKind)}
      </span>
      <div
        class={styles["bar"]}
        aria-hidden="true"
        {...regionAttributes(props.layout, "nibp.bar", "nibp.row")}
      >
        <span class={styles["barFill"]} style={{ width: `${String(fillWidth())}px` }} />
      </div>
      <span class={styles["label"]} {...regionAttributes(props.layout, "nibp.label", "nibp.row")}>
        {nibpLabelText(props.i18n, view().labelKind)}
      </span>
      <span
        class={classes(styles["number"], styles["numberNibp"], styles["nibp"])}
        {...regionAttributes(props.layout, "nibp.number", "nibp.row")}
      >
        {nibpNumberText(props.i18n, view().reading)}
      </span>
      <span
        class={classes(styles["line"], styles["muted"])}
        {...regionAttributes(props.layout, "nibp.mean", "nibp.row")}
      >
        <Show when={view().mean}>
          {(mean) => (
            <NumberedLine
              text={nibpMeanText(props.i18n, mean().mmHg)}
              value={wholeNumberText(mean().mmHg)}
            />
          )}
        </Show>
      </span>
    </div>
  );
};
