import { For, Index, Match, Show, Switch } from "solid-js";

import { entryOf } from "../lookup.js";
import {
  SOFT_LABEL_CORNERS,
  SOFT_LABEL_LINE_PITCH,
  SOFT_LABEL_SELECTED_EDGE_PX,
  SOFT_LABEL_SLOTS,
  heightOf,
  widthOf,
} from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { CornerOutline, CornerRect } from "./Shapes.js";
import { TYPE_CLASSES } from "./typography.js";

import type { Box } from "./layout.js";
import type { PaletteColours } from "./palette.js";
import type { SoftLabelStyle, SoftLabelView, SoftLabelViews } from "./screen-views.js";
import type { Component } from "solid-js";

/** The fill and text tokens of a label style (D3-SCR-055). */
interface StyleTokens {
  readonly fill: keyof PaletteColours;
  readonly text: keyof PaletteColours;
}

const STYLE_TOKENS: Readonly<Record<SoftLabelStyle, StyleTokens>> = {
  default: { fill: "softKeyFill", text: "softKeyText" },
  sync: { fill: "softKeySyncFill", text: "softKeySyncText" },
  selected: { fill: "softKeySelectedFill", text: "softKeySelectedText" },
};

/**
 * The baselines of the lines of a label: the cap middle of a single line is the middle of the slot;
 * two lines are 23 px apart and centred as a block (D3-SCR-054).
 *
 * @param box - The slot of the label.
 * @param lineCount - The number of lines, 1 or more.
 * @returns The baseline of each line, top to bottom.
 */
export function labelBaselinesOf(box: Box, lineCount: number): readonly number[] {
  const middle = box.top + heightOf(box) / 2;
  const half = entryOf(TYPE_CLASSES, "softKey").heightPx / 2;
  const first = middle + half - ((lineCount - 1) * SOFT_LABEL_LINE_PITCH) / 2;
  return Array.from(
    { length: lineCount },
    (_unused, index) => first + index * SOFT_LABEL_LINE_PITCH,
  );
}

/** Props of {@link SoftKeyLabel}. */
export interface SoftKeyLabelProps {
  readonly box: Box;
  readonly label: SoftLabelView;
  readonly colours: PaletteColours;
}

/**
 * One soft-key label (D3-SCR-053 to D3-SCR-056): a shape with its top corners rounded by 5 px and
 * square bottom corners in the fill of its style with its text centred in `softKey` in the text
 * token of the style; a text with a line break is two centred lines 23 px apart; a `selected` label
 * has a 3 px outline in `softKeySelectedEdge` on its outer edge that follows the shape; an icon label is the `default` style with its glyph in
 * `softKeyText`. A blank label draws nothing: the slot shows the background and the key is inactive.
 */
export const SoftKeyLabel: Component<SoftKeyLabelProps> = (props) => (
  <Switch>
    <Match when={props.label.kind === "text" && props.label}>
      {(label) => {
        const tokens = (): StyleTokens => entryOf(STYLE_TOKENS, label().style);
        const lines = (): readonly string[] => label().text.split("\n");
        return (
          <g data-testid="soft-label" data-style={label().style}>
            <CornerRect
              box={props.box}
              fill={props.colours[tokens().fill]}
              radii={SOFT_LABEL_CORNERS}
              testId="soft-label-fill"
            />
            <Show when={label().style === "selected"}>
              <CornerOutline
                box={props.box}
                colour={props.colours.softKeySelectedEdge}
                widthPx={SOFT_LABEL_SELECTED_EDGE_PX}
                radii={SOFT_LABEL_CORNERS}
                testId="soft-label-edge"
              />
            </Show>
            <Index each={lines()}>
              {(line, index) => (
                <ScreenText
                  typeClass="softKey"
                  x={props.box.left + widthOf(props.box) / 2}
                  y={labelBaselinesOf(props.box, lines().length).at(index) ?? props.box.top}
                  fill={props.colours[tokens().text]}
                  anchor="middle"
                  testId="soft-label-text"
                >
                  {line()}
                </ScreenText>
              )}
            </Index>
          </g>
        );
      }}
    </Match>
    <Match when={props.label.kind === "icon" && props.label}>
      {(label) => (
        <g data-testid="soft-label" data-style="default" data-icon="true" aria-label={label().name}>
          <CornerRect
            box={props.box}
            fill={props.colours.softKeyFill}
            radii={SOFT_LABEL_CORNERS}
            testId="soft-label-fill"
          />
          {label().glyph({ box: props.box, colour: props.colours.softKeyText })}
        </g>
      )}
    </Match>
  </Switch>
);

/** Props of {@link SoftKeyLabels}. */
export interface SoftKeyLabelsProps {
  readonly labels: SoftLabelViews;
  readonly colours: PaletteColours;
}

/** The three soft-key labels in their slots x 464..565, 579..680 and 694..795, y 431..476 (D3-SCR-053). */
export const SoftKeyLabels: Component<SoftKeyLabelsProps> = (props) => (
  <For each={SOFT_LABEL_SLOTS}>
    {(slot, index) => (
      <g data-testid={`soft-slot-${String(index() + 1)}`}>
        <SoftKeyLabel
          box={slot}
          label={props.labels.at(index()) ?? { kind: "blank" }}
          colours={props.colours}
        />
      </g>
    )}
  </For>
);
