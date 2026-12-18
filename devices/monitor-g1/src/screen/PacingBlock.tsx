import { createUniqueId } from "solid-js";

import { pacingViewOf } from "../machine/index.js";
import controls from "./Controls.module.css";
import { CURRENT_WELL, PacingWell, RATE_WELL } from "./PacingWell.js";
import { regionAttributes } from "./regions.js";
import { pacingButtonText, pacingStateText } from "./screen-texts.js";

import type { ScreenPartProps } from "./screen-props.js";
import type { Component } from "solid-js";

/**
 * The `Pacing` block (G1-STG-026, G1-STG-036): a section landmark with the title, the state text,
 * the rate well and the current well with their stepper buttons, and the start and stop button. At
 * the start pacing is off with 70 /min and 60 mA (G1-PWR-004). The stepper buttons are enabled in
 * every state (G1-PAC-004); the start button is disabled while the pads are detached, and the state
 * text then asks for them (G1-PAC-001, G1-PAC-005). A control only sends its press to the machine,
 * which steps the values, starts and stops pacing and reports it (G1-PAC-006).
 */
export const PacingBlock: Component<ScreenPartProps> = (props) => {
  const titleId = createUniqueId();
  const view = (): ReturnType<typeof pacingViewOf> => pacingViewOf(props.context);
  return (
    <section
      class={controls["paceBlock"]}
      aria-labelledby={titleId}
      {...regionAttributes(props.layout, "pace.block")}
    >
      <span
        id={titleId}
        class={controls["paceTitle"]}
        {...regionAttributes(props.layout, "pace.title", "pace.block")}
      >
        {props.i18n.t("device.monitorG1.pace.title")}
      </span>
      <span
        class={controls["paceState"]}
        data-running={view().on}
        {...regionAttributes(props.layout, "pace.state", "pace.block")}
      >
        {pacingStateText(props.i18n, view().status)}
      </span>
      <PacingWell
        layout={props.layout}
        regions={RATE_WELL}
        label={props.i18n.t("device.monitorG1.pace.rateLabel")}
        downName={props.i18n.t("device.monitorG1.pace.rateDown")}
        upName={props.i18n.t("device.monitorG1.pace.rateUp")}
        value={view().rateBpm}
        onStep={(direction) => {
          props.send({ type: "pacing.rateStep", direction });
        }}
      />
      <PacingWell
        layout={props.layout}
        regions={CURRENT_WELL}
        label={props.i18n.t("device.monitorG1.pace.currentLabel")}
        downName={props.i18n.t("device.monitorG1.pace.currentDown")}
        upName={props.i18n.t("device.monitorG1.pace.currentUp")}
        value={view().currentMa}
        onStep={(direction) => {
          props.send({ type: "pacing.currentStep", direction });
        }}
      />
      <button
        type="button"
        class={controls["paceButton"]}
        data-running={view().on}
        disabled={!view().buttonEnabled}
        {...regionAttributes(props.layout, "pace.button", "pace.block")}
        onClick={() => {
          props.send({ type: "pacing.press" });
        }}
      >
        {pacingButtonText(props.i18n, view().on)}
      </button>
    </section>
  );
};
