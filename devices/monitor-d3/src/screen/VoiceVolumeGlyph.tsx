import { For } from "solid-js";

import { entryOf } from "../lookup.js";

import type { VolumeLevel } from "../sound/gain.js";
import type { Box } from "./layout.js";
import type { SoftGlyphProps } from "./screen-views.js";
import type { Component } from "solid-js";

/** The number of filled segments of the wedge for each voice volume (D3-AED-092): `Low` one, `Med` two, `High` three. */
const FILLED_SEGMENTS: Readonly<Record<VolumeLevel, number>> = { low: 1, med: 2, high: 3 };

/** A span of x, as offsets from the left edge of the slot, in px. */
export interface SegmentSpan {
  readonly from: number;
  readonly to: number;
}

/**
 * The three segments of the wedge as offsets from the left edge of the slot (D3-AED-092): `soft3`
 * (left 694) gives x 712..733, 737..763 and 768..793.
 */
export const WEDGE_SEGMENTS: readonly SegmentSpan[] = [
  { from: 18, to: 39 },
  { from: 43, to: 69 },
  { from: 74, to: 99 },
];

/** The offset from the left edge of the slot at which the wedge starts, on the bottom row of the slot (D3-AED-092). */
export const WEDGE_START_OFFSET = 11;

/** How much higher the wedge is at the right edge of the slot less 1 px than at its start, in px (D3-AED-092). */
export const WEDGE_RISE = 31;

/** The speaker: its body and its cone as offsets from the top left corner of the slot (D3-AED-092). */
const SPEAKER_LEFT = 3;
const SPEAKER_BODY_RIGHT = 9;
const SPEAKER_CONE_RIGHT = 21;
const SPEAKER_TOP = 3;
const SPEAKER_BOTTOM = 29;
const SPEAKER_BODY_HALF_HEIGHT = 6;

/** The three rays: semicircles opening to the left about the middle of the cone's mouth, their radii and the offset of their centre; the largest reaches slot left + 33 (D3-AED-092). */
const RAY_RADII: readonly number[] = [4, 7, 10];
const RAY_CENTRE_OFFSET = 23;

/** The stroke width of the rays and of the outlines of the segments, in px. */
const RAY_STROKE_PX = 2;
const SEGMENT_STROKE_PX = 1;

/** A coordinate rounded to a hundredth of a px, so the drawing is the same in every run. */
function hundredth(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Props of {@link VoiceVolumeGlyph}. */
export interface VoiceVolumeGlyphProps extends SoftGlyphProps {
  readonly level: VolumeLevel;
}

/**
 * The path of the speaker: the body and the cone (D3-AED-092).
 *
 * @param box - The slot of the label.
 * @returns The `d` attribute.
 */
function speakerPathOf(box: Box): string {
  const { left, top } = box;
  const middle = top + (SPEAKER_TOP + SPEAKER_BOTTOM) / 2;
  return [
    `M${String(left + SPEAKER_LEFT)} ${String(middle - SPEAKER_BODY_HALF_HEIGHT)}`,
    `H${String(left + SPEAKER_BODY_RIGHT)}`,
    `L${String(left + SPEAKER_CONE_RIGHT)} ${String(top + SPEAKER_TOP)}`,
    `V${String(top + SPEAKER_BOTTOM)}`,
    `L${String(left + SPEAKER_BODY_RIGHT)} ${String(middle + SPEAKER_BODY_HALF_HEIGHT)}`,
    `H${String(left + SPEAKER_LEFT)} Z`,
  ].join(" ");
}

/**
 * The path of one ray: a semicircle that opens to the left about the middle of the cone's mouth.
 *
 * @param box - The slot of the label.
 * @param radius - The radius of the ray in px.
 * @returns The `d` attribute.
 */
function rayPathOf(box: Box, radius: number): string {
  const x = box.left + RAY_CENTRE_OFFSET;
  const middle = box.top + (SPEAKER_TOP + SPEAKER_BOTTOM) / 2;
  return `M${String(x)} ${String(middle - radius)} A${String(radius)} ${String(radius)} 0 0 1 ${String(x)} ${String(middle + radius)}`;
}

/**
 * The points of one segment of the wedge: its bottom on the bottom row of the slot and its top on the
 * line from (slot left + 11, slot bottom) to (slot right - 1, slot bottom - 31).
 *
 * @param box - The slot of the label.
 * @param span - The x span of the segment as offsets from the left edge of the slot.
 * @returns The `points` attribute.
 */
function segmentPointsOf(box: Box, span: SegmentSpan): string {
  const startX = box.left + WEDGE_START_OFFSET;
  const edgeY = (x: number): number =>
    hundredth(box.bottom - (WEDGE_RISE * (x - startX)) / (box.right - 1 - startX));
  const from = box.left + span.from;
  const to = box.left + span.to;
  return [
    `${String(from)},${String(box.bottom)}`,
    `${String(from)},${String(edgeY(from))}`,
    `${String(to)},${String(edgeY(to))}`,
    `${String(to)},${String(box.bottom)}`,
  ].join(" ");
}

/**
 * The glyph of the voice-volume key (D3-AED-092, D3-SCR-056): a speaker with three rays to its right
 * and a rising wedge cut into three segments; the segments up to the voice volume are filled, the
 * others are 1 px outlines. It has the text colour of the label.
 */
export const VoiceVolumeGlyph: Component<VoiceVolumeGlyphProps> = (props) => {
  const filled = (): number => entryOf(FILLED_SEGMENTS, props.level);
  return (
    <g data-testid="voice-volume-glyph" data-level={props.level}>
      <path d={speakerPathOf(props.box)} fill={props.colour} data-testid="voice-volume-speaker" />
      <For each={RAY_RADII}>
        {(radius) => (
          <path
            d={rayPathOf(props.box, radius)}
            fill="none"
            stroke={props.colour}
            stroke-width={RAY_STROKE_PX}
            stroke-linecap="round"
            data-testid="voice-volume-ray"
          />
        )}
      </For>
      <For each={WEDGE_SEGMENTS}>
        {(span, index) => (
          <polygon
            points={segmentPointsOf(props.box, span)}
            fill={index() < filled() ? props.colour : "none"}
            stroke={props.colour}
            stroke-width={SEGMENT_STROKE_PX}
            stroke-linejoin="miter"
            data-testid="voice-volume-step"
            data-filled={index() < filled() ? "true" : "false"}
          />
        )}
      </For>
    </g>
  );
};
