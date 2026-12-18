import { FOCUS_OUTLINE_PX } from "./layout.js";
import { GLYPH_ARM_PX, GLYPH_STROKE_PX, STAR_SIZE_PX, STAR_STROKE_PX } from "./window-layout.js";

import type { ScreenBox } from "./layout.js";
import type { Component } from "solid-js";

/** Props of {@link LimitGlyph}. */
export interface LimitGlyphProps {
  /** The left edge of the 8 px wide glyph, on a whole pixel. */
  readonly x: number;
  /** The first row of the digits next to it. */
  readonly capTop: number;
  /** The cap height: the glyph is as high as the digits (B8-SCR-040). */
  readonly capPx: number;
  readonly colour: string;
}

/**
 * The limit separator: a rising step drawn as three rectangles on whole pixels, not a font
 * character (B8-SCR-040): a low stroke of 3 px at the bottom, a vertical stroke of 2 px over the
 * cap height and a high stroke of 3 px at the top, each 2 px thick, in a box 8 px wide and as high
 * as the digits.
 */
export const LimitGlyph: Component<LimitGlyphProps> = (props) => (
  <g data-testid="limit-glyph" fill={props.colour}>
    <rect
      x={props.x}
      y={props.capTop + props.capPx - GLYPH_STROKE_PX}
      width={GLYPH_ARM_PX}
      height={GLYPH_STROKE_PX}
    />
    <rect
      x={props.x + GLYPH_ARM_PX}
      y={props.capTop}
      width={GLYPH_STROKE_PX}
      height={props.capPx}
    />
    <rect
      x={props.x + GLYPH_ARM_PX + GLYPH_STROKE_PX}
      y={props.capTop}
      width={GLYPH_ARM_PX}
      height={GLYPH_STROKE_PX}
    />
  </g>
);

/** Props of {@link AlarmOffBell}. */
export interface AlarmOffBellProps {
  /** The top-left corner of the 14 x 14 px symbol. */
  readonly x: number;
  readonly y: number;
  readonly colour: string;
  /** The background the slash is cut into, so the bell reads as crossed. */
  readonly background: string;
}

/** The outline of a bell in a box of 14 x 14 px. */
export const BELL_OUTLINE =
  "M7 1 C4.2 1 3 3 3 5.5 L3 9 L1.5 11 L12.5 11 L11 9 L11 5.5 C11 3 9.8 1 7 1 Z M5.5 12 L8.5 12 C8.5 13 7.8 13.5 7 13.5 C6.2 13.5 5.5 13 5.5 12 Z";

/**
 * The alarm-off symbol: a crossed bell of 14 x 14 px in the parameter colour (B8-SCR-041). It is
 * a vector drawing (B8-SCR-114).
 */
export const AlarmOffBell: Component<AlarmOffBellProps> = (props) => (
  <g data-testid="alarm-off-bell" transform={`translate(${String(props.x)} ${String(props.y)})`}>
    <path d={BELL_OUTLINE} fill={props.colour} />
    <line x1="0.5" y1="0.5" x2="13.5" y2="13.5" stroke={props.background} stroke-width="4" />
    <line x1="0.5" y1="0.5" x2="13.5" y2="13.5" stroke={props.colour} stroke-width="2" />
  </g>
);

/** The bell of an alarm volume spinner in its own 22 x 24 px box ({@link AUDIO_BELL}): a dome, a flared body and a clapper (B8-ALM-169). */
export const AUDIO_BELL_PATH =
  "M11 0 C7.5 0 5.5 2.5 5.5 6.5 L5.5 12.5 C5.5 15 3.5 16.5 0 18.5 L0 20.5 L22 20.5 L22 18.5 C18.5 16.5 16.5 15 16.5 12.5 L16.5 6.5 C16.5 2.5 14.5 0 11 0 Z M7.5 22 L14.5 22 C14.5 23.3 13 24 11 24 C9 24 7.5 23.3 7.5 22 Z";

/** Props of {@link BellSymbol}. */
export interface BellSymbolProps {
  /** The top-left corner of the symbol. */
  readonly x: number;
  readonly y: number;
  readonly colour: string;
  readonly testId?: string;
}

/** The bell of an alarm volume spinner (B8-ALM-169). */
export const BellSymbol: Component<BellSymbolProps> = (props) => (
  <path
    data-testid={props.testId}
    d={AUDIO_BELL_PATH}
    fill={props.colour}
    transform={`translate(${String(props.x)} ${String(props.y)})`}
  />
);

/** Props of {@link PersonIcon}. */
export interface PersonIconProps {
  readonly box: ScreenBox;
  readonly colour: string;
}

/** The person icon of the patient box: head and shoulders, about 16 x 18 px (B8-SCR-022). */
export const PersonIcon: Component<PersonIconProps> = (props) => (
  <g
    data-testid="person-icon"
    transform={`translate(${String(props.box.left)} ${String(props.box.top)})`}
    fill={props.colour}
  >
    <circle cx="8" cy="4.5" r="4.5" />
    <path d="M0 18 C0 12.5 3.5 10.5 8 10.5 C12.5 10.5 16 12.5 16 18 Z" />
  </g>
);

/** Props of {@link FocusOutline}. */
export interface FocusOutlineProps {
  readonly box: ScreenBox;
  readonly colour: string;
  readonly testId?: string;
}

/**
 * The focus outline: 3 px in the `focus` colour on the outer edge of the focused element, drawn
 * inside its box over its own outline (B8-SCR-079, OQ-1428).
 */
export const FocusOutline: Component<FocusOutlineProps> = (props) => (
  <rect
    data-testid={props.testId ?? "focus-outline"}
    x={props.box.left + FOCUS_OUTLINE_PX / 2}
    y={props.box.top + FOCUS_OUTLINE_PX / 2}
    width={props.box.width - FOCUS_OUTLINE_PX}
    height={props.box.height - FOCUS_OUTLINE_PX}
    fill="none"
    stroke={props.colour}
    stroke-width={FOCUS_OUTLINE_PX}
  />
);

/** Props of {@link BoxOutline}. */
export interface BoxOutlineProps {
  readonly box: ScreenBox;
  readonly colour: string;
  readonly width: number;
}

/** The outline of a window, a slot or an information box: `width` px on its outer edge (B8-SCR-009). */
export const BoxOutline: Component<BoxOutlineProps> = (props) => (
  <rect
    x={props.box.left + props.width / 2}
    y={props.box.top + props.width / 2}
    width={props.box.width - props.width}
    height={props.box.height - props.width}
    fill="none"
    stroke={props.colour}
    stroke-width={props.width}
  />
);

/** Props of {@link HeartSymbol}. */
export interface HeartSymbolProps {
  /** The top-left corner of the 16 x 14 px symbol. */
  readonly x: number;
  readonly y: number;
  readonly colour: string;
  readonly testId?: string;
}

/** The outline of a heart in a box of 16 x 14 px. */
export const HEART_OUTLINE =
  "M8 14 L1.2 7.2 C-0.6 5.2 -0.2 2.2 2 0.9 C4 -0.3 6.4 0.4 8 2.6 C9.6 0.4 12 -0.3 14 0.9 C16.2 2.2 16.6 5.2 14.8 7.2 Z";

/** The beat-source heart: a vector drawing of 16 x 14 px in the parameter colour (B8-SCR-119, B8-SCR-114). */
export const HeartSymbol: Component<HeartSymbolProps> = (props) => (
  <path
    data-testid={props.testId ?? "heart"}
    transform={`translate(${String(props.x)} ${String(props.y)})`}
    d={HEART_OUTLINE}
    fill={props.colour}
  />
);

/** Props of {@link BeatHeart}. */
export interface BeatHeartProps {
  /** The top-left corner of the 12 x 10 px symbol. */
  readonly x: number;
  readonly y: number;
  readonly colour: string;
}

/** The outline of the heart of a window in a box of 12 x 10 px. */
export const BEAT_HEART_OUTLINE =
  "M6 10 L0.6 4.9 C-0.2 3.9 0 1.7 1.5 0.7 C3 -0.1 4.8 0.4 6 1.9 C7.2 0.4 9 -0.1 10.5 0.7 C12 1.7 12.2 3.9 11.4 4.9 Z";

/** The beat heart of the HR and SpO2 windows: a vector drawing of 12 x 10 px in the colour `beatHeart` (B8-SCR-119, B8-ECG-027). */
export const BeatHeart: Component<BeatHeartProps> = (props) => (
  <path
    data-testid="beat-heart"
    transform={`translate(${String(props.x)} ${String(props.y)})`}
    d={BEAT_HEART_OUTLINE}
    fill={props.colour}
  />
);

/** Props of {@link SignalStar}. */
export interface SignalStarProps {
  /** The top-left corner of the 8 x 8 px symbol. */
  readonly x: number;
  readonly y: number;
  readonly colour: string;
}

/**
 * The signal asterisk in its 8 x 8 px box: a vertical stroke of 2 px and two diagonal strokes of 2 px
 * (a band of 2 px perpendicular to its direction) through the centre, each running from corner to
 * corner of the box.
 */
export function signalStarShape(size: number, stroke: number): string {
  // The diagonal band of the stroke, 2 px wide perpendicular to its direction, cuts the box at
  // 2 / sqrt(2) = 1.414 px from the corner.
  const cut = Number((stroke / Math.SQRT2).toFixed(3));
  const near = size - cut;
  const mid = size / 2;
  return [
    `M${String(mid - stroke / 2)} 0 H${String(mid + stroke / 2)} V${String(size)} H${String(mid - stroke / 2)} Z`,
    `M0 0 H${String(cut)} L${String(size)} ${String(near)} V${String(size)} H${String(near)} L0 ${String(cut)} Z`,
    `M${String(size)} 0 V${String(cut)} L${String(cut)} ${String(size)} H0 V${String(near)} L${String(near)} 0 Z`,
  ].join(" ");
}

/** The shape of the signal asterisk in its box (B8-SPO-004, B8-SCR-119). */
export const SIGNAL_STAR_SHAPE = signalStarShape(STAR_SIZE_PX, STAR_STROKE_PX);

/** One position of the signal indicator: an asterisk drawn as a vector of 8 x 8 px (B8-SPO-004, B8-SCR-119). */
export const SignalStar: Component<SignalStarProps> = (props) => (
  <path
    data-testid="signal-star"
    transform={`translate(${String(props.x)} ${String(props.y)})`}
    d={SIGNAL_STAR_SHAPE}
    fill={props.colour}
  />
);
