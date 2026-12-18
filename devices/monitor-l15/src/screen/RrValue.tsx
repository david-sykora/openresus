import { plainText } from "../plain-text.js";
import styles from "./fonts.module.css";
import { useScreen } from "./screen-context.js";
import { anchoredX, spacingPx, textStyleOf } from "./typography.js";

import type { TextStyle } from "./typography.js";
import type { Component } from "solid-js";

/** Props of {@link RrValue}. */
export interface RrValueProps {
  /** The rate as text, or `--` without a rate. */
  readonly rate: string;
  /** Left edge of the text in screen px. */
  readonly x: number;
  /** Baseline in screen px. */
  readonly y: number;
  readonly fill: string;
}

/** Gap between the number and the `RR` suffix in px (OQ-275). */
const SUFFIX_GAP_PX = 2;

/**
 * The RR of the CO2 area (L15-CO2-002, L15-SCR-083): the rate in the small
 * value font followed by a smaller `RR`, for example `19 RR` or `--RR`. The
 * suffix is in the header size (OQ-275).
 */
export const RrValue: Component<RrValueProps> = (props) => {
  const screen = useScreen();
  const number = (): TextStyle => textStyleOf("smallValue");
  const suffix = (): TextStyle => textStyleOf("header");
  return (
    <text
      class={styles["bold"]}
      x={anchoredX(number(), "start", props.x)}
      y={props.y}
      font-size={String(number().sizePx)}
      letter-spacing={String(spacingPx(number()))}
      fill={props.fill}
      data-testid="co2-rr"
    >
      {props.rate}
      <tspan
        dx={props.rate === "--" ? 0 : SUFFIX_GAP_PX}
        font-size={String(suffix().sizePx)}
        letter-spacing={String(spacingPx(suffix()))}
      >
        {plainText(screen.i18n, "device.monitorL15.screen.rr")}
      </tspan>
    </text>
  );
};
