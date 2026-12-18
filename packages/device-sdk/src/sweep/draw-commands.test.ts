import { describe, expect, it } from "vitest";

import { drawSweepCommands } from "./draw-commands.js";
import { PixelSurface } from "./pixel-surface.test-support.js";

import type { SweepContext, SweepView } from "./draw-commands.js";
import type { SweepCommand } from "./sweep-types.js";

/** One call on the recording context. */
interface RecordedCall {
  readonly name: string;
  readonly args: readonly (number | string)[];
}

/** A context that records what is drawn; the stroke state is recorded with each `stroke`. */
class RecordingContext implements SweepContext {
  strokeStyle: string | CanvasGradient | CanvasPattern = "";
  fillStyle: string | CanvasGradient | CanvasPattern = "";
  lineWidth = 0;
  lineCap: CanvasLineCap = "butt";
  lineJoin: CanvasLineJoin = "miter";
  lineDashOffset = -1;
  readonly calls: RecordedCall[] = [];
  private dash: number[] = [];

  save(): void {
    this.record("save");
  }

  restore(): void {
    this.record("restore");
  }

  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.record("setTransform", a, b, c, d, e, f);
  }

  clearRect(x: number, y: number, width: number, height: number): void {
    this.record("clearRect", x, y, width, height);
  }

  setLineDash(segments: number[]): void {
    this.dash = [...segments];
    this.record("setLineDash", ...segments);
  }

  beginPath(): void {
    this.record("beginPath");
  }

  moveTo(x: number, y: number): void {
    this.record("moveTo", x, y);
  }

  lineTo(x: number, y: number): void {
    this.record("lineTo", x, y);
  }

  closePath(): void {
    this.record("closePath");
  }

  fill(): void {
    this.record("fill", typeof this.fillStyle === "string" ? this.fillStyle : "not a colour");
  }

  stroke(): void {
    this.record(
      "stroke",
      typeof this.strokeStyle === "string" ? this.strokeStyle : "not a colour",
      this.lineWidth,
      this.lineCap,
      this.lineJoin,
      this.dash.join("/"),
      this.lineDashOffset,
    );
  }

  names(): readonly string[] {
    return this.calls.map((call) => call.name);
  }

  of(name: string): readonly RecordedCall[] {
    return this.calls.filter((call) => call.name === name);
  }

  private record(name: string, ...args: (number | string)[]): void {
    this.calls.push({ name, args });
  }
}

const VIEW: SweepView = {
  rect: { x: 10, y: 20, width: 200, height: 60 },
  scaleX: 1.5,
  scaleY: 1.5,
};

function draw(commands: readonly SweepCommand[], view: SweepView = VIEW): RecordingContext {
  const context = new RecordingContext();
  drawSweepCommands(context, commands, view);
  return context;
}

describe("drawing commands", () => {
  it("draws in logical px through the context transform, which maps the rectangle onto the backing store", () => {
    const context = draw([
      {
        kind: "polyline",
        points: [
          { x: 10, y: 50 },
          { x: 10.2, y: 49 },
        ],
        lineWidth: 2,
        colour: "#00ff00",
      },
    ]);
    expect(context.calls[0]).toEqual({ name: "save", args: [] });
    expect(context.calls[1]).toEqual({ name: "setTransform", args: [1.5, 0, 0, 1.5, -15, -30] });
    expect(context.of("moveTo")).toEqual([{ name: "moveTo", args: [10, 50] }]);
    expect(context.of("lineTo")).toEqual([{ name: "lineTo", args: [10.2, 49] }]);
    expect(context.calls.at(-1)).toEqual({ name: "restore", args: [] });
  });

  it("strokes every segment on its own with round caps in the colour and width of the command", () => {
    const context = draw([
      {
        kind: "polyline",
        points: [
          { x: 10, y: 50 },
          { x: 11, y: 49 },
          { x: 12, y: 51 },
        ],
        lineWidth: 2,
        colour: "#00ff00",
      },
    ]);
    expect(context.of("stroke")).toEqual([
      { name: "stroke", args: ["#00ff00", 2, "round", "round", "", -1] },
      { name: "stroke", args: ["#00ff00", 2, "round", "round", "", -1] },
    ]);
    expect(context.of("beginPath")).toHaveLength(2);
    expect(context.of("moveTo")).toEqual([
      { name: "moveTo", args: [10, 50] },
      { name: "moveTo", args: [11, 49] },
    ]);
  });

  it("strokes nothing for a run of a single point", () => {
    const context = draw([
      { kind: "polyline", points: [{ x: 10, y: 50 }], lineWidth: 2, colour: "#00ff00" },
    ]);
    expect(context.of("stroke")).toEqual([]);
  });

  it("clears whole backing pixels: the edges are rounded and the transform is the identity while clearing", () => {
    const context = draw([{ kind: "erase", x: 13.3, y: 20, width: 2, height: 60 }]);
    // Columns 3.3..5.3 px from the left edge are 4.95..7.95 backing px, so pixels 5 to 8.
    expect(context.of("clearRect")).toEqual([{ name: "clearRect", args: [5, 0, 3, 90] }]);
    const names = context.names();
    const clear = names.indexOf("clearRect");
    expect(context.calls[clear - 1]).toEqual({
      name: "setTransform",
      args: [1, 0, 0, 1, 0, 0],
    });
    expect(context.calls[clear + 1]).toEqual({
      name: "setTransform",
      args: [1.5, 0, 0, 1.5, -15, -30],
    });
  });

  it("clears neighbouring rectangles edge to edge, leaving no gap and no overlap", () => {
    const context = draw([
      { kind: "erase", x: 13.3, y: 20, width: 2.45, height: 60 },
      { kind: "erase", x: 15.75, y: 20, width: 3.1, height: 60 },
    ]);
    const [first, second] = context.of("clearRect");
    const firstRight = Number(first?.args[0]) + Number(first?.args[2]);
    expect(firstRight).toBe(Number(second?.args[0]));
  });

  it("strokes a dashed baseline with the dash pattern of the command and resets the pattern after", () => {
    const context = draw([
      {
        kind: "dashedLine",
        x1: 10,
        x2: 210,
        y: 50,
        dash: { dashPx: 13, gapPx: 13 },
        lineWidth: 1,
        colour: "#b0b0b0",
      },
    ]);
    expect(context.of("stroke")).toEqual([
      { name: "stroke", args: ["#b0b0b0", 1, "butt", "miter", "13/13", 0] },
    ]);
    expect(context.of("setLineDash").map((call) => call.args)).toEqual([[13, 13], []]);
    expect(context.of("moveTo")).toEqual([{ name: "moveTo", args: [10, 50] }]);
    expect(context.of("lineTo")).toEqual([{ name: "lineTo", args: [210, 50] }]);
  });

  it("leaves the context state as it found it", () => {
    const context = draw([{ kind: "erase", x: 10, y: 20, width: 200, height: 60 }]);
    expect(context.names().filter((name) => name === "save")).toHaveLength(1);
    expect(context.names().filter((name) => name === "restore")).toHaveLength(1);
  });

  it("draws a 2 px trace with round caps onto the backing pixels", () => {
    const surface = new PixelSurface(200, 60);
    drawSweepCommands(
      surface,
      [
        { kind: "erase", x: 0, y: 0, width: 200, height: 60 },
        {
          kind: "polyline",
          points: [
            { x: 5, y: 10 },
            { x: 25, y: 10 },
          ],
          lineWidth: 2,
          colour: "#fff",
        },
      ],
      { rect: { x: 0, y: 0, width: 200, height: 60 }, scaleX: 1, scaleY: 1 },
    );
    const rows = surface.rows();
    expect(rows[9]?.slice(4, 26)).toBe("#".repeat(22));
    expect(rows[11]).not.toContain("#");
    expect(rows[9]?.[3]).toBe(".");
    expect(rows[9]?.[26]).toBe(".");
  });

  it("fills a polygon once, in the colour of the command, through the context transform", () => {
    const context = draw([
      {
        kind: "fill",
        points: [
          { x: 100, y: 40 },
          { x: 106, y: 40 },
          { x: 103, y: 44 },
        ],
        colour: "#00ff00",
      },
    ]);
    expect(context.names()).toEqual([
      "save",
      "setTransform",
      "beginPath",
      "moveTo",
      "lineTo",
      "lineTo",
      "closePath",
      "fill",
      "restore",
    ]);
    expect(context.of("moveTo")).toEqual([{ name: "moveTo", args: [100, 40] }]);
    expect(context.of("lineTo")).toEqual([
      { name: "lineTo", args: [106, 40] },
      { name: "lineTo", args: [103, 44] },
    ]);
    expect(context.of("fill")).toEqual([{ name: "fill", args: ["#00ff00"] }]);
  });

  it("draws nothing for a fill without points", () => {
    expect(draw([{ kind: "fill", points: [], colour: "#00ff00" }]).of("fill")).toEqual([]);
  });

  it("clips a filled polygon at the edges of the canvas instead of wrapping it", () => {
    const surface = new PixelSurface(20, 10);
    drawSweepCommands(
      surface,
      [
        {
          kind: "fill",
          points: [
            { x: -3, y: 2 },
            { x: 5, y: 2 },
            { x: 5, y: 4 },
            { x: -3, y: 4 },
          ],
          colour: "#fff",
        },
        {
          kind: "fill",
          points: [
            { x: 17, y: 6 },
            { x: 25, y: 6 },
            { x: 25, y: 7 },
            { x: 17, y: 7 },
          ],
          colour: "#fff",
        },
      ],
      { rect: { x: 0, y: 0, width: 20, height: 10 }, scaleX: 1, scaleY: 1 },
    );
    const rows = surface.rows();
    expect(rows[2]).toBe("#####...............");
    expect(rows[3]).toBe("#####...............");
    expect(rows[6]).toBe(".................###");
  });

  it("cuts a fill at fromX, rounded to a whole backing px like the end of an erase", () => {
    const surface = new PixelSurface(30, 10);
    const box = [
      { x: 0, y: 2 },
      { x: 20, y: 2 },
      { x: 20, y: 4 },
      { x: 0, y: 4 },
    ];
    drawSweepCommands(
      surface,
      [
        { kind: "fill", points: box, colour: "#fff", fromX: 8.4 },
        { kind: "erase", x: 0, y: 5, width: 8.4, height: 5 },
        { kind: "fill", points: box.map((p) => ({ x: p.x, y: p.y + 5 })), colour: "#fff" },
      ],
      { rect: { x: 0, y: 0, width: 20, height: 10 }, scaleX: 1.5, scaleY: 1 },
    );
    const rows = surface.rows();
    // 8.4 logical px is 12.6 backing px, so the cut is at 13: columns 13..29 are painted.
    expect(rows[2]).toBe(".".repeat(13) + "#".repeat(17));
    // The erase of the same edge ends at the same column.
    expect(rows[7]?.indexOf("#")).toBe(0);
    expect(rows[3]).toBe(rows[2]);
  });

  it("paints nothing for a fill that is cut away completely", () => {
    const context = draw([
      {
        kind: "fill",
        points: [
          { x: 10, y: 20 },
          { x: 12, y: 20 },
          { x: 12, y: 22 },
        ],
        colour: "#fff",
        fromX: 50,
      },
    ]);
    expect(context.of("fill")).toEqual([]);
  });
});
