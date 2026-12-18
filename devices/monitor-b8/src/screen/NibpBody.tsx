import { For, Show } from "solid-js";

import {
  NIBP_BAR_HEIGHT_PX,
  NIBP_BAR_OUTLINE_PX,
  NIBP_BAR_ZERO,
  NIBP_MODE_CAP_TOP,
  NIBP_MODE_LEFT_PX,
  NIBP_ROWS,
  NIBP_TIME_RIGHT_PX,
  nibpBottomLayoutOf,
  nibpCuffSizeLeft,
  nibpLabelCentres,
} from "./nibp-layout.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";
import { ValueText } from "./ValueText.js";
import { HEADER_LABEL } from "./window-layout.js";

import type { ScreenBox } from "./layout.js";
import type { NibpBottomLayout, NibpRow } from "./nibp-layout.js";
import type { NibpBarText, NibpBody, NibpBottom, NibpLine } from "./nibp-window.js";
import type { WindowView } from "./windows.js";
import type { Component } from "solid-js";

/** Props of {@link NibpLineView}. */
interface NibpLineProps {
  readonly view: WindowView;
  readonly line: NibpLine;
  readonly row: NibpRow;
  readonly testId: string;
}

/** One NIBP line from the left edge of its row, with its small labels centred over its parts (B8-SCR-119). */
const NibpLineView: Component<NibpLineProps> = (props) => {
  const colour = (): string => SCREEN_THEME[props.view.colour];
  const centres = (): readonly number[] =>
    nibpLabelCentres(
      props.line.text,
      props.row.left,
      props.line.labels.length,
      props.row.typeClass,
    );
  return (
    <>
      <For each={props.line.labels}>
        {(label, index) => (
          <ScreenText
            typeClass="winLabel"
            anchor="middle"
            x={centres()[index()] ?? props.row.left}
            y={baselineOf(props.row.labelCapTop, "winLabel")}
            fill={colour()}
            testId={`${props.testId}-label`}
          >
            {label}
          </ScreenText>
        )}
      </For>
      <ValueText
        text={props.line.text}
        typeClass={props.row.typeClass}
        anchor="start"
        x={props.row.left}
        capTop={props.row.valueCapTop}
        colour={colour()}
        alarm={props.line.alarm}
        testId={props.testId}
      />
    </>
  );
};

/** Props of {@link NibpBar}. */
interface NibpBarProps {
  readonly view: WindowView;
  readonly bar: NibpBarText;
  readonly left: number;
  readonly right: number;
  readonly baseline: number;
}

/** The bar: an outline in the window colour, filled from the left by the fraction (B8-NBP-007, B8-NBP-008). */
const NibpBar: Component<NibpBarProps> = (props) => {
  const colour = (): string => SCREEN_THEME[props.view.colour];
  const top = (): number => props.baseline - NIBP_BAR_HEIGHT_PX;
  const inner = (): number => props.right - props.left - 2 * NIBP_BAR_OUTLINE_PX;
  return (
    <g data-testid="nibp-bar" data-fill={props.bar.fill}>
      <rect
        x={props.left + NIBP_BAR_OUTLINE_PX / 2}
        y={top() + NIBP_BAR_OUTLINE_PX / 2}
        width={props.right - props.left - NIBP_BAR_OUTLINE_PX}
        height={NIBP_BAR_HEIGHT_PX - NIBP_BAR_OUTLINE_PX}
        fill="none"
        stroke={colour()}
        stroke-width={NIBP_BAR_OUTLINE_PX}
      />
      <rect
        data-testid="nibp-bar-fill"
        x={props.left + NIBP_BAR_OUTLINE_PX}
        y={top() + NIBP_BAR_OUTLINE_PX}
        width={inner() * props.bar.fill}
        height={NIBP_BAR_HEIGHT_PX - 2 * NIBP_BAR_OUTLINE_PX}
        fill={colour()}
      />
    </g>
  );
};

/** Props of the parts of the bottom field. */
interface NibpBottomProps {
  readonly view: WindowView;
  readonly body: NibpBody;
}

/** One text of the bottom field at an edge: right-aligned unless it says otherwise (B8-SCR-119). */
interface BottomTextProps {
  readonly view: WindowView;
  readonly text: string;
  readonly x: number;
  readonly y: number;
  /** The colour; the parameter colour by default. */
  readonly fill?: string;
  /** Where the text stands at `x`; `end` by default. */
  readonly anchor?: "start" | "end";
  readonly testId: string;
}

const BottomText: Component<BottomTextProps> = (props) => (
  <ScreenText
    typeClass="winLabel"
    anchor={props.anchor ?? "end"}
    x={props.x}
    y={props.y}
    fill={props.fill ?? SCREEN_THEME[props.view.colour]}
    testId={props.testId}
  >
    {props.text}
  </ScreenText>
);

/** The layout of the bottom field of a window. */
function layoutOf(bottom: NibpBottom, box: ScreenBox): NibpBottomLayout {
  return nibpBottomLayoutOf(bottom.bar?.text ?? "", bottom.cuffField, box.width, box.height);
}

/** Props of {@link NibpBarRow}. */
interface NibpBarRowProps extends NibpBottomProps {
  readonly bar: NibpBarText;
}

/** The bar with the `0` at its left end and the cycle time at its right end (B8-NBP-007, B8-NBP-008). */
const NibpBarRow: Component<NibpBarRowProps> = (props) => {
  const layout = (): NibpBottomLayout => layoutOf(props.body.bottom, props.view.box);
  return (
    <>
      <BottomText
        view={props.view}
        text={NIBP_BAR_ZERO}
        x={layout().zeroRight}
        y={layout().baseline}
        testId="nibp-bar-zero"
      />
      <NibpBar
        view={props.view}
        bar={props.bar}
        left={layout().barLeft}
        right={layout().barRight}
        baseline={layout().baseline}
      />
      <BottomText
        view={props.view}
        text={props.bar.text}
        x={layout().barTextRight}
        y={layout().baseline}
        testId="nibp-bar-text"
      />
    </>
  );
};

/**
 * The bottom field in `winLabel` (B8-SCR-119): the mode word at +166 and the time of the last result
 * ending at +293, both in white (B8-NBP-005), or `Cuff <p>` while a measurement goes on, or the bar
 * with its scale, right-aligned at +307; `STAT` left of the cuff field (B8-NBP-005 to B8-NBP-008).
 */
const NibpBottomView: Component<NibpBottomProps> = (props) => {
  const layout = (): NibpBottomLayout => layoutOf(props.body.bottom, props.view.box);
  const cuffBaseline = (): number =>
    props.body.bottom.bar === undefined ? layout().baseline : layout().cuffBaseline;
  return (
    <g data-testid="nibp-bottom">
      <Show when={props.body.bottom.mode}>
        {(text) => (
          <BottomText
            view={props.view}
            text={text()}
            anchor="start"
            x={NIBP_MODE_LEFT_PX}
            y={baselineOf(NIBP_MODE_CAP_TOP, "winLabel")}
            fill={SCREEN_THEME.infoText}
            testId="nibp-mode"
          />
        )}
      </Show>
      <Show when={props.body.bottom.time}>
        {(text) => (
          <BottomText
            view={props.view}
            text={text()}
            x={NIBP_TIME_RIGHT_PX}
            y={baselineOf(NIBP_MODE_CAP_TOP, "winLabel")}
            fill={SCREEN_THEME.infoText}
            testId="nibp-time"
          />
        )}
      </Show>
      <Show when={props.body.bottom.cuff}>
        {(text) => (
          <BottomText
            view={props.view}
            text={text()}
            x={layout().right}
            y={cuffBaseline()}
            testId="nibp-cuff"
          />
        )}
      </Show>
      <Show when={props.body.bottom.stat}>
        {(text) => (
          <BottomText
            view={props.view}
            text={text()}
            x={layout().statRight}
            y={cuffBaseline()}
            testId="nibp-stat"
          />
        )}
      </Show>
      <Show when={props.body.bottom.bar}>
        {(bar) => <NibpBarRow view={props.view} body={props.body} bar={bar()} />}
      </Show>
    </g>
  );
};

/** Props of {@link NibpValues}. */
export interface NibpValuesProps {
  readonly view: WindowView;
  readonly body: NibpBody;
}

/**
 * The NIBP window below its header: the cuff size after the unit, the larger value line of the
 * display format in `valueL` and the smaller one in `valueXS` below it (B8-SCR-119), and the bottom
 * field (B8-NBP-001 to B8-NBP-008).
 */
export const NibpValues: Component<NibpValuesProps> = (props) => (
  <>
    <ScreenText
      typeClass="winLabel"
      x={nibpCuffSizeLeft(props.view.unit)}
      y={baselineOf(HEADER_LABEL.capTop, "winLabel")}
      fill={SCREEN_THEME[props.view.colour]}
      testId="nibp-cuff-size"
    >
      {props.body.cuffSize}
    </ScreenText>
    <NibpLineView
      view={props.view}
      line={props.body.primary}
      row={NIBP_ROWS.primary}
      testId="window-nibp-primary"
    />
    <NibpLineView
      view={props.view}
      line={props.body.secondary}
      row={NIBP_ROWS.secondary}
      testId="window-nibp-secondary"
    />
    <NibpBottomView view={props.view} body={props.body} />
  </>
);
