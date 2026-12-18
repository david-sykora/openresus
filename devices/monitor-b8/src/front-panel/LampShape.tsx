import { For } from "solid-js";

import {
  ALARM_PROFILES,
  GLYPH_GLOW_OPACITY,
  GLYPH_GLOW_WIDTH,
  GLYPH_STROKE_WIDTH,
  LENS_EXTENT,
  LENS_PATH,
} from "./lamp-shapes.js";

import type { AlarmPart } from "./lamp-shapes.js";
import type { Component } from "solid-js";

/** Props of {@link GlyphShape}. */
export interface GlyphShapeProps {
  /** The paths of the glyph in art units, the same strings as the art. */
  readonly paths: readonly string[];
  /** The lit colour (the `indicatorLit` token). */
  readonly colour: string;
}

/** A lit power or mains indicator: the art glyph stroked in the lit colour over a wider glow of the same path (B8-CTL-056). */
export const GlyphShape: Component<GlyphShapeProps> = (props) => (
  <For each={props.paths}>
    {(path) => (
      <>
        <path
          data-part="glow"
          d={path}
          fill="none"
          stroke={props.colour}
          stroke-width={GLYPH_GLOW_WIDTH}
          stroke-opacity={GLYPH_GLOW_OPACITY}
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          data-part="glyph"
          d={path}
          fill="none"
          stroke={props.colour}
          stroke-width={GLYPH_STROKE_WIDTH}
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </>
    )}
  </For>
);

/** Props of {@link GlowShape}. */
export interface GlowShapeProps {
  readonly part: AlarmPart;
  /** The colour of the light. */
  readonly colour: string;
  /** The peak opacity: `ALARM_LIGHT_OPACITY` times `Alarm Light %` (B8-ALM-103). */
  readonly peak: number;
  /** A document-unique id of the gradient. */
  readonly gradientId: string;
}

/** A lit alarm light part: the crescent of the lens filled with a horizontal opacity profile (B8-CTL-056). */
export const GlowShape: Component<GlowShapeProps> = (props) => {
  const span = LENS_EXTENT.to - LENS_EXTENT.from;
  return (
    <>
      <defs>
        <linearGradient
          id={props.gradientId}
          gradientUnits="userSpaceOnUse"
          x1={LENS_EXTENT.from}
          y1="0"
          x2={LENS_EXTENT.to}
          y2="0"
        >
          <For each={ALARM_PROFILES[props.part]}>
            {(knot) => (
              <stop
                offset={(knot.x - LENS_EXTENT.from) / span}
                stop-color={props.colour}
                stop-opacity={props.peak * knot.level}
              />
            )}
          </For>
        </linearGradient>
      </defs>
      <path d={LENS_PATH} fill={`url(#${props.gradientId})`} />
    </>
  );
};
