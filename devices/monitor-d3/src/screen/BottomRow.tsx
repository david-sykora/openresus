import { Show } from "solid-js";

import {
  PROMPT_AREA,
  PROMPT_CAP_TOP,
  PROMPT_CUT_X,
  PROMPT_TEXT_X,
  RUNTIME_CAP_TOP,
  RUNTIME_X,
} from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { SoftKeyLabels } from "./SoftKeyLabels.js";
import { baselineOf } from "./typography.js";

import type { PaletteColours } from "./palette.js";
import type { BottomRowView } from "./screen-views.js";
import type { Component } from "solid-js";

/** Props of {@link BottomRow}. */
export interface BottomRowProps {
  readonly view: BottomRowView;
  readonly colours: PaletteColours;
}

/**
 * The bottom row (D3-SCR-051 to D3-SCR-058): the runtime `mm:ss` left at x 21 with its digits at y
 * 434..470 in `text` and `runtime`, the one-line prompt left at x 158 with its cap top at y 455,
 * cut at x 458, in `text` and `prompt`, and the three soft-key labels.
 */
export const BottomRow: Component<BottomRowProps> = (props) => (
  <g data-testid="bottom-row">
    <clipPath id="prompt-cut">
      <rect
        x={PROMPT_AREA.left}
        y={PROMPT_AREA.top}
        width={PROMPT_CUT_X - PROMPT_AREA.left + 1}
        height={PROMPT_AREA.bottom - PROMPT_AREA.top + 1}
        data-testid="prompt-cut"
      />
    </clipPath>
    <ScreenText
      typeClass="runtime"
      x={RUNTIME_X}
      y={baselineOf(RUNTIME_CAP_TOP, "runtime")}
      fill={props.colours.text}
      testId="runtime"
    >
      {props.view.runtime}
    </ScreenText>
    <Show when={props.view.prompt}>
      {(text) => (
        <ScreenText
          typeClass="prompt"
          x={PROMPT_TEXT_X}
          y={baselineOf(PROMPT_CAP_TOP, "prompt")}
          fill={props.colours.text}
          clipId="prompt-cut"
          testId="prompt"
        >
          {text()}
        </ScreenText>
      )}
    </Show>
    <SoftKeyLabels labels={props.view.softLabels} colours={props.colours} />
  </g>
);
