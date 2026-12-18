import type { SweepContext } from "@openresus/device-sdk/sweep";

/** A point in screen px. */
interface Point {
  readonly x: number;
  readonly y: number;
}

/** A stroked segment, in the coordinates the sweep draws in (screen px). */
export interface RecordedStroke {
  readonly colour: string;
  readonly lineWidth: number;
  /** The dash pattern in force; empty for a solid line. */
  readonly dash: readonly number[];
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** A filled polygon (a sweep marker), in the coordinates the sweep draws in (screen px). */
export interface RecordedFill {
  readonly colour: string;
  readonly points: readonly Point[];
}

/** A canvas context that remembers what was drawn (test double for `SweepCanvas`). */
export class RecordingContext implements SweepContext {
  strokeStyle: string | CanvasGradient | CanvasPattern = "#000000";
  fillStyle: string | CanvasGradient | CanvasPattern = "#000000";
  lineWidth = 1;
  lineCap: CanvasLineCap = "butt";
  lineJoin: CanvasLineJoin = "miter";
  lineDashOffset = 0;
  readonly strokes: RecordedStroke[] = [];
  readonly clears: number[][] = [];
  readonly fills: RecordedFill[] = [];
  private dash: number[] = [];
  private outline: Point[] = [];
  private from: Point | undefined;
  private to: Point | undefined;

  save(): void {
    // The state is kept as it is: the sweep sets every style before it strokes.
  }

  restore(): void {
    // See save().
  }

  setTransform(): void {
    // Strokes are recorded as the sweep gives them, in logical px.
  }

  clearRect(x: number, y: number, width: number, height: number): void {
    this.clears.push([x, y, width, height]);
  }

  setLineDash(segments: number[]): void {
    this.dash = [...segments];
  }

  beginPath(): void {
    this.from = undefined;
    this.to = undefined;
    this.outline = [];
  }

  moveTo(x: number, y: number): void {
    this.from = { x, y };
    this.outline = [{ x, y }];
  }

  lineTo(x: number, y: number): void {
    this.to = { x, y };
    this.outline.push({ x, y });
  }

  closePath(): void {
    // The outline of a fill is closed by fill() itself; nothing else uses closed paths.
  }

  fill(): void {
    this.fills.push({
      colour: typeof this.fillStyle === "string" ? this.fillStyle : "",
      points: [...this.outline],
    });
  }

  stroke(): void {
    if (this.from === undefined || this.to === undefined) {
      return;
    }
    this.strokes.push({
      colour: typeof this.strokeStyle === "string" ? this.strokeStyle : "",
      lineWidth: this.lineWidth,
      dash: [...this.dash],
      x1: this.from.x,
      y1: this.from.y,
      x2: this.to.x,
      y2: this.to.y,
    });
  }

  /** Forgets what was drawn so far. */
  forget(): void {
    this.strokes.length = 0;
    this.clears.length = 0;
    this.fills.length = 0;
  }

  /** The strokes with a dash pattern: the dashed baselines. */
  dashed(): readonly RecordedStroke[] {
    return this.strokes.filter((stroke) => stroke.dash.length > 0);
  }

  /** The solid strokes: the trace. */
  traced(): readonly RecordedStroke[] {
    return this.strokes.filter((stroke) => stroke.dash.length === 0);
  }
}

/** A canvas of the document and what it drew. */
export interface RecordedCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly context: RecordingContext;
}

const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext");
let recorded: RecordedCanvas[] = [];

/**
 * Gives every canvas a {@link RecordingContext}. Call {@link restoreCanvas} afterwards.
 *
 * @returns The canvases that asked for a context, in order; the list is filled as canvases are made.
 */
export function installRecordingCanvas(): readonly RecordedCanvas[] {
  recorded = [];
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

/**
 * The recorded canvas of the channel whose top is at a screen y.
 *
 * @param canvases - The list {@link installRecordingCanvas} gave.
 * @param top - The y of the channel in screen px (17, 165 or 285).
 * @returns The last canvas made for that place, or `undefined`.
 */
export function canvasAtTop(
  canvases: readonly RecordedCanvas[],
  top: number,
): RecordedCanvas | undefined {
  return canvases.findLast((entry) => entry.canvas.style.top === `${String(top)}px`);
}
