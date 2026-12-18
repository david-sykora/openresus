import { Show, createEffect, createSignal, onCleanup } from "solid-js";

import { entryOf } from "../lookup.js";
import fonts from "./fonts.module.css";
import { TYPE_CLASSES, widthScaleOf } from "./typography.js";

import type { TypeClass } from "./typography.js";
import type { Component } from "solid-js";

/** Where a text stands at its `x`. */
export type TextAnchor = "start" | "middle" | "end";

/** Props of {@link ScreenText}. */
export interface ScreenTextProps {
  /** The type class (D3-SCR-089 to D3-SCR-115); its CSS class sets the face and the size. */
  readonly typeClass: TypeClass;
  /** Position in screen px: `x` at the anchor, `y` is the baseline. */
  readonly x: number;
  readonly y: number;
  /** A colour token of the palette in force. */
  readonly fill: string;
  readonly anchor?: TextAnchor;
  /** The id of a `clipPath` that cuts the text (D3-SCR-027, D3-SCR-052). */
  readonly clipId?: string;
  /**
   * The width in px the text may take. A text that is wider in the face in force is narrowed to
   * it (letter spacing and glyph width), so it never runs into the element to its right (UI-34);
   * a text that fits keeps its own width. The text is measured again each time a face finishes
   * loading, so a narrowing never stays from a fallback face.
   */
  readonly fitWidth?: number;
  readonly testId?: string;
  readonly children: string;
}

/** The decimals of the translation of the width transform: three keep it exact to a thousandth of a px. */
const TRANSLATION_DECIMALS = 1000;

/**
 * The transform that draws a text with the horizontal scale of its face about its anchor `x`
 * (D3-SCR-121): `matrix(s 0 0 1 x(1-s) 0)`, the same as `translate(x) scale(s, 1) translate(-x)`, so
 * the anchor, the baseline and the height stay. A scale of 1 needs none.
 *
 * @param scale - The horizontal scale.
 * @param x - The anchor of the text.
 * @returns The transform, `undefined` for the scale 1.
 */
export function widthTransformOf(scale: number, x: number): string | undefined {
  if (scale === 1) {
    return undefined;
  }
  const shift = Math.round(x * (1 - scale) * TRANSLATION_DECIMALS) / TRANSLATION_DECIMALS;
  return `matrix(${String(scale)} 0 0 1 ${String(shift)} 0)`;
}

/**
 * Narrows `element` to `limit` px when its drawn text is wider; clears an earlier narrowing
 * otherwise. The drawn width is the computed length times the horizontal `scale` of the face, and a
 * narrowed text gets the `textLength` that draws it exactly `limit` px wide (D3-SCR-121).
 */
const fitTextWidth = (element: SVGTextElement, limit: number | undefined, scale: number): void => {
  element.removeAttribute("textLength");
  element.removeAttribute("lengthAdjust");
  if (limit === undefined || typeof element.getComputedTextLength !== "function") {
    return;
  }
  if (element.getComputedTextLength() * scale > limit) {
    element.setAttribute("textLength", String(limit / scale));
    element.setAttribute("lengthAdjust", "spacingAndGlyphs");
  }
};

/** One line of text on the screen in one of the type classes of 02. */
export const ScreenText: Component<ScreenTextProps> = (props) => {
  let element: SVGTextElement | undefined;
  const [facesLoaded, setFacesLoaded] = createSignal(0);
  // The listener follows `fitWidth`: it is there while a width is given, also one given after the mount.
  createEffect(() => {
    if (props.fitWidth === undefined || !("fonts" in document)) {
      return;
    }
    const onLoaded = (): void => {
      setFacesLoaded((count) => count + 1);
    };
    const faces = document.fonts;
    faces.addEventListener("loadingdone", onLoaded);
    onCleanup(() => {
      faces.removeEventListener("loadingdone", onLoaded);
    });
  });
  createEffect(() => {
    // Read the reactive inputs, so a new text, width or loaded face is measured again.
    facesLoaded();
    const text = props.children;
    const limit = props.fitWidth;
    if (element !== undefined && text.length > 0) {
      fitTextWidth(element, limit, widthScaleOf(props.typeClass));
    }
  });
  const label = (
    <text
      ref={(node) => {
        element = node;
      }}
      class={fonts[props.typeClass]}
      x={props.x}
      y={props.y}
      fill={props.fill}
      text-anchor={props.anchor ?? "start"}
      transform={widthTransformOf(widthScaleOf(props.typeClass), props.x)}
      data-testid={props.testId}
      data-type={props.typeClass}
      data-face={entryOf(TYPE_CLASSES, props.typeClass).face}
    >
      {props.children}
    </text>
  );
  // A clip path on an element with a transform is scaled with it, so the cut sits on a group around
  // the scaled text and stays where 02 puts it (D3-SCR-027, D3-SCR-052).
  return (
    <Show when={props.clipId} fallback={label}>
      {(clipId) => <g clip-path={`url(#${clipId()})`}>{label}</g>}
    </Show>
  );
};
