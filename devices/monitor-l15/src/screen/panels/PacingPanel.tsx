import type { LayoutRect } from "@openresus/device-sdk";

import {
  PACING_BODY_TOP,
  PACING_HEADER,
  PACING_LABEL,
  PACING_PANEL,
  PACING_VALUE,
  PACING_VALUE_BOX,
  valueHighlightOf,
} from "../pacing-layout.js";
import { PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { PACING_COLOURS } from "../theme.js";

import type { Component } from "solid-js";

/** Props of {@link PacingPanel}. */
export interface PacingPanelProps {
  /** The mode field of the header: `Demand` or `Non-Demand`. */
  readonly mode: string;
  /** The rate field of the header: `60 PPM` or `Paused 60 PPM`. */
  readonly rate: string;
  /** The current field of the header: `0 mA`. */
  readonly current: string;
  /** The label of the body: `Rate` or `Current`. */
  readonly label: string;
  /** The value in the box: `60 PPM` or `70 mA`. */
  readonly value: string;
}

/** Props of {@link PacingFrame}. */
type PacingFrameProps = Pick<PacingPanelProps, "mode" | "rate" | "current">;

/** The frame, the title bar with its rules, the grey body and the three yellow header fields. */
const PacingFrame: Component<PacingFrameProps> = (props) => (
  <>
    <rect
      x={0}
      y={0}
      width={PACING_PANEL.width}
      height={PACING_PANEL.height}
      fill={PACING_COLOURS.frame}
    />
    <rect
      x={PANEL.frame}
      y={PANEL.frame}
      width={PACING_PANEL.width - 2 * PANEL.frame}
      height={PACING_HEADER.height - PANEL.frame}
      fill={PACING_COLOURS.titleBar}
    />
    <rect
      x={PANEL.frame}
      y={PACING_HEADER.height + PANEL.titleRuleDark}
      width={PACING_PANEL.width - 2 * PANEL.frame}
      height={PANEL.titleRuleLight}
      fill={PACING_COLOURS.titleRule}
    />
    <rect
      x={PANEL.frame}
      y={PACING_BODY_TOP}
      width={PACING_PANEL.width - 2 * PANEL.frame}
      height={PACING_PANEL.height - PACING_BODY_TOP - PANEL.frame}
      fill={PACING_COLOURS.body}
    />
    <ScreenText
      textClass="menuTitle"
      x={PACING_HEADER.modeX}
      y={PACING_HEADER.baseline}
      fill={PACING_COLOURS.field}
    >
      {props.mode}
    </ScreenText>
    <ScreenText
      textClass="menuTitle"
      x={PACING_HEADER.rateX}
      y={PACING_HEADER.baseline}
      anchor="middle"
      fill={PACING_COLOURS.field}
    >
      {props.rate}
    </ScreenText>
    <ScreenText
      textClass="menuTitle"
      x={PACING_HEADER.currentX}
      y={PACING_HEADER.baseline}
      anchor="end"
      fill={PACING_COLOURS.field}
    >
      {props.current}
    </ScreenText>
  </>
);

/** Props of {@link PacingValueBox}. */
interface PacingValueBoxProps {
  readonly value: string;
}

/** The white value box with the blue box as wide as the white bold value (L15-PAC-026). */
const PacingValueBox: Component<PacingValueBoxProps> = (props) => {
  const highlight = (): LayoutRect => valueHighlightOf(props.value);
  return (
    <g data-testid="pacing-value-box">
      <rect
        x={PACING_VALUE_BOX.x}
        y={PACING_VALUE_BOX.y}
        width={PACING_VALUE_BOX.width}
        height={PACING_VALUE_BOX.height}
        fill={PACING_COLOURS.valueBox}
      />
      <rect data-testid="pacing-value-highlight" {...highlight()} fill={PACING_COLOURS.highlight} />
      <ScreenText
        textClass="energyValue"
        x={PACING_VALUE_BOX.x + PACING_VALUE_BOX.width / 2}
        y={PACING_VALUE_BOX.y + PACING_VALUE.baseline}
        anchor="middle"
        fill={PACING_COLOURS.value}
      >
        {props.value}
      </ScreenText>
    </g>
  );
};

/**
 * The pacing dialog (L15-SCR-129, SC-050 to SC-052): the frame and the title bar of the menus with
 * the three yellow header fields, the grey body with the label centred and the white value box with
 * the blue box as wide as its text. Local px, the origin is the top left corner of the dialog.
 */
export const PacingPanel: Component<PacingPanelProps> = (props) => (
  <g
    transform={`translate(${String(PACING_PANEL.x)} ${String(PACING_PANEL.y)})`}
    data-testid="pacing-panel"
  >
    <PacingFrame mode={props.mode} rate={props.rate} current={props.current} />
    <ScreenText
      textClass="panelLine"
      x={PACING_LABEL.x}
      y={PACING_LABEL.baseline}
      anchor="middle"
      fill={PACING_COLOURS.label}
    >
      {props.label}
    </ScreenText>
    <PacingValueBox value={props.value} />
  </g>
);
