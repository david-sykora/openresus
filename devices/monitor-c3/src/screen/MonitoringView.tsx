import { Show, createMemo, untrack } from "solid-js";

import { createBrowserFrameScheduler } from "@openresus/device-sdk/sweep";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";

import { isPreview } from "../ecg12/index.js";
import { BackLayer } from "./BackLayer.js";
import { curveViewsOf } from "./curve-view.js";
import { CurveLayer } from "./CurveLayer.js";
import { Ecg12Front } from "./ecg12/Ecg12Front.js";
import { Ecg12PreviewTraces } from "./ecg12/Ecg12PreviewTraces.js";
import { FrontLayer } from "./FrontLayer.js";
import { parameterViews } from "./parameter-view.js";
import { stageReached } from "./screen-model.js";
import { createPausableScheduler, createSharedScheduler } from "./shared-scheduler.js";
import { stabilise } from "./stable.js";

import type { CurveView } from "./curve-view.js";
import type { ScreenModel } from "./screen-model.js";
import type { Component } from "solid-js";

/** Props of {@link MonitoringView}. */
export interface MonitoringViewProps {
  readonly model: ScreenModel;
  readonly i18n: Translator;
  /** The injected session clock the curve canvases draw for. */
  readonly clock: Clock;
  readonly scheduler?: FrameScheduler;
}

/**
 * The fixed monitoring view and, in AED, manual and pacer mode, its upper half (C3-SCR-074 to
 * C3-SCR-076, C3-SCR-006): the layer under the curves, the curve canvases and the layer over them.
 * While the diagnostic ECG is open the curve canvases stay mounted but hidden, so the monitoring
 * curves continue at their sweep position when it closes (C3-L12-008, C3-L12-025); the canvases
 * of the twelve cells and their layer take their place. It is a pure rendering of the machine
 * state and the injected clock (C3-SCR-098).
 */
export const MonitoringView: Component<MonitoringViewProps> = (props) => {
  const curves = createMemo<readonly CurveView[]>(
    (previous) =>
      stabilise(previous, curveViewsOf(props.model.view().mode, props.model.channels())),
    [],
  );
  const parameters = createMemo(() =>
    parameterViews(props.model.view().setup, props.model.channels().co2.unit, props.i18n),
  );
  const ecg12Open = createMemo(() => props.model.ecg12().open);
  const previewing = createMemo(() => isPreview(props.model.ecg12().state));
  const frames = untrack(() => props.scheduler) ?? createBrowserFrameScheduler();
  // The monitoring canvases draw nothing while the 12-lead ECG hides them; the twelve cells of the preview
  // paint in the same frame, so they share one frame request (C3-L12-008, C3-L12-012).
  const monitoringFrames = createPausableScheduler(frames, ecg12Open);
  const previewFrames = createSharedScheduler(frames);
  return (
    <>
      <BackLayer
        model={props.model}
        i18n={props.i18n}
        curves={curves()}
        parameters={parameters()}
      />
      <Show when={stageReached(props.model.screen(), "curveLabels")}>
        <CurveLayer
          views={curves()}
          palette={props.model.palette()}
          patient={props.model.patient}
          pacing={props.model.pacing}
          shocks={props.model.shockTimes}
          clock={props.clock}
          hidden={ecg12Open()}
          scheduler={monitoringFrames}
        />
        <Show when={previewing()}>
          <Ecg12PreviewTraces model={props.model} clock={props.clock} scheduler={previewFrames} />
        </Show>
      </Show>
      <Show
        when={ecg12Open()}
        fallback={<FrontLayer model={props.model} i18n={props.i18n} curves={curves()} />}
      >
        <Ecg12Front model={props.model} i18n={props.i18n} />
      </Show>
    </>
  );
};
