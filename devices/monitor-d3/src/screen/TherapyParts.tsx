import { For, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import { boxOf } from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { BoxOutline, BoxRect } from "./Shapes.js";
import {
  CHARGE_BAR_HEIGHT,
  CHARGE_BAR_TOP,
  CHARGE_BAR_WIDTH,
  IMPEDANCE_CIRCLE_DIAMETER,
  IMPEDANCE_CIRCLE_FIRST_X,
  IMPEDANCE_CIRCLE_PITCH,
  IMPEDANCE_HEIGHT,
  IMPEDANCE_LEFT,
  IMPEDANCE_RADIUS,
  IMPEDANCE_TOP,
  IMPEDANCE_VALUE_RIGHT_X,
  IMPEDANCE_VALUE_TOP,
  IMPEDANCE_WIDTH,
  INFO_LABEL_DROP,
  INFO_LABEL_X,
  INFO_VALUE_RIGHT_X,
  PADS_BOLT_CORNERS,
  PADS_RING_RADIUS,
  PADS_RING_STROKE,
  PADS_TILE_HEIGHT,
  PADS_TILE_LEFT,
  PADS_TILE_RADIUS,
  PADS_TILE_TOP,
  PADS_TILE_WIDTH,
  PROMPT_CENTRE_X,
  PROMPT_LIMIT_PX,
} from "./therapy-layout.js";
import { baselineOf } from "./typography.js";
import { WindowText } from "./Windows.js";

import type { ImpedanceColour } from "../therapy/impedance.js";
import type { ImpedanceView, InfoLineView, PromptLineView } from "./manual-window-model.js";
import type { PaletteColours } from "./palette.js";
import type { TherapyColours } from "./theme.js";
import type { TypeClass } from "./typography.js";
import type { Component } from "solid-js";

/** Props of the parts that the Manual Defib window and the AED window share. */
export interface PartProps {
  /** The top of the window; the offsets of the layout are from it. */
  readonly top: number;
  readonly colours: PaletteColours;
  readonly therapy: TherapyColours;
}

/** The type class of each look of a prompt line (D3-SCR-097, D3-SCR-099, D3-SCR-127). */
const LINE_CLASSES: Readonly<Record<PromptLineView["look"], TypeClass>> = {
  prompt: "therapyPrompt",
  note: "therapyInfo",
  subPrompt: "therapySubPrompt",
};

/** Props of {@link PromptLines}. */
export interface PromptLinesProps extends PartProps {
  readonly lines: readonly PromptLineView[];
}

/** The lines of the prompt, each centred on `therapyPrompt` at its cap top: bold black, regular black or the small grey note (D3-MAN-012, D3-AED-017). */
export const PromptLines: Component<PromptLinesProps> = (props) => (
  <For each={props.lines}>
    {(line) => (
      <ScreenText
        typeClass={entryOf(LINE_CLASSES, line.look)}
        x={PROMPT_CENTRE_X}
        y={baselineOf(props.top + line.capTop, entryOf(LINE_CLASSES, line.look))}
        fill={line.look === "note" ? props.therapy.therapyNote : props.colours.therapyText}
        anchor="middle"
        fitWidth={PROMPT_LIMIT_PX}
        testId={`therapy-line-${line.look}`}
      >
        {line.text}
      </ScreenText>
    )}
  </For>
);

/** The colour of an impedance circle or value (D3-MAN-052). */
function impedanceColourOf(colour: ImpedanceColour, therapy: TherapyColours): string {
  switch (colour) {
    case "green":
      return therapy.impedanceGreen;
    case "amber":
      return therapy.impedanceAmber;
    case "red":
      return therapy.impedanceRed;
    case "white":
      return therapy.impedanceWhite;
  }
}

/** Props of {@link ImpedanceIndicator}. */
export interface ImpedanceProps extends PartProps {
  readonly view: ImpedanceView;
}

/** The contact impedance indicator: a dark rounded box with three circles and the value (D3-MAN-050 to D3-MAN-053). */
export const ImpedanceIndicator: Component<ImpedanceProps> = (props) => (
  <g data-testid="impedance-indicator">
    <rect
      x={IMPEDANCE_LEFT}
      y={props.top + IMPEDANCE_TOP}
      width={IMPEDANCE_WIDTH}
      height={IMPEDANCE_HEIGHT}
      rx={IMPEDANCE_RADIUS}
      fill={props.therapy.impedanceBox}
      data-testid="impedance-box"
    />
    <For each={props.view.circles}>
      {(colour, index) => (
        <circle
          cx={
            IMPEDANCE_CIRCLE_FIRST_X +
            index() * IMPEDANCE_CIRCLE_PITCH +
            IMPEDANCE_CIRCLE_DIAMETER / 2
          }
          cy={props.top + IMPEDANCE_TOP + IMPEDANCE_HEIGHT / 2}
          r={IMPEDANCE_CIRCLE_DIAMETER / 2}
          fill={impedanceColourOf(colour, props.therapy)}
          data-testid={`impedance-circle-${String(index())}`}
          data-colour={colour}
        />
      )}
    </For>
    <ScreenText
      typeClass="therapyInfo"
      x={IMPEDANCE_VALUE_RIGHT_X}
      y={baselineOf(props.top + IMPEDANCE_VALUE_TOP, "therapyInfo")}
      fill={impedanceColourOf(props.view.colour, props.therapy)}
      anchor="end"
      testId="impedance-value"
    >
      {props.view.text}
    </ScreenText>
  </g>
);

/** Props of {@link InfoLine}. */
export interface InfoLineProps extends PartProps {
  readonly view: InfoLineView;
  readonly valueTop: number;
  readonly id: string;
}

/** `Energy:` or `Shocks:` with its right-aligned value; the energy while charged is `energyCharged` (D3-MAN-011, D3-MAN-014). */
export const InfoLine: Component<InfoLineProps> = (props) => (
  <g data-testid={props.id}>
    <WindowText
      look="info"
      x={INFO_LABEL_X}
      capTop={props.top + props.valueTop + INFO_LABEL_DROP}
      colours={props.colours}
    >
      {props.view.label}
    </WindowText>
    <ScreenText
      typeClass="therapyInfoValue"
      x={INFO_VALUE_RIGHT_X}
      y={baselineOf(props.top + props.valueTop, "therapyInfoValue")}
      fill={props.view.charged ? props.colours.energyCharged : props.colours.therapyLabel}
      anchor="end"
      testId={`${props.id}-value`}
    >
      {props.view.value}
    </ScreenText>
  </g>
);

/** The pads tile below `Manual`: an orange tile of 130 x 68 px with a white bolt in a white ring (D3-MAN-034). */
export const PadsTile: Component<PartProps> = (props) => {
  const cx = PADS_TILE_LEFT + PADS_TILE_WIDTH / 2;
  const cy = (): number => props.top + PADS_TILE_TOP + PADS_TILE_HEIGHT / 2;
  const bolt = (): string =>
    PADS_BOLT_CORNERS.map(([x, y]) => `${String(cx + x)},${String(cy() + y)}`).join(" ");
  return (
    <g data-testid="pads-tile">
      <rect
        x={PADS_TILE_LEFT}
        y={props.top + PADS_TILE_TOP}
        width={PADS_TILE_WIDTH}
        height={PADS_TILE_HEIGHT}
        rx={PADS_TILE_RADIUS}
        fill={props.therapy.padsTile}
        data-testid="pads-tile-fill"
      />
      <circle
        cx={cx}
        cy={cy()}
        r={PADS_RING_RADIUS}
        fill="none"
        stroke={props.therapy.padsGlyph}
        stroke-width={PADS_RING_STROKE}
        data-testid="pads-tile-ring"
      />
      <polygon points={bolt()} fill={props.therapy.padsGlyph} data-testid="pads-tile-bolt" />
    </g>
  );
};

/** Props of {@link ChargeBar}. */
export interface ChargeBarProps extends PartProps {
  /** The filled width in px, 0 to 400. */
  readonly fillPx: number;
  /** The top of the bar from the top of the window; the Manual Defib place by default. */
  readonly barTop?: number;
  /** The height of the bar; the Manual Defib height by default. */
  readonly barHeight?: number;
  /** A 1 px outline in `therapyText` around the bar (the AED variant, D3-AED-017). */
  readonly outlined?: boolean;
}

/** The charge bar: an orange fill on a dark track, 400 px wide and centred on `therapyPrompt` (D3-MAN-027, D3-MAN-049). */
export const ChargeBar: Component<ChargeBarProps> = (props) => {
  const left = PROMPT_CENTRE_X - CHARGE_BAR_WIDTH / 2;
  const top = (): number => props.top + (props.barTop ?? CHARGE_BAR_TOP);
  const bottom = (): number => top() + (props.barHeight ?? CHARGE_BAR_HEIGHT) - 1;
  return (
    <g data-testid="charge-bar">
      <BoxRect
        box={boxOf(left, top(), left + CHARGE_BAR_WIDTH - 1, bottom())}
        fill={props.colours.chargeTrack}
        testId="charge-track"
      />
      <Show when={props.fillPx > 0}>
        <BoxRect
          box={boxOf(left, top(), left + props.fillPx - 1, bottom())}
          fill={props.colours.chargeBar}
          testId="charge-fill"
        />
      </Show>
      <Show when={props.outlined}>
        <BoxOutline
          box={boxOf(left - 1, top() - 1, left + CHARGE_BAR_WIDTH, bottom() + 1)}
          colour={props.colours.therapyText}
          widthPx={1}
          testId="charge-outline"
        />
      </Show>
    </g>
  );
};
