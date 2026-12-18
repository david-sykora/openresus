import { Index, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import { PARAMETER_TOKENS } from "./block-model.js";
import { ScreenText } from "./ScreenText.js";

import type { BlockView, ParameterTokens } from "./block-model.js";
import type { NibpPartText, NibpTone } from "./nibp-part-types.js";
import type { PaletteColours } from "./palette.js";
import type { ScreenTextProps } from "./ScreenText.js";
import type { Component } from "solid-js";

/** Props of {@link NibpParts}. */
export interface NibpPartsProps {
  readonly view: BlockView;
  readonly colours: PaletteColours;
}

/** The `fitWidth` prop of a part that is fitted to a width (the prompt); none for the others. */
function fitOf(part: NibpPartText): Pick<ScreenTextProps, "fitWidth"> {
  return part.fitWidth === undefined ? {} : { fitWidth: part.fitWidth };
}

/**
 * The parts of `nibpBlock` (D3-NBP-001 to D3-NBP-005, D3-SCR-125): the mode text, `<sys> /<dia>` or the no-value
 * bars, `(<mean>)` or its placeholder bar or `Cuff` with the live pressure, the time of the last result and the
 * prompt, in the NIBP colour (the previous values while a measurement runs in its dim colour). The geometry is
 * decided by `nibpPartsOf`; this component only draws it.
 */
export const NibpParts: Component<NibpPartsProps> = (props) => {
  const tokens = (): ParameterTokens => entryOf(PARAMETER_TOKENS, props.view.parameter);
  const colourOf = (tone: NibpTone): string =>
    props.colours[tone === "dim" ? tokens().dim : tokens().value];
  return (
    <Show when={props.view.nibp}>
      {(parts) => (
        <g data-testid="nibp-parts">
          <Index each={parts().texts}>
            {(part) => (
              <ScreenText
                typeClass={part().typeClass}
                x={part().x}
                y={part().y}
                fill={colourOf(part().tone)}
                anchor={part().anchor}
                testId={part().id}
                {...fitOf(part())}
              >
                {part().text}
              </ScreenText>
            )}
          </Index>
          <Index each={parts().bars}>
            {(bar) => (
              <rect
                x={bar().x}
                y={bar().y}
                width={bar().width}
                height={bar().height}
                fill={colourOf(bar().tone)}
                data-testid={bar().position === "mean" ? "nibp-mean-bar" : "nibp-no-value-bar"}
                data-position={bar().position}
              />
            )}
          </Index>
        </g>
      )}
    </Show>
  );
};
