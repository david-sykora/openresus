import styles from "./fonts.module.css";
import { anchoredX, spacingPx, textStyleOf } from "./typography.js";

import type { TextAnchor, TextStyle, TextStyleId } from "./typography.js";
import type { Component } from "solid-js";

/** Props of {@link ScreenText}. */
export interface ScreenTextProps {
  /** The text class (L15-SCR-100 to L15-SCR-105). */
  readonly textClass: TextStyleId;
  /** Position in screen px: `x` at the anchor, `y` is the baseline. */
  readonly x: number;
  readonly y: number;
  readonly fill: string;
  readonly anchor?: TextAnchor;
  /** A stable `data-testid` for the tests that read this text (UI-44). */
  readonly testId?: string;
  readonly children: string;
}

/**
 * One line of text on the screen in one of the text classes. The letter
 * spacing after the last glyph is compensated, so a right aligned or centred
 * text stands where the layout says.
 */
export const ScreenText: Component<ScreenTextProps> = (props) => {
  const textStyle = (): TextStyle => textStyleOf(props.textClass);
  const anchor = (): TextAnchor => props.anchor ?? "start";
  return (
    <text
      class={textStyle().face === "bold" ? styles["bold"] : styles["medium"]}
      x={anchoredX(textStyle(), anchor(), props.x)}
      y={props.y}
      font-size={String(textStyle().sizePx)}
      letter-spacing={String(spacingPx(textStyle()))}
      text-anchor={anchor()}
      fill={props.fill}
      data-testid={props.testId}
    >
      {props.children}
    </text>
  );
};
