import { Show } from "solid-js";

import { CHEVRON, MARK_SIZE, PERSON_ICON } from "./panel-layout.js";

import type { Component } from "solid-js";

/** Props of {@link Chevron}. */
export interface ChevronProps {
  /** The right edge of the button the chevron stands in. */
  readonly right: number;
  /** The vertical middle of the button. */
  readonly middle: number;
  readonly colour: string;
}

/** The chevron `>` of a button that opens a menu: 7 x 12 px, 8 px from the right edge of the button (B8-SCR-073). */
export const Chevron: Component<ChevronProps> = (props) => {
  const left = (): number => props.right - CHEVRON.rightInset - CHEVRON.width;
  const top = (): number => props.middle - CHEVRON.height / 2;
  return (
    <polyline
      data-testid="chevron"
      points={`${String(left())},${String(top())} ${String(left() + CHEVRON.width)},${String(props.middle)} ${String(left())},${String(top() + CHEVRON.height)}`}
      fill="none"
      stroke={props.colour}
      stroke-width="2"
    />
  );
};

/** Props of {@link Triangle}. */
export interface TriangleProps {
  /** The left edge of the triangle's box. */
  readonly x: number;
  /** The top edge of the triangle's box. */
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly direction: "down" | "up" | "right";
  readonly colour: string;
  readonly testId?: string;
}

/** A triangle pointing down or up in a box: the drop-down arrow and the steps of a spinner (B8-SCR-073). */
export const Triangle: Component<TriangleProps> = (props) => (
  <polygon
    data-testid={props.testId}
    data-direction={props.direction}
    points={
      props.direction === "right"
        ? `${String(props.x)},${String(props.y)} ${String(props.x)},${String(props.y + props.height)} ${String(props.x + props.width)},${String(props.y + props.height / 2)}`
        : props.direction === "down"
          ? `${String(props.x)},${String(props.y)} ${String(props.x + props.width)},${String(props.y)} ${String(props.x + props.width / 2)},${String(props.y + props.height)}`
          : `${String(props.x)},${String(props.y + props.height)} ${String(props.x + props.width)},${String(props.y + props.height)} ${String(props.x + props.width / 2)},${String(props.y)}`
    }
    fill={props.colour}
  />
);

/** Props of {@link Speaker}. */
export interface SpeakerProps {
  readonly x: number;
  readonly y: number;
  /** The height of the icon; its width is 1.25 times that. */
  readonly size: number;
  readonly colour: string;
  readonly testId: string;
}

/** A speaker with a sound wave: the small one lowers and the large one raises a volume (B8-SCR-073). */
export const Speaker: Component<SpeakerProps> = (props) => (
  <g
    data-testid={props.testId}
    transform={`translate(${String(props.x)} ${String(props.y)}) scale(${String(props.size / 12)})`}
  >
    <path d="M0 4 L3 4 L7 0.5 L7 11.5 L3 8 L0 8 Z" fill={props.colour} />
    <path d="M9 3.5 Q11 6 9 8.5" fill="none" stroke={props.colour} stroke-width="1.2" />
    <path d="M10.6 1.5 Q14 6 10.6 10.5" fill="none" stroke={props.colour} stroke-width="1.2" />
  </g>
);

/** Props of {@link Mark}. */
export interface MarkProps {
  /** The left edge and the top edge of the 14 px box of the mark. */
  readonly x: number;
  readonly y: number;
  readonly kind: "checkbox" | "radio";
  /** Whether the box shows a tick or the circle a dot. */
  readonly on: boolean;
  readonly colour: string;
}

/** The mark of a check box (a 14 x 14 px white-framed square, a tick) or a radio button (a 14 px circle, a dot) (B8-SCR-073). */
export const Mark: Component<MarkProps> = (props) => (
  <Show
    when={props.kind === "checkbox"}
    fallback={
      <g data-testid="mark-radio" data-on={props.on}>
        <circle
          cx={props.x + MARK_SIZE / 2}
          cy={props.y + MARK_SIZE / 2}
          r={MARK_SIZE / 2 - 1}
          fill="none"
          stroke={props.colour}
          stroke-width="2"
        />
        <Show when={props.on}>
          <circle
            data-testid="mark-dot"
            cx={props.x + MARK_SIZE / 2}
            cy={props.y + MARK_SIZE / 2}
            r="3"
            fill={props.colour}
          />
        </Show>
      </g>
    }
  >
    <g data-testid="mark-checkbox" data-on={props.on}>
      <rect
        x={props.x + 1}
        y={props.y + 1}
        width={MARK_SIZE - 2}
        height={MARK_SIZE - 2}
        fill="none"
        stroke={props.colour}
        stroke-width="2"
      />
      <Show when={props.on}>
        <polyline
          data-testid="mark-tick"
          points={`${String(props.x + 3)},${String(props.y + 7.5)} ${String(props.x + 6)},${String(props.y + 10.5)} ${String(props.x + 11)},${String(props.y + 3.5)}`}
          fill="none"
          stroke={props.colour}
          stroke-width="2"
        />
      </Show>
    </g>
  </Show>
);

/** Props of {@link PersonGlyph}. */
export interface PersonGlyphProps {
  readonly x: number;
  readonly y: number;
  readonly colour: string;
}

/** The size of the drawing of the person in its own coordinates, which the icon scales to {@link PERSON_ICON}. */
const PERSON_SOURCE = { width: 16, height: 18 } as const;

/** The white person icon left of `Admit/ Discharge`, 21 x 24 px (B8-SCR-072, B8-OPT-021). */
export const PersonGlyph: Component<PersonGlyphProps> = (props) => (
  <g
    data-testid="control-icon"
    data-icon="person"
    transform={`translate(${String(props.x)} ${String(props.y)}) scale(${String(PERSON_ICON.width / PERSON_SOURCE.width)} ${String(PERSON_ICON.height / PERSON_SOURCE.height)})`}
    fill={props.colour}
  >
    <circle cx="8" cy="4.5" r="4.5" />
    <path d="M0 18 C0 12.5 3.5 10.5 8 10.5 C12.5 10.5 16 12.5 16 18 Z" />
  </g>
);
