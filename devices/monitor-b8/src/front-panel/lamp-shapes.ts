import type { LayoutElement } from "@openresus/device-sdk";

import { deviceLayout } from "../layout.generated.js";

/** The size of the device art in art units: the view box of `assets/device-front.svg` (B8-CTL-001). */
export interface ArtViewBox {
  readonly width: number;
  readonly height: number;
}

/** The view box of the art, 1000 x 936 units (B8-CTL-001, B8-CTL-011). */
export const ART_VIEW_BOX: ArtViewBox = { width: 1000, height: 936 };

/** The two parts of the alarm light (B8-CTL-004): the audio-paused part and the alarm part. */
export type AlarmPart = "left" | "right";

/** One knot of the opacity profile of an alarm light part: art unit x and level 0..1 of the peak. */
export interface ProfileKnot {
  readonly x: number;
  readonly level: number;
}

/** The glyph of the power indicator, the same two paths as `power-symbol` of the art: stem and open ring. */
export const POWER_SYMBOL_PATHS: readonly string[] = [
  "M117,852.5 L117,858.5",
  "M113.11,856.11 A5.5,5.5 0 1 0 120.89,856.11",
];

/** The glyph of the mains indicator, the same path as `mains-indicator` of the art. */
export const MAINS_GLYPH_PATHS: readonly string[] = [
  "M148.5,862 C150.5,855.5 153.5,855.5 155,859 C156.5,862.5 159.5,862.5 161.5,856",
];

/** Stroke width of a lit glyph in art units (B8-CTL-056). */
export const GLYPH_STROKE_WIDTH = 1.6;

/** Stroke width of the glow under a lit glyph in art units (B8-CTL-056). */
export const GLYPH_GLOW_WIDTH = 3.6;

/** Opacity of the glow under a lit glyph (B8-CTL-056). */
export const GLYPH_GLOW_OPACITY = 0.3;

/** The crescent of the alarm light lens, the same path as `alarm-lens` of the art (B8-CTL-004). */
export const LENS_PATH = "M360,3.05 Q500,-3.05 640,3.05 Q500,46.95 360,3.05 Z";

/** A horizontal extent in art units. */
export interface Extent {
  readonly from: number;
  readonly to: number;
}

/** The horizontal extent of the lens in art units: the gradient of a lit part is laid over it (B8-CTL-004). */
export const LENS_EXTENT: Extent = { from: 360, to: 640 };

/**
 * The horizontal opacity profile of each lit alarm light part (B8-CTL-056): a part rises
 * from 0 at the lens end over 15 units, holds the peak, and crosses over to the other part in 10
 * units centred on the split at x 445.
 */
export const ALARM_PROFILES: Readonly<Record<AlarmPart, readonly ProfileKnot[]>> = {
  left: [
    { x: 360, level: 0 },
    { x: 375, level: 1 },
    { x: 440, level: 1 },
    { x: 450, level: 0 },
  ],
  right: [
    { x: 440, level: 0 },
    { x: 450, level: 1 },
    { x: 625, level: 1 },
    { x: 640, level: 0 },
  ],
};

/**
 * The level (0..1 of the peak) of an alarm light part at an art unit x: linear between the knots,
 * 0 outside them.
 *
 * @param part - The alarm light part.
 * @param x - The position along the lens in art units.
 * @returns The share of the peak opacity.
 */
export function profileLevel(part: AlarmPart, x: number): number {
  const knots = part === "left" ? ALARM_PROFILES.left : ALARM_PROFILES.right;
  let before: ProfileKnot | undefined;
  for (const knot of knots) {
    if (before !== undefined && x >= before.x && x <= knot.x) {
      return before.level + ((knot.level - before.level) * (x - before.x)) / (knot.x - before.x);
    }
    before = knot;
  }
  return 0;
}

/** The art unit size in stage px: the image width of the layout over the view box width (B8-CTL-011). */
export function stagePxPerUnit(): number {
  return deviceLayout.image.width / ART_VIEW_BOX.width;
}

/**
 * The view box of the drawing of one lamp: the layout element's rectangle in art units. The lamp
 * draws in art units over an element of stage px, so a drawn point lands within 0.01 px of the art.
 *
 * @param element - The layout element of the lamp (stage px).
 * @returns The `viewBox` attribute value.
 */
export function lampViewBox(element: LayoutElement): string {
  const unit = stagePxPerUnit();
  const numbers = [
    (element.x - deviceLayout.image.x) / unit,
    (element.y - deviceLayout.image.y) / unit,
    element.width / unit,
    element.height / unit,
  ];
  return numbers.map((value) => String(Number(value.toFixed(4)))).join(" ");
}
