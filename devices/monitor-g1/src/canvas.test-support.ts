import type { FrameScheduler, SweepContext } from "@openresus/device-sdk/sweep";

/** A point of a path in the logical px of the canvas. */
export interface RecordedPoint {
  readonly x: number;
  readonly y: number;
}

/** One stroke of the sweep: the style it was drawn with and the points of its path. */
export interface RecordedStroke {
  readonly colour: string;
  readonly lineWidth: number;
  readonly dash: readonly number[];
  readonly lineJoin: CanvasLineJoin;
  readonly points: readonly RecordedPoint[];
}

/** A canvas context that remembers the strokes it was asked to draw (a test double for the sweep; jsdom has none). */
export class RecordingContext implements SweepContext {
  strokeStyle: string | CanvasGradient | CanvasPattern = "#000000";
  fillStyle: string | CanvasGradient | CanvasPattern = "#000000";
  lineWidth = 1;
  lineCap: CanvasLineCap = "butt";
  lineJoin: CanvasLineJoin = "miter";
  lineDashOffset = 0;
  /** The strokes in the order they were drawn. */
  readonly strokes: RecordedStroke[] = [];
  /** How many times the whole canvas or a part of it was cleared. */
  clears = 0;
  private dash: number[] = [];
  private path: RecordedPoint[] = [];

  save(): void {
    // The style is kept as it is: the sweep sets every style before it strokes.
  }

  restore(): void {
    // See save().
  }

  setTransform(): void {
    // The strokes are recorded as the sweep gives them, in logical px.
  }

  clearRect(): void {
    this.clears += 1;
  }

  setLineDash(segments: number[]): void {
    this.dash = [...segments];
  }

  beginPath(): void {
    this.path = [];
  }

  moveTo(x: number, y: number): void {
    this.path.push({ x, y });
  }

  lineTo(x: number, y: number): void {
    this.path.push({ x, y });
  }

  closePath(): void {
    // Closed paths are the fills of marker glyphs, which this device does not draw yet.
  }

  fill(): void {
    // Fills are marker glyphs, which this device does not draw yet.
  }

  stroke(): void {
    this.strokes.push({
      colour: typeof this.strokeStyle === "string" ? this.strokeStyle : "",
      lineWidth: this.lineWidth,
      dash: [...this.dash],
      lineJoin: this.lineJoin,
      points: [...this.path],
    });
  }
}

/** A canvas of the document and what was drawn on it. */
export interface RecordedCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly context: RecordingContext;
}

const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext");
const recorded: RecordedCanvas[] = [];

/**
 * Gives every canvas a {@link RecordingContext}. Call {@link restoreCanvas} afterwards.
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
