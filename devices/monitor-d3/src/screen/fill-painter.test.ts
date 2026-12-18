import { describe, expect, it } from "vitest";

import type { PolylineCommand, SweepCommand, SweepConfig } from "@openresus/device-sdk/sweep";

import { withFill } from "./fill-painter.js";
import { boxOf } from "./layout.js";
import { sweepConfigOf } from "./sweep.js";

/** The sweep of a CO2 row: x 12..524 from y 306, 119 px high. */
const CONFIG: SweepConfig = sweepConfigOf({
  box: boxOf(0, 306, 533, 424),
  kind: "co2",
  speedMmPerS: 6.25,
  originMs: 0,
  colour: "#00ffff",
});

/** A run of the trace. */
function run(...points: readonly (readonly [number, number])[]): PolylineCommand {
  return {
    kind: "polyline",
    points: points.map(([x, y]) => ({ x, y })),
    lineWidth: 2,
    colour: "#00ffff",
  };
}

describe("MonitorD3 filled capnogram", () => {
  it("D3-CO2-009 OQ-2434 the area under a run is a polygon down to the zero line of the row, in the colour of the trace, drawn before the trace", () => {
    const trace = run([20, 400], [22, 380], [24, 370]);
    const commands = withFill([trace], CONFIG, 1);
    expect(commands).toHaveLength(2);
    expect(commands[1]).toBe(trace);
    expect(commands[0]).toEqual({
      kind: "fill",
      points: [
        { x: 20, y: 306 + 105 },
        { x: 20, y: 400 },
        { x: 22, y: 380 },
        { x: 24, y: 370 },
        { x: 24, y: 306 + 105 },
      ],
      colour: "#00ffff",
    });
  });

  it("D3-CO2-009 the commands that are not runs of the trace stay as they are, in order", () => {
    const erase: SweepCommand = { kind: "erase", x: 30, y: 306, width: 8, height: 119 };
    const commands = withFill([erase, run([20, 400], [21, 399])], CONFIG, 1);
    expect(commands.map((command) => command.kind)).toEqual(["erase", "fill", "polyline"]);
    expect(commands[0]).toBe(erase);
  });

  it("D3-CO2-009 OQ-2434 the ends of a run are cut on device pixel columns, so the areas of two successive frames meet without a seam", () => {
    const first = withFill([run([20, 400], [21.3, 390], [22.61, 380])], CONFIG, 0.5);
    const next = withFill([run([22.61, 380], [23.9, 390])], CONFIG, 0.5);
    const [firstArea] = first;
    const [nextArea] = next;
    const end = firstArea?.kind === "fill" ? firstArea.points.at(-1)?.x : undefined;
    const start = nextArea?.kind === "fill" ? nextArea.points.at(0)?.x : undefined;
    expect(end).toBe(start);
    expect(((end ?? 0) - 12) / 0.5).toBeCloseTo(Math.round(((end ?? 0) - 12) / 0.5), 9);
  });

  it("D3-CO2-009 a run without points makes no area and no command is lost", () => {
    const empty: PolylineCommand = {
      kind: "polyline",
      points: [],
      lineWidth: 2,
      colour: "#00ffff",
    };
    expect(withFill([empty], CONFIG, 1)).toEqual([empty]);
  });
});
