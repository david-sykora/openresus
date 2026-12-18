import { For } from "solid-js";

import { centredCapTops } from "./label-lines.js";
import { ScreenText } from "./ScreenText.js";
import { baselineOf } from "./typography.js";

import type { TextAnchor } from "./ScreenText.js";
import type { TypeClass } from "./typography.js";
import type { Component } from "solid-js";

/** Props of {@link Label}. */
export interface LabelProps {
  readonly lines: readonly string[];
  readonly typeClass: TypeClass;
  /** The `x` at the anchor. */
  readonly x: number;
  readonly anchor: TextAnchor;
  /** The box the block of lines is centred vertically in. */
  readonly top: number;
  readonly height: number;
  /** The distance between two lines. */
  readonly pitch: number;
  readonly fill: string;
  readonly testId?: string;
}

/** A label of one or two lines, centred vertically as a block in a box (B8-SCR-063, B8-SCR-069, B8-SCR-072, B8-SCR-073). */
export const Label: Component<LabelProps> = (props) => {
  const capTops = (): readonly number[] =>
    centredCapTops(props.lines.length, props.top, props.height, props.pitch, props.typeClass);
  return (
    <For each={props.lines}>
      {(line, index) => (
        <ScreenText
          typeClass={props.typeClass}
          anchor={props.anchor}
          x={props.x}
          y={baselineOf(capTops()[index()] ?? props.top, props.typeClass)}
          fill={props.fill}
          {...(props.testId === undefined ? {} : { testId: props.testId })}
        >
          {line}
        </ScreenText>
      )}
    </For>
  );
};
