import { entryOf } from "../lookup.js";
import fonts from "./fonts.module.css";
import { TEXT_STYLES } from "./typography.js";

import type { FontFace, TextClassId, TextStyle } from "./typography.js";
import type { Component } from "solid-js";

/** Where a text stands at its `x`. */
export type TextAnchor = "start" | "middle" | "end";

/** Props of {@link ScreenText}. */
export interface ScreenTextProps {
  /** The text class (C3-SCR-086 to C3-SCR-092). */
  readonly textClass: TextClassId;
  /** Position in screen px: `x` at the anchor, `y` is the baseline. */
  readonly x: number;
  readonly y: number;
  readonly fill: string;
  readonly anchor?: TextAnchor;
  readonly children: string;
}

/** The CSS class of a face. */
export function faceClass(face: FontFace): string | undefined {
  switch (face) {
    case "regular":
      return fonts["regular"];
    case "bold":
      return fonts["bold"];
    case "value":
      return fonts["value"];
  }
}

/** One line of text on the screen in one of the text classes. */
export const ScreenText: Component<ScreenTextProps> = (props) => {
  const style = (): TextStyle => entryOf(TEXT_STYLES, props.textClass);
  return (
    <text
      class={faceClass(style().face)}
      x={props.x}
      y={props.y}
      font-size={String(style().sizePx)}
      text-anchor={props.anchor ?? "start"}
      fill={props.fill}
    >
      {props.children}
    </text>
  );
};
