import { onCleanup, useContext } from "solid-js";

import type { Clock } from "@openresus/kernel";

import { FixedStageContext, SubStageContext } from "../stage/stage-context.js";
import { createBrowserFrameScheduler } from "./frame-scheduler.js";
import { SweepError } from "./sweep-error.js";
import { createSweepPainter } from "./sweep-painter.js";
import styles from "./SweepCanvas.module.css";

import type { BackingFactors } from "./backing-size.js";
import type { FrameScheduler } from "./frame-scheduler.js";
import type { SweepConfig } from "./sweep-types.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link SweepCanvas}. */
export interface SweepCanvasProps {
  /**
   * The sweep channel. Its `rect` places the canvas in the surrounding surface
   * (px). Pass the same object while nothing changes; a new object makes the
   * canvas redraw the whole sweep.
   */
  readonly config: SweepConfig;
  /** The injected clock; the time of every frame comes from it. */
  readonly clock: Clock;
  /** Device pixels per CSS px. Defaults to the browser's value, read on every frame. */
  readonly devicePixelRatio?: number;
  /** Frame trigger; defaults to `requestAnimationFrame`. */
  readonly scheduler?: FrameScheduler;
}

/**
 * Draws an erase-bar sweep waveform on a canvas at a physical speed.
 *
 * The backing store is the logical size x the stage scale (nearest
 * `FixedStage`) x the sub-stage scale (nearest `SubStage`) x the device pixel
 * ratio, and is recreated when any of them changes; without a stage or
 * sub-stage the factor is 1. Drawing is in logical px through the context
 * transform. A frame is triggered by the scheduler (`requestAnimationFrame`
 * by default) and draws for the time of the injected clock.
 *
 * @throws SweepError `CONTEXT_UNAVAILABLE` when the browser gives no 2D context.
 */
export const SweepCanvas: Component<SweepCanvasProps> = (props) => {
  const fixedStage = useContext(FixedStageContext);
  const subStage = useContext(SubStageContext);

  const readFactors = (): BackingFactors => ({
    stageScale: fixedStage?.transform().scale ?? 1,
    subStageScale: subStage?.scale() ?? 1,
    devicePixelRatio: props.devicePixelRatio ?? window.devicePixelRatio,
  });

  const start = (canvas: HTMLCanvasElement): void => {
    const context = canvas.getContext("2d");
    if (context === null) {
      throw new SweepError("CONTEXT_UNAVAILABLE", "The browser gave no 2D context for the canvas");
    }
    const painter = createSweepPainter(canvas, context);
    const scheduler = props.scheduler ?? createBrowserFrameScheduler();
    const frame = (): void => {
      painter.paint({ config: props.config, factors: readFactors(), nowMs: props.clock.now() });
    };
    let handle = 0;
    const tick = (): void => {
      frame();
      handle = scheduler.request(tick);
    };
    tick();
    onCleanup(() => {
      scheduler.cancel(handle);
    });
  };

  const canvasStyle = (): JSX.CSSProperties => ({
    left: `${String(props.config.rect.x)}px`,
    top: `${String(props.config.rect.y)}px`,
    width: `${String(props.config.rect.width)}px`,
    height: `${String(props.config.rect.height)}px`,
  });

  return (
    <canvas
      ref={(element: HTMLCanvasElement) => {
        start(element);
      }}
      class={styles["canvas"]}
      style={canvasStyle()}
      aria-hidden="true"
      data-testid="sweep-canvas"
    />
  );
};
