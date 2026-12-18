import type { FrameScheduler, SweepConfig } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import { createFillPainter } from "./fill-painter.js";
import { PaintedCanvas } from "./PaintedCanvas.js";

import type { Component } from "solid-js";

/** Props of {@link FillSweepCanvas}. */
export interface FillSweepCanvasProps {
  /** The sweep channel; pass the same object while nothing changes (a new object redraws the whole sweep). */
  readonly config: SweepConfig;
  /** The injected clock; the time of every frame comes from it. */
  readonly clock: Clock;
  /** Frame trigger; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
  /** Device pixels per CSS px; the browser's by default. */
  readonly devicePixelRatio?: number;
}

/** The canvas of a capnogram row with `Wave Type` `Fill` (D3-CO2-009): the erase-bar sweep with the area under the trace filled in the CO2 colour. */
export const FillSweepCanvas: Component<FillSweepCanvasProps> = (props) => (
  <PaintedCanvas
    config={props.config}
    clock={props.clock}
    makePainter={createFillPainter}
    {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
    {...(props.devicePixelRatio === undefined ? {} : { devicePixelRatio: props.devicePixelRatio })}
  />
);
