import { For, Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import {
  NIBP_LAST,
  NIBP_MAP,
  NIBP_RESULT,
  NIBP_STARS,
  NIBP_TREND_FIRST,
  NIBP_TREND_ROW,
  NIBP_TREND_SEPARATOR,
  NIBP_TREND_STARS,
} from "./nibp-layout.js";
import { filledStarsOf, lastText, meanText, pressureText } from "./nibp-view-text.js";
import { ScreenText } from "./ScreenText.js";
import { QualityStars } from "./symbols/NibpSymbols.js";

import type { NibpResult } from "../nibp/nibp-model.js";
import type { Component } from "solid-js";

/** Props of the views of the results. */
export interface NibpResultViewProps {
  /** The result the large view shows; `undefined` shows the dashes. */
  readonly shown: NibpResult | undefined;
  /** The clock time of the last result, for `Last:`. */
  readonly lastEpochMs: number | undefined;
  /** The last five results, newest first, for the trend view. */
  readonly results: readonly NibpResult[];
  readonly colour: string;
  readonly i18n: Translator;
}

/**
 * The large view (C3-NBP-002): `<sys> / <dia>` large, `(<MAP>)` with the quality stars to its
 * right, and `Last:` with the time of the last result. Before the first result and after a
 * failure the dashes and three outline stars show.
 */
export const NibpLargeView: Component<NibpResultViewProps> = (props) => (
  <g data-testid="nibp-large">
    <ScreenText
      textClass="nibpResult"
      anchor="middle"
      x={NIBP_RESULT.centreX}
      y={NIBP_RESULT.baseline}
      fill={props.colour}
    >
      {pressureText(props.shown, true)}
    </ScreenText>
    <ScreenText textClass="nibpMap" x={NIBP_MAP.x} y={NIBP_MAP.baseline} fill={props.colour}>
      {meanText(props.shown)}
    </ScreenText>
    <QualityStars
      x={NIBP_STARS.x}
      y={NIBP_STARS.y}
      size={NIBP_STARS.size}
      pitch={NIBP_STARS.pitch}
      colour={props.colour}
      filled={filledStarsOf(props.shown)}
    />
    <ScreenText
      textClass="nibpLine"
      x={NIBP_LAST.labelX}
      y={NIBP_LAST.baseline}
      fill={props.colour}
    >
      {plainText(props.i18n, "device.monitorC3.nibp.last")}
    </ScreenText>
    <ScreenText textClass="nibpLine" x={NIBP_LAST.timeX} y={NIBP_LAST.baseline} fill={props.colour}>
      {lastText(props.lastEpochMs)}
    </ScreenText>
  </g>
);

/** Props of {@link ResultRow}. */
interface ResultRowProps {
  readonly result: NibpResult;
  readonly colour: string;
  readonly first: boolean;
  readonly baseline: number;
}

/** One result of the trend view: pressures, MAP, stars and the time (C3-NBP-003). */
const ResultRow: Component<ResultRowProps> = (props) => {
  const spec = (): typeof NIBP_TREND_FIRST | typeof NIBP_TREND_ROW =>
    props.first ? NIBP_TREND_FIRST : NIBP_TREND_ROW;
  const textClass = (): "nibpTrendFirst" | "nibpTrendRow" =>
    props.first ? "nibpTrendFirst" : "nibpTrendRow";
  const starSize = (): number => (props.first ? NIBP_TREND_STARS.first : NIBP_TREND_STARS.row);
  return (
    <g data-testid="nibp-trend-row">
      <ScreenText
        textClass={textClass()}
        x={NIBP_TREND_FIRST.x}
        y={props.baseline}
        fill={props.colour}
      >
        {pressureText(props.result, true)}
      </ScreenText>
      <ScreenText textClass={textClass()} x={spec().mapX} y={props.baseline} fill={props.colour}>
        {meanText(props.result)}
      </ScreenText>
      <QualityStars
        x={spec().starsX}
        y={props.baseline - starSize() + 1}
        size={starSize()}
        pitch={starSize() + 3}
        colour={props.colour}
        filled={filledStarsOf(props.result)}
      />
      <ScreenText textClass={textClass()} x={spec().timeX} y={props.baseline} fill={props.colour}>
        {lastText(props.result.wallEpochMs)}
      </ScreenText>
    </g>
  );
};

/**
 * The trend view (C3-NBP-003): the last five results of the mission, newest first; the first row
 * larger, a separator line, then four smaller rows; rows without a result stay empty (OQ-624).
 */
export const NibpTrendView: Component<NibpResultViewProps> = (props) => (
  <g data-testid="nibp-trend">
    <Show when={props.results.at(0)}>
      {(first) => (
        <ResultRow
          result={first()}
          colour={props.colour}
          first={true}
          baseline={NIBP_TREND_FIRST.baseline}
        />
      )}
    </Show>
    <rect
      x={NIBP_TREND_SEPARATOR.x}
      y={NIBP_TREND_SEPARATOR.y}
      width={NIBP_TREND_SEPARATOR.width}
      height={NIBP_TREND_SEPARATOR.height}
      fill={props.colour}
    />
    <For each={props.results.slice(1)}>
      {(result, index) => (
        <ResultRow
          result={result}
          colour={props.colour}
          first={false}
          baseline={NIBP_TREND_ROW.firstBaseline + index() * NIBP_TREND_ROW.pitch}
        />
      )}
    </For>
  </g>
);
