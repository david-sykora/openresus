import { For } from "solid-js";

import { VALUE_BAR } from "../panel-layout.js";
import { MENU_COLOURS } from "../theme.js";

import type { Component } from "solid-js";

/** Props of {@link ValueBar}. */
export interface ValueBarProps {
  /** The current step, 0 to 10; steps up to it are filled (OQ-246). */
  readonly value: number;
  /** Panel-local bottom edge of the steps. */
  readonly bottom: number;
}

const STEPS: readonly number[] = Array.from({ length: VALUE_BAR.steps }, (_, index) => index);

function stepHeight(index: number): number {
  const share = index / (VALUE_BAR.steps - 1);
  return VALUE_BAR.minHeight + (VALUE_BAR.maxHeight - VALUE_BAR.minHeight) * share;
}

/**
 * A value bar of 11 ascending steps, 11 to 40 px high (L15-SCR-124): filled
 * steps are navy with a black outline, empty steps white with a black outline.
 */
export const ValueBar: Component<ValueBarProps> = (props) => (
  <g data-testid="value-bar">
    <For each={STEPS}>
      {(index) => (
        <rect
          x={VALUE_BAR.firstX + index * VALUE_BAR.stepPitch}
          y={props.bottom - stepHeight(index)}
          width={VALUE_BAR.stepWidth}
          height={stepHeight(index)}
          fill={index <= props.value ? MENU_COLOURS.highlight : MENU_COLOURS.selectedRow}
          stroke={MENU_COLOURS.frame}
          stroke-width={VALUE_BAR.outline}
          data-filled={index <= props.value ? "true" : "false"}
        />
      )}
    </For>
  </g>
);
