import type { FrameScheduler, SweepContext } from "@openresus/device-sdk/sweep";

/** A canvas context that remembers the dashed lines it was asked to draw (test double for the sweep). */
export class RecordingContext implements SweepContext {
  strokeStyle: string | CanvasGradient | CanvasPattern = "#000000";
  fillStyle: string | CanvasGradient | CanvasPattern = "#000000";
  lineWidth = 1;
  lineCap: CanvasLineCap = "butt";
  lineJoin: CanvasLineJoin = "miter";
  lineDashOffset = 0;
  /** The dash patterns of the strokes, in order. */
  readonly dashes: (readonly number[])[] = [];
  /** The fill colour of each area that was filled, in order (the capnogram of `Wave Type` `Fill`, D3-CO2-009). */
  readonly fillColours: string[] = [];
  readonly strokeColours: string[] = [];
  private dash: number[] = [];

  save(): void {
    // The state is kept as it is: the sweep sets every style before it strokes.
  }

  restore(): void {
    // See save().
  }

  setTransform(): void {
    // The strokes are recorded as the sweep gives them, in logical px.
  }

  clearRect(): void {
    // Nothing to remember.
  }

  setLineDash(segments: number[]): void {
    this.dash = [...segments];
  }

  beginPath(): void {
    // Paths are not recorded.
  }

  moveTo(): void {
    // Paths are not recorded.
  }

  lineTo(): void {
    // Paths are not recorded.
  }

  closePath(): void {
    // Paths are not recorded.
  }

  fill(): void {
    this.fillColours.push(typeof this.fillStyle === "string" ? this.fillStyle : "");
  }

  stroke(): void {
    this.dashes.push([...this.dash]);
    this.strokeColours.push(typeof this.strokeStyle === "string" ? this.strokeStyle : "");
  }
}

/** A canvas of the document and what it drew. */
export interface RecordedCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly context: RecordingContext;
}

const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext");
const recorded: RecordedCanvas[] = [];

/**
 * Gives every canvas a {@link RecordingContext}; jsdom has none. Call {@link restoreCanvas}
 * afterwards.
 *
 * @returns The canvases that asked for a context, in order; the list fills as they are made.
 */
export function installCanvasStub(): readonly RecordedCanvas[] {
  recorded.length = 0;
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    writable: true,
    value: function getContext(this: HTMLCanvasElement): RecordingContext {
      const context = new RecordingContext();
      recorded.push({ canvas: this, context });
      return context;
    },
  });
  return recorded;
}

/** Puts the original `getContext` back. */
export function restoreCanvas(): void {
  if (original === undefined) {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, "getContext");
  } else {
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", original);
  }
}

/** A frame trigger that a test fires by hand, so that no animation frame runs on its own. */
export class ManualScheduler implements FrameScheduler {
  private readonly callbacks = new Map<number, () => void>();
  private next = 1;

  request(callback: () => void): number {
    this.callbacks.set(this.next, callback);
    this.next += 1;
    return this.next - 1;
  }

  cancel(handle: number): void {
    this.callbacks.delete(handle);
  }

  /** Runs the frames that were requested and not yet run. */
  fire(): void {
    const pending = [...this.callbacks.values()];
    this.callbacks.clear();
    for (const callback of pending) {
      callback();
    }
  }
}

/**
 * The canvases that asked for a context since {@link installCanvasStub}, in order.
 *
 * @returns The recorded canvases.
 */
export function recordedCanvases(): readonly RecordedCanvas[] {
  return recorded;
}
