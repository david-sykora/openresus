import { onCleanup } from "solid-js";

import { StageError, useFixedStage, useSubStage } from "@openresus/device-sdk/stage";
import { SweepError, createBrowserFrameScheduler } from "@openresus/device-sdk/sweep";
import type {
  BackingFactors,
  FrameScheduler,
  SweepConfig,
  SweepContext,
} from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import styles from "./Screen.module.css";

import type { Component, JSX } from "solid-js";

/** What one frame of a sweep canvas is painted from. */
export interface FrameInputs {
  /** The sweep channel; a different object starts a full redraw. */
  readonly config: SweepConfig;
  /** The scale factors that decide the backing store size. */
  readonly factors: BackingFactors;
  /** Current time from the injected clock, in ms. */
  readonly nowMs: number;
}

/** Paints one frame. */
export type FramePainter = (frame: FrameInputs) => void;

/** Props of {@link PaintedCanvas}. */
export interface PaintedCanvasProps {
  /** The sweep channel; pass the same object while nothing changes (a new object redraws the whole sweep). */
  readonly config: SweepConfig;
  /** Makes the painter of the canvas, once, when the canvas is there. */
  readonly makePainter: (canvas: HTMLCanvasElement, context: SweepContext) => FramePainter;
  /** The injected clock; the time of every frame comes from it. */
  readonly clock: Clock;
  /** Frame trigger; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
  /** Device pixels per CSS px; the browser's by default. */
  readonly devicePixelRatio?: number;
}

/** The scales of the stage and the sub-stage a canvas is in. */
interface StageScales {
  readonly stage: () => number;
  readonly subStage: () => number;
}

/** The scale a stage hook gives; 1 outside its stage, as the SDK's `SweepCanvas` has it. */
function scaleOf(hook: () => () => number): () => number {
  try {
    return hook();
  } catch (error) {
    if (error instanceof StageError) {
      // Rendered outside this stage (a component test): the backing store is the logical size.
      return () => 1;
    }
    throw error;
  }
}

/** The scales of the nearest fixed stage and sub-stage, each read on its own like the SDK does. */
function stageScales(): StageScales {
  return {
    stage: scaleOf(() => {
      const fixed = useFixedStage();
      return () => fixed.transform().scale;
    }),
    subStage: scaleOf(() => {
      const sub = useSubStage();
      return () => sub.scale();
    }),
  };
}

/**
 * A canvas that a painter of the device paints at every frame (D3-SCR-004): it sizes its backing
 * store as the SDK's `SweepCanvas` does and draws for the time of the injected clock. The painter
 * decides what a frame draws: the ECG rows write their dashed line, the capnogram row can fill.
 */
export const PaintedCanvas: Component<PaintedCanvasProps> = (props) => {
  const scales = stageScales();
  const readFactors = (): BackingFactors => ({
    stageScale: scales.stage(),
    subStageScale: scales.subStage(),
    devicePixelRatio: props.devicePixelRatio ?? window.devicePixelRatio,
  });
  const start = (canvas: HTMLCanvasElement): void => {
    const context = canvas.getContext("2d");
    if (context === null) {
      throw new SweepError("CONTEXT_UNAVAILABLE", "The browser gave no 2D context for the canvas");
    }
    const paint = props.makePainter(canvas, context);
    const scheduler = props.scheduler ?? createBrowserFrameScheduler();
    const frame = (): void => {
      paint({ config: props.config, factors: readFactors(), nowMs: props.clock.now() });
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
