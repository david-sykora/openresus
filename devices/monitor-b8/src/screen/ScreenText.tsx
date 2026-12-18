import { createMemo } from "solid-js";

import { entryOf } from "../lookup.js";
import fonts from "./fonts.module.css";
import { textWidthPx } from "./text-metrics.js";
import { TYPE_CLASSES } from "./typography.js";

import type { TypeClass } from "./typography.js";
import type { Component } from "solid-js";

/** Where a text stands at its `x`. */
export type TextAnchor = "start" | "middle" | "end";

/** Props of {@link ScreenText}. */
export interface ScreenTextProps {
  /** The type class (B8-SCR-096 to B8-SCR-113); its CSS class sets the face and the size. */
  readonly typeClass: TypeClass;
  /** Position in screen px: `x` at the anchor, `y` is the baseline. */
  readonly x: number;
  readonly y: number;
  readonly fill: string;
  readonly anchor?: TextAnchor;
  readonly testId?: string;
  readonly children: string;
}

/** Where a text is drawn: the `x` and the anchor. */
interface TextPlacement {
  readonly x: number;
  readonly anchor: TextAnchor;
}

/**
 * The `x` and the anchor a text is drawn with. A browser adds the letter spacing after the last
 * character too, which would move a text with the anchor `middle` or `end`; a text of a tracked
 * class is therefore drawn from its left edge, which the computed width gives (B8-SCR-005).
 */
function placement(
  typeClass: TypeClass,
  x: number,
  anchor: TextAnchor | undefined,
  text: string,
): TextPlacement {
  if (
    entryOf(TYPE_CLASSES, typeClass).trackingPx === 0 ||
    anchor === undefined ||
    anchor === "start"
  ) {
    return { x, anchor: anchor ?? "start" };
  }
  const width = textWidthPx(text, typeClass);
  return { x: anchor === "middle" ? x - width / 2 : x - width, anchor: "start" };
}

/** One line of text on the screen in one of the type classes of 02. */
export const ScreenText: Component<ScreenTextProps> = (props) => {
  const place = createMemo(() => placement(props.typeClass, props.x, props.anchor, props.children));
  return (
    <text
      class={fonts[props.typeClass]}
      x={place().x}
      y={props.y}
      fill={props.fill}
      text-anchor={place().anchor}
      data-testid={props.testId}
      data-face={entryOf(TYPE_CLASSES, props.typeClass).face}
    >
      {props.children}
    </text>
  );
};
