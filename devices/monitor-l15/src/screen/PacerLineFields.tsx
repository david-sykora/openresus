import type { LayoutRect } from "@openresus/device-sdk";

import { MESSAGE_BASELINE_OFFSET } from "./layout.js";
import { pacerModeText, pacerRateText } from "./pacer-text.js";
import { PACER_LINE_FIELDS } from "./pacing-layout.js";
import { useScreen } from "./screen-context.js";
import { ScreenText } from "./ScreenText.js";

import type { MessageParams } from "../messages/index.js";
import type { Component } from "solid-js";

/** Props of {@link PacerLineFields}. */
export interface PacerLineFieldsProps {
  readonly row: LayoutRect;
  /** The parameters of the `pacerLine` message: mode, rate, paused and current. */
  readonly params: MessageParams;
}

/** The value of a parameter of the line, or an empty text. */
function paramOf(params: MessageParams, name: string): string | number {
  return new Map(Object.entries(params)).get(name) ?? "";
}

/**
 * The pacer line (L15-PAC-028, SC-053) in a message row: three fields, the mode at the left,
 * `<n> PPM` or `Paused <n> PPM` in the centre and `<n> mA` at the right.
 */
export const PacerLineFields: Component<PacerLineFieldsProps> = (props) => {
  const screen = useScreen();
  const baseline = (): number => props.row.y + MESSAGE_BASELINE_OFFSET;
  const fill = (): string => screen.palette().messageText;
  return (
    <g data-testid="pacer-line">
      <ScreenText textClass="message" x={PACER_LINE_FIELDS.modeX} y={baseline()} fill={fill()}>
        {pacerModeText(screen.i18n, paramOf(props.params, "mode"))}
      </ScreenText>
      <ScreenText
        textClass="message"
        x={PACER_LINE_FIELDS.rateX}
        y={baseline()}
        anchor="middle"
        fill={fill()}
      >
        {screen.i18n.t("device.monitorL15.screen.pacing.ratePpm", {
          rate: pacerRateText(
            screen.i18n,
            paramOf(props.params, "rate"),
            paramOf(props.params, "paused"),
          ),
        })}
      </ScreenText>
      <ScreenText
        textClass="message"
        x={PACER_LINE_FIELDS.currentX}
        y={baseline()}
        anchor="end"
        fill={fill()}
      >
        {screen.i18n.t("device.monitorL15.screen.pacing.currentMa", {
          current: paramOf(props.params, "current"),
        })}
      </ScreenText>
    </g>
  );
};
