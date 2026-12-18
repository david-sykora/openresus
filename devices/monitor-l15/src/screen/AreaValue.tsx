import { Match, Switch } from "solid-js";

import { ScreenText } from "./ScreenText.js";
import { ValueDashes } from "./Shapes.js";
import { textStyleOf } from "./typography.js";

import type { TextAnchor, TextStyleId } from "./typography.js";
import type { ValueState } from "./vital-rules.js";
import type { Component } from "solid-js";

/** Props of {@link AreaValue}. */
export interface AreaValueProps {
  readonly state: ValueState;
  readonly textClass: TextStyleId;
  /** Position of the text at its anchor; `y` is the baseline in screen px. */
  readonly x: number;
  readonly y: number;
  readonly anchor: TextAnchor;
  readonly fill: string;
}

/** One value field: its text, the three dashes (L15-SCR-091) or nothing. */
export const AreaValue: Component<AreaValueProps> = (props) => (
  <Switch>
    <Match when={props.state.kind === "text" ? props.state : undefined}>
      {(shown) => (
        <ScreenText
          textClass={props.textClass}
          x={props.x}
          y={props.y}
          anchor={props.anchor}
          fill={props.fill}
        >
          {shown().text}
        </ScreenText>
      )}
    </Match>
    <Match when={props.state.kind === "dashes"}>
      <ValueDashes
        baseline={props.y}
        digitHeight={textStyleOf(props.textClass).heightPx}
        fill={props.fill}
      />
    </Match>
  </Switch>
);
