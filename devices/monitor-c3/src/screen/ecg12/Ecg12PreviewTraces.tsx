import { For, createMemo } from "solid-js";

import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import { ECG12_CELLS } from "./ecg12-layout.js";
import { createPreviewSampler } from "./ecg12-sampler.js";
import { createPreviewSource } from "./ecg12-source.js";
import { ecg12SweepConfigOf } from "./ecg12-sweep.js";

import type { ScreenModel } from "../screen-model.js";
import type { Component } from "solid-js";

/** Props of {@link Ecg12PreviewTraces}. */
export interface Ecg12PreviewTracesProps {
  readonly model: ScreenModel;
  /** The injected session clock; the frames draw for its time (C3-SCR-098). */
  readonly clock: Clock;
  /** Triggers the frames of the twelve canvases; they share one request per frame (C3-L12-012). */
  readonly scheduler: FrameScheduler;
}

/**
 * The twelve canvases of the preview (C3-L12-012, C3-L12-018, C3-L12-020): one SDK sweep per cell,
 * all from the same shared re-sample of the signal history, started at the opening or restart of
 * the preview and continued as an erase bar after 10 s. A new gain, low pass or restart gives the
 * canvases a new sweep; nothing else does, so the state texts changing leave the traces alone.
 */
export const Ecg12PreviewTraces: Component<Ecg12PreviewTracesProps> = (props) => {
  const source = createPreviewSource({
    history: () => props.model.ecg12Sources.history(),
    coveredFromMs: () => props.model.ecg12Sources.coveredFromMs(),
  });
  const previewStartMs = createMemo(() => props.model.ecg12().previewStartMs ?? 0);
  const gain = createMemo(() => props.model.ecg12().gain);
  const lowPassHz = createMemo(() => props.model.ecg12().lowPassHz);
  return (
    <For each={ECG12_CELLS}>
      {(cell) => {
        const config = createMemo(() =>
          ecg12SweepConfigOf(
            cell,
            {
              previewStartMs: previewStartMs(),
              gain: gain(),
              palette: props.model.palette(),
            },
            createPreviewSampler(source, cell.lead, lowPassHz()),
          ),
        );
        return <SweepCanvas config={config()} clock={props.clock} scheduler={props.scheduler} />;
      }}
    </For>
  );
};
