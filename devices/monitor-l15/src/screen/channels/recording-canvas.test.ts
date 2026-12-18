import { afterEach, describe, expect, it } from "vitest";

import { drawSweepCommands } from "@openresus/device-sdk/sweep";
import type { SweepView } from "@openresus/device-sdk/sweep";

import {
  RecordingContext,
  canvasAtTop,
  installRecordingCanvas,
  restoreCanvas,
} from "./recording-canvas.test-support.js";

const VIEW: SweepView = { rect: { x: 0, y: 0, width: 100, height: 50 }, scaleX: 1, scaleY: 1 };

describe("recording canvas", () => {
  afterEach(() => {
    restoreCanvas();
  });

  it("records a filled polygon with its colour and points", () => {
    const context = new RecordingContext();
    drawSweepCommands(
      context,
      [
        {
          kind: "fill",
          points: [
            { x: 10, y: 5 },
            { x: 16, y: 5 },
            { x: 13, y: 9 },
          ],
          colour: "#00ff00",
        },
      ],
      VIEW,
    );
    expect(context.fills).toEqual([
      {
        colour: "#00ff00",
        points: [
          { x: 10, y: 5 },
          { x: 16, y: 5 },
          { x: 13, y: 9 },
        ],
      },
    ]);
    expect(context.strokes).toEqual([]);
  });

  it("records the outline of each fill on its own", () => {
    const context = new RecordingContext();
    const triangle = [
      { x: 1, y: 1 },
      { x: 3, y: 1 },
      { x: 2, y: 3 },
    ];
    drawSweepCommands(
      context,
      [
        { kind: "fill", points: triangle, colour: "#fff" },
        { kind: "fill", points: triangle, colour: "#000" },
      ],
      VIEW,
    );
    expect(context.fills.map((fill) => fill.points.length)).toEqual([3, 3]);
    expect(context.fills.map((fill) => fill.colour)).toEqual(["#fff", "#000"]);
  });

  it("records strokes, dashes and clears", () => {
    const context = new RecordingContext();
    drawSweepCommands(
      context,
      [
        { kind: "erase", x: 0, y: 0, width: 100, height: 50 },
        {
          kind: "polyline",
          points: [
            { x: 0, y: 10 },
            { x: 4, y: 12 },
          ],
          lineWidth: 2,
          colour: "#00ff00",
        },
        {
          kind: "dashedLine",
          x1: 0,
          x2: 100,
          y: 25,
          dash: { dashPx: 13, gapPx: 13 },
          lineWidth: 1,
          colour: "#b0b0b0",
        },
      ],
      VIEW,
    );
    expect(context.clears).toEqual([[0, 0, 100, 50]]);
    expect(context.traced()).toHaveLength(1);
    expect(context.dashed()).toHaveLength(1);
    expect(context.fills).toEqual([]);
  });

  it("forgets fills together with strokes and clears", () => {
    const context = new RecordingContext();
    drawSweepCommands(
      context,
      [
        { kind: "erase", x: 0, y: 0, width: 10, height: 10 },
        { kind: "fill", points: [{ x: 1, y: 1 }], colour: "#fff" },
      ],
      VIEW,
    );
    context.forget();
    expect(context.fills).toEqual([]);
    expect(context.clears).toEqual([]);
    expect(context.strokes).toEqual([]);
  });

  it("gives every canvas a recording context and finds a canvas by its top", () => {
    const canvases = installRecordingCanvas();
    const canvas = document.createElement("canvas");
    canvas.style.top = "17px";
    const context = canvas.getContext("2d");
    expect(context).toBeInstanceOf(RecordingContext);
    expect(canvasAtTop(canvases, 17)?.canvas).toBe(canvas);
    expect(canvasAtTop(canvases, 165)).toBeUndefined();
  });
});
