import { Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { CurveAreaBack } from "./CurveAreaBack.js";
import { Ecg12Band } from "./ecg12/Ecg12Band.js";
import { Ecg12GridBack } from "./ecg12/Ecg12GridBack.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./geometry.js";
import { ParameterRow } from "./ParameterRow.js";
import { stageReached } from "./screen-model.js";
import { SoftkeyLine } from "./SoftkeyLine.js";
import { StatusLine } from "./StatusLine.js";
import { FIXED_COLOURS, SCREEN_THEME } from "./theme.js";

import type { DrawStage } from "../machine/index.js";
import type { CurveView } from "./curve-view.js";
import type { ParameterView } from "./parameter-view.js";
import type { ScreenModel } from "./screen-model.js";
import type { Component } from "solid-js";

/** Props of {@link BackLayer}. */
export interface BackLayerProps {
  readonly model: ScreenModel;
  readonly i18n: Translator;
  readonly curves: readonly CurveView[];
  readonly parameters: readonly ParameterView[];
}

/** The curve fields, or the grid of the diagnostic ECG while it is open (C3-L12-008). */
const CurveAreaOrGrid: Component<BackLayerProps> = (props) => (
  <Show
    when={props.model.ecg12().open}
    fallback={<CurveAreaBack model={props.model} curves={props.curves} i18n={props.i18n} />}
  >
    <Ecg12GridBack
      palette={props.model.palette()}
      i18n={props.i18n}
      gain={props.model.ecg12().gain}
    />
  </Show>
);

/** Props of {@link SoftkeyLineOrBand}. */
interface SoftkeyLineOrBandProps extends BackLayerProps {
  readonly labelsDrawn: boolean;
}

/** The softkey line, or the band of the diagnostic ECG while it is open (C3-L12-014). */
const SoftkeyLineOrBand: Component<SoftkeyLineOrBandProps> = (props) => (
  <Show
    when={props.model.ecg12().open}
    fallback={
      <SoftkeyLine
        labels={props.model.softkeyLine().labels}
        mode={props.model.view().mode}
        palette={props.model.palette()}
        i18n={props.i18n}
        showLabels={props.labelsDrawn}
        nibpOpen={props.model.nibp().ui !== "closed"}
      />
    }
  >
    <Ecg12Band ecg12={props.model.ecg12()} palette={props.model.palette()} i18n={props.i18n} />
  </Show>
);

/**
 * The layer under the curve canvases: the background, the curve area, the parameter fields, the
 * status/alarm line and the softkey line. During the start-up it draws what the progressive draw
 * has reached; the rest stays white (C3-PWR-010). While the diagnostic ECG is open the grid and
 * the band take the place of the curve area and the softkey line; the parameter row and the
 * status/alarm line stay (C3-L12-008).
 */
export const BackLayer: Component<BackLayerProps> = (props) => {
  const reached = (stage: DrawStage): boolean => stageReached(props.model.screen(), stage);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${String(SCREEN_WIDTH)} ${String(SCREEN_HEIGHT)}`}
      width={SCREEN_WIDTH}
      height={SCREEN_HEIGHT}
      data-testid="screen-back"
    >
      <rect
        width={SCREEN_WIDTH}
        height={SCREEN_HEIGHT}
        fill={
          props.model.screen().name === "home"
            ? entryOf(SCREEN_THEME, props.model.palette()).background
            : FIXED_COLOURS.white
        }
      />
      <Show when={reached("curveArea")}>
        <CurveAreaOrGrid {...props} />
      </Show>
      <Show when={reached("parameterArea")}>
        <ParameterRow model={props.model} i18n={props.i18n} parameters={props.parameters} />
      </Show>
      <Show when={reached("statusLine")}>
        <StatusLine
          line={props.model.statusLine()}
          palette={props.model.palette()}
          i18n={props.i18n}
        />
      </Show>
      <Show when={reached("softkeyLine") && props.model.panelDrawn()}>
        <SoftkeyLineOrBand {...props} labelsDrawn={reached("softkeyLabels")} />
      </Show>
    </svg>
  );
};
