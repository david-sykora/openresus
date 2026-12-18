import type { FrameScheduler, SweepConfig } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import { createEcgPainter } from "./ecg-painter.js";
import { PaintedCanvas } from "./PaintedCanvas.js";

import type { Trace } from "../monitoring/ecg-trace.js";
import type { Component } from "solid-js";

/** Props of {@link EcgSweepCanvas}. */
export interface EcgSweepCanvasProps {
  /** The sweep channel; pass the same object while nothing changes (a new object redraws the whole sweep). */
  readonly config: SweepConfig;
  /** The history of the row, read at every frame (D3-ECG-027). */
  readonly trace: () => Trace;
  /** The injected clock; the time of every frame comes from it. */
  readonly clock: Clock;
  /** Frame trigger; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
  /** Device pixels per CSS px; the browser's by default. */
  readonly devicePixelRatio?: number;
}

/**
 * The canvas of an ECG row (D3-SCR-004, D3-ECG-027): the erase-bar sweep of the SDK with the dashed
 * line written from the write position on while the row has no valid signal. It sizes its backing
 * store as the SDK's `SweepCanvas` does and draws for the time of the injected clock.
 */
export const EcgSweepCanvas: Component<EcgSweepCanvasProps> = (props) => (
  <PaintedCanvas
    config={props.config}
    clock={props.clock}
    makePainter={(canvas, context) => {
      const painter = createEcgPainter(canvas, context);
      return (frame) => {
        painter.paint({ ...frame, trace: props.trace() });
      };
    }}
    {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
    {...(props.devicePixelRatio === undefined ? {} : { devicePixelRatio: props.devicePixelRatio })}
  />
);
