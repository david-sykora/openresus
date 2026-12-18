import type { SweepContext } from "./draw-commands.js";

/** How close (in backing px) a pixel centre may be to a polygon edge to count as on it. */
const EDGE_TOLERANCE = 1e-9;

/** A line segment in backing px. */
interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** A point in px. */
interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where a point lies relative to a segment. */
interface Projection {
  /** Distance to the closest point of the segment. */
  readonly distance: number;
  /** Position of the closest point on the infinite line, 0 at the start and 1 at the end. */
  readonly along: number;
}

/** The drawing state `save` and `restore` keep. */
interface SurfaceState {
  readonly scaleX: number;
  readonly scaleY: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly dash: readonly number[];
}

/** Whether a point is inside the closed shape the segments outline (even-odd rule; the sweep only fills simple polygons). */
function isInside(segments: readonly Segment[], px: number, py: number): boolean {
  let inside = false;
  for (const segment of segments) {
    if (segment.y1 <= py !== segment.y2 <= py) {
      const crossingX =
        segment.x1 + ((py - segment.y1) * (segment.x2 - segment.x1)) / (segment.y2 - segment.y1);
      // A centre on an edge counts as outside, whatever float noise a clipped copy of the edge has.
      if (px < crossingX - EDGE_TOLERANCE) {
        inside = !inside;
      }
    }
  }
  return inside;
}

/** Distance of a point from a segment, and where along the segment (0..1) its closest point lies. */
function project(segment: Segment, px: number, py: number): Projection {
  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  const lengthSquared = dx * dx + dy * dy;
  const raw =
    lengthSquared === 0 ? 0 : ((px - segment.x1) * dx + (py - segment.y1) * dy) / lengthSquared;
  const along = Math.min(Math.max(raw, 0), 1);
  return {
    distance: Math.hypot(px - (segment.x1 + along * dx), py - (segment.y1 + along * dy)),
    along: raw,
  };
}

/**
 * A tiny software canvas for tests: a grid of backing pixels that is either
 * set or clear. It implements the part of the 2D context the sweep uses
 * (scale and translate transforms, `clearRect`, round and butt capped strokes,
 * dash patterns, filled polygons) without anti-aliasing: a pixel is set when
 * its centre lies inside the stroke or the polygon. Two surfaces that were drawn the same way, whatever the
 * order of equal-looking strokes, have equal `rows()`.
 */
export class PixelSurface implements SweepContext {
  strokeStyle: string | CanvasGradient | CanvasPattern = "#000000";
  fillStyle: string | CanvasGradient | CanvasPattern = "#000000";
  lineWidth = 1;
  lineCap: CanvasLineCap = "butt";
  lineJoin: CanvasLineJoin = "miter";
  lineDashOffset = 0;

  readonly width: number;
  readonly height: number;
  private readonly pixels: Uint8Array;
  private readonly palette: string[] = [];
  private state: SurfaceState = { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0, dash: [] };
  private readonly saved: SurfaceState[] = [];
  private path: Segment[] = [];
  private cursor: Point | undefined;
  private subpathStart: Point | undefined;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height);
  }

  save(): void {
    this.saved.push(this.state);
  }

  restore(): void {
    this.state = this.saved.pop() ?? this.state;
  }

  setTransform(a: number, _b: number, _c: number, d: number, e: number, f: number): void {
    this.state = { ...this.state, scaleX: a, scaleY: d, offsetX: e, offsetY: f };
  }

  setLineDash(segments: number[]): void {
    this.state = { ...this.state, dash: [...segments] };
  }

  beginPath(): void {
    this.path = [];
    this.cursor = undefined;
    this.subpathStart = undefined;
  }

  moveTo(x: number, y: number): void {
    this.cursor = this.toDevice(x, y);
    this.subpathStart = this.cursor;
  }

  lineTo(x: number, y: number): void {
    const to = this.toDevice(x, y);
    const from = this.cursor ?? to;
    this.path.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y });
    this.cursor = to;
  }

  closePath(): void {
    const from = this.cursor;
    const to = this.subpathStart;
    if (from !== undefined && to !== undefined) {
      this.path.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y });
      this.cursor = to;
    }
  }

  fill(): void {
    const xs = this.path.flatMap((segment) => [segment.x1, segment.x2]);
    const ys = this.path.flatMap((segment) => [segment.y1, segment.y2]);
    if (xs.length === 0) {
      return;
    }
    this.forEachCentreIn(
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys),
      (index) => {
        if (isInside(this.path, (index % this.width) + 0.5, Math.floor(index / this.width) + 0.5)) {
          this.pixels.fill(this.paletteIndexOf(this.fillStyle), index, index + 1);
        }
      },
    );
  }

  stroke(): void {
    const radius = (this.lineWidth * this.state.scaleX) / 2;
    for (const segment of this.path) {
      this.strokeSegment(segment, radius);
    }
  }

  clearRect(x: number, y: number, width: number, height: number): void {
    const from = this.toDevice(x, y);
    const to = this.toDevice(x + width, y + height);
    this.forEachCentreIn(from.x, from.y, to.x, to.y, (index) => {
      this.pixels.fill(0, index, index + 1);
    });
  }

  /** The surface as text, one string per pixel row: `#` is set, `.` is clear. */
  rows(): readonly string[] {
    const rows: string[] = [];
    for (let y = 0; y < this.height; y += 1) {
      const row = this.pixels.subarray(y * this.width, (y + 1) * this.width);
      rows.push(Array.from(row, (value) => (value === 0 ? "." : "#")).join(""));
    }
    return rows;
  }

  /**
   * The surface as text like `rows()`, but a set pixel is the number of its
   * colour among the colours on the surface, sorted by name (so two surfaces
   * that look the same give the same text whatever order they were drawn in).
   */
  colourRows(): readonly string[] {
    const used = [...new Set(this.pixels)].filter((value) => value !== 0);
    const names = used.map((value) => this.palette[value - 1] ?? "").sort();
    const rows: string[] = [];
    for (let y = 0; y < this.height; y += 1) {
      const row = this.pixels.subarray(y * this.width, (y + 1) * this.width);
      rows.push(
        Array.from(row, (value) =>
          value === 0 ? "." : String(names.indexOf(this.palette[value - 1] ?? "") + 1),
        ).join(""),
      );
    }
    return rows;
  }

  /** Number of set pixels. */
  count(): number {
    return this.pixels.reduce((sum, value) => sum + (value === 0 ? 0 : 1), 0);
  }

  /** Number (from 1) of a colour in the palette of this surface; a style that is not a colour counts as one colour. */
  private paletteIndexOf(style: string | CanvasGradient | CanvasPattern): number {
    const name = typeof style === "string" ? style : "not a colour";
    const known = this.palette.indexOf(name);
    if (known >= 0) {
      return known + 1;
    }
    this.palette.push(name);
    return this.palette.length;
  }

  private toDevice(x: number, y: number): Point {
    return {
      x: x * this.state.scaleX + this.state.offsetX,
      y: y * this.state.scaleY + this.state.offsetY,
    };
  }

  private forEachCentreIn(
    left: number,
    top: number,
    right: number,
    bottom: number,
    visit: (index: number) => void,
  ): void {
    const minX = Math.max(0, Math.floor(left));
    const maxX = Math.min(this.width - 1, Math.ceil(right));
    const minY = Math.max(0, Math.floor(top));
    const maxY = Math.min(this.height - 1, Math.ceil(bottom));
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        if (x + 0.5 >= left && x + 0.5 < right && y + 0.5 >= top && y + 0.5 < bottom) {
          visit(y * this.width + x);
        }
      }
    }
  }

  private strokeSegment(segment: Segment, radius: number): void {
    const length = Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1);
    const [dash, gap] = this.state.dash;
    const period = dash === undefined || gap === undefined ? 0 : (dash + gap) * this.state.scaleX;
    const dashLength = (dash ?? 0) * this.state.scaleX;
    const minX = Math.min(segment.x1, segment.x2) - radius;
    const maxX = Math.max(segment.x1, segment.x2) + radius;
    const minY = Math.min(segment.y1, segment.y2) - radius;
    const maxY = Math.max(segment.y1, segment.y2) + radius;
    this.forEachCentreIn(minX, minY, maxX, maxY, (index) => {
      const px = (index % this.width) + 0.5;
      const py = Math.floor(index / this.width) + 0.5;
      const { distance, along } = project(segment, px, py);
      const reach =
        this.lineCap === "round"
          ? distance <= radius
          : distance <= radius && along >= 0 && along <= 1;
      const onDash = period === 0 || (along * length + this.lineDashOffset) % period < dashLength;
      if (reach && onDash) {
        this.pixels.fill(this.paletteIndexOf(this.strokeStyle), index, index + 1);
      }
    });
  }
}
