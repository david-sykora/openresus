import { For, Match, Switch } from "solid-js";

import { NO_NIBP_RESULT, NibpFieldValue } from "./NibpFieldValue.js";
import { ScreenText } from "./ScreenText.js";
import { baselineOf } from "./typography.js";

import type { PixelRect } from "./geometry.js";
import type { NibpFieldView } from "./NibpFieldValue.js";
import type { ParameterKind } from "./parameter-view.js";
import type { Component } from "solid-js";

/**
 * The anatomy of the value area of a parameter field, offsets from the top-left pixel of the field
 * (C3-SCR-021, C3-SCR-023, C3-SCR-032): the value digits centred on x +71 at y +9..+36; the two
 * no-value bars of 9 x 4 px with a 2 px gap at x +62..+70 and +73..+81, y +25..+28. The NIBP
 * field has its own anatomy ({@link NibpFieldValue}).
 */
export const VALUE_ANATOMY = {
  centreX: 71,
  digitsCapTop: 9,
  bars: { firstX: 62, secondX: 73, y: 25, width: 9, height: 4 },
} as const;

/** The vertical pitch of the lines of an area text in the value position (OQ-529). */
export const VALUE_LINE_PITCH_PX = 16;

/** The first line of an area text in the value position starts this far below the digit top (OQ-529). */
const VALUE_LINES_OFFSET_PX = 3;

/** Props of the parts of the value area. */
export interface ValueProps {
  readonly rect: PixelRect;
  readonly colour: string;
}

/** The two bars of a field without a valid value (C3-SCR-032). */
const NoValueBars: Component<ValueProps> = (props) => (
  <g data-testid="no-value-bars" fill={props.colour}>
    <rect
      x={props.rect.x + VALUE_ANATOMY.bars.firstX}
      y={props.rect.y + VALUE_ANATOMY.bars.y}
      width={VALUE_ANATOMY.bars.width}
      height={VALUE_ANATOMY.bars.height}
    />
    <rect
      x={props.rect.x + VALUE_ANATOMY.bars.secondX}
      y={props.rect.y + VALUE_ANATOMY.bars.y}
      width={VALUE_ANATOMY.bars.width}
      height={VALUE_ANATOMY.bars.height}
    />
  </g>
);

/** Props of {@link ValueArea}. */
export interface ValueAreaProps extends ValueProps {
  readonly kind: ParameterKind;
  /** What the NIBP field shows; the no-result look when absent (C3-NBP-018). */
  readonly nibp?: NibpFieldView | undefined;
  /** The value text; `undefined` shows the no-value look. */
  readonly value: string | undefined;
  /** Texts of an area in the value position, one centred line each (C3-MSG-020). */
  readonly lines: readonly string[];
}

/** The value, the texts of an area, or what the field shows without a valid value. */
export const ValueArea: Component<ValueAreaProps> = (props) => (
  <Switch>
    <Match when={props.lines.length > 0}>
      <For each={props.lines}>
        {(line, index) => (
          <ScreenText
            textClass="label"
            anchor="middle"
            x={props.rect.x + VALUE_ANATOMY.centreX}
            y={baselineOf(
              props.rect.y +
                VALUE_ANATOMY.digitsCapTop +
                VALUE_LINES_OFFSET_PX +
                index() * VALUE_LINE_PITCH_PX,
              "label",
            )}
            fill={props.colour}
          >
            {line}
          </ScreenText>
        )}
      </For>
    </Match>
    <Match when={props.value !== undefined}>
      <ScreenText
        textClass="value"
        anchor="middle"
        x={props.rect.x + VALUE_ANATOMY.centreX}
        y={baselineOf(props.rect.y + VALUE_ANATOMY.digitsCapTop, "value")}
        fill={props.colour}
      >
        {props.value ?? ""}
      </ScreenText>
    </Match>
    <Match when={props.kind === "nibp"}>
      <NibpFieldValue rect={props.rect} colour={props.colour} nibp={props.nibp ?? NO_NIBP_RESULT} />
    </Match>
    <Match when={true}>
      <NoValueBars rect={props.rect} colour={props.colour} />
    </Match>
  </Switch>
);
