import { Index, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import {
  BLOCK_UNIT_RIGHT_INSET,
  PVCS_LABEL_CAP_OFFSET,
  PVCS_LABEL_X_OFFSET,
  PVCS_VALUE_CENTRE_OFFSET,
  PVCS_VALUE_X_OFFSET,
} from "./block-layout.js";
import { PARAMETER_TOKENS } from "./block-model.js";
import { noValueBarsOf } from "./no-value-bars.js";
import { ScreenText } from "./ScreenText.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { BlockView } from "./block-model.js";
import type { PaletteColours } from "./palette.js";
import type { Component } from "solid-js";

/** Props of {@link PvcsLine}. */
export interface PvcsLineProps {
  readonly view: BlockView;
  readonly colours: PaletteColours;
}

/**
 * The line `PVCs` at the right of `ecgBlock` under the heart (D3-ECG-040, D3-ECG-046, D3-SCR-124,
 * OQ-2423): the label `blockLabel` at block left + 193 with its cap top at block top + 59, the value
 * in `valueXS` at block left + 213 with its digits centred at block top + 81, or the no-value bars
 * (D3-SCR-042) from block left + 213 in its place, all in the ECG colour. A value of `0` is drawn.
 */
export const PvcsLine: Component<PvcsLineProps> = (props) => {
  const colour = (): string => props.colours[entryOf(PARAMETER_TOKENS, props.view.parameter).value];
  const centre = (): number => props.view.box.top + PVCS_VALUE_CENTRE_OFFSET;
  const valueLeft = (): number => props.view.box.left + PVCS_VALUE_X_OFFSET;
  return (
    <Show when={props.view.pvcs}>
      {(pvcs) => (
        <g data-testid="pvcs">
          <ScreenText
            typeClass="blockLabel"
            x={props.view.box.left + PVCS_LABEL_X_OFFSET}
            y={baselineOf(props.view.box.top + PVCS_LABEL_CAP_OFFSET, "blockLabel")}
            fill={colour()}
            testId="pvcs-label"
          >
            {pvcs().label}
          </ScreenText>
          <Show
            when={pvcs().value !== undefined}
            fallback={
              <Index
                each={noValueBarsOf(
                  valueLeft(),
                  centre(),
                  "valueXS",
                  props.view.box.right - BLOCK_UNIT_RIGHT_INSET,
                )}
              >
                {(bar) => (
                  <rect
                    x={bar().x}
                    y={bar().y}
                    width={bar().width}
                    height={bar().height}
                    fill={colour()}
                    data-testid="pvcs-no-value-bar"
                  />
                )}
              </Index>
            }
          >
            <ScreenText
              typeClass="valueXS"
              x={valueLeft()}
              y={centre() + entryOf(TYPE_CLASSES, "valueXS").heightPx / 2}
              fill={colour()}
              testId="pvcs-value"
            >
              {pvcs().value ?? ""}
            </ScreenText>
          </Show>
        </g>
      )}
    </Show>
  );
};
