import { Show } from "solid-js";

import { entryOf } from "../lookup.js";
import { MESSAGE_BAND, SCREEN_WIDTH } from "./geometry.js";
import { PACER_DIVIDER, PACER_JOG_GAP_PX, PACER_JOG_SYMBOL_PX } from "./pacer-layout.js";
import { PACER_THEME } from "./pacer-theme.js";
import { ScreenText } from "./ScreenText.js";
import { JOG_SYMBOL_SIDE_PX, JogSymbol } from "./symbols/MenuSymbols.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME, THERAPY_THEME } from "./theme.js";
import { PANEL_SEPARATOR } from "./therapy-layout.js";
import { baselineOf } from "./typography.js";

import type { PixelRect } from "./geometry.js";
import type { PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link InstructionLine}. */
export interface InstructionLineProps {
  /** The instruction text of the state (C3-MSG-019). */
  readonly text: string;
  /** The jog-dial symbol stands before the text while the jog dial can change the value (C3-MSG-007). */
  readonly jogSymbol: boolean;
  /** The pacer panel uses the pacer colours, the divider of 09 and a jog-dial symbol of about 30 px; the others use the defibrillator colours (C3-PAC-013). */
  readonly pacer: boolean;
  readonly palette: PaletteName;
}

/** The instruction rows share the geometry of the message line: capitals at y 423..437 (C3-SCR-006, C3-SCR-037). */
const CAP_TOP = 423;

/** The gap between the jog-dial symbol and the text, and the extra width of the bold face over the regular advances (OQ-529). */
const SYMBOL_GAP_PX = 6;
const BOLD_WIDTH_FACTOR = 1.07;

function boldWidthPx(text: string, sizePx: number): number {
  return textWidthPx(text, sizePx) * BOLD_WIDTH_FACTOR;
}

/**
 * The instruction line of the AED, manual and pacer panel: one centred bold line on the rows
 * y 407..454 of the panel, above the softkey labels, with the jog-dial symbol before the text while
 * the jog dial changes a value (C3-SCR-006, C3-SCR-036, C3-MSG-001, C3-MSG-007, C3-MSG-019).
 */
export const InstructionLine: Component<InstructionLineProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const colour = (): string => (props.pacer ? theme().pacerText : theme().defibText);
  /** The defibrillator panel has its own separator, x 6..634 in the colour of the panel (C3-AED-020, C3-AED-025). */
  const line = (): PixelRect => (props.pacer ? PACER_DIVIDER : PANEL_SEPARATOR);
  const lineColour = (): string =>
    props.pacer
      ? entryOf(PACER_THEME, props.palette).outline
      : entryOf(THERAPY_THEME, props.palette).separator;
  const symbolSide = (): number => (props.pacer ? PACER_JOG_SYMBOL_PX : JOG_SYMBOL_SIDE_PX);
  const symbolGap = (): number => (props.pacer ? PACER_JOG_GAP_PX : SYMBOL_GAP_PX);
  const textStart = (): number => SCREEN_WIDTH / 2 - boldWidthPx(props.text, 21) / 2;
  return (
    <g data-testid="instruction-line">
      <rect
        data-testid="instruction-divider"
        x={line().x}
        y={line().y}
        width={line().width}
        height={line().height}
        fill={lineColour()}
      />
      <ScreenText
        textClass="message"
        anchor="middle"
        x={SCREEN_WIDTH / 2}
        y={baselineOf(CAP_TOP, "message")}
        fill={colour()}
      >
        {props.text}
      </ScreenText>
      <Show when={props.jogSymbol}>
        <JogSymbol
          x={textStart() - symbolGap() - symbolSide()}
          y={MESSAGE_BAND.y + (MESSAGE_BAND.height - symbolSide()) / 2}
          sizePx={symbolSide()}
          colour={colour()}
          cutout={props.pacer ? theme().pacerFill : theme().defibFill}
          filled={false}
        />
      </Show>
    </g>
  );
};
