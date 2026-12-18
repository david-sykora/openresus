import { describe, expect, it } from "vitest";

import { TORSO_STROKES, fieldRect, smoothPath } from "./therapy-drawings.js";

import type { FieldSize, FractionPoint, Stroke } from "./therapy-drawings.js";

const FIELD: FieldSize = { width: 400, height: 200 };

/** One command of a path: its letter and numbers. */
interface PathCommand {
  readonly letter: string;
  readonly values: readonly number[];
}

/** The commands of a path made of `M`, `L` and `C`. */
function commandsOf(path: string): readonly PathCommand[] {
  return path
    .split(/(?=[MLC])/)
    .map((part) => ({ letter: part.slice(0, 1), values: part.slice(1).split(" ").map(Number) }));
}

/** The end point of a command: its last two numbers. */
function endOf(command: PathCommand): FractionPoint {
  const [y, x] = [...command.values].reverse();
  return { x: x ?? Number.NaN, y: y ?? Number.NaN };
}

describe("therapy drawings", () => {
  it("L15-MAN-011 OQ-282 draws two points as a straight line in field px", () => {
    const stroke: Stroke = [
      { x: 0.25, y: 0.5 },
      { x: 0.75, y: 1 },
    ];
    expect(smoothPath(stroke, FIELD)).toBe("M100 100L300 200");
  });

  it("L15-MAN-011 OQ-282 runs the smooth curve through every point", () => {
    const stroke = TORSO_STROKES.find((candidate) => candidate.length === 5) ?? [];
    const commands = commandsOf(smoothPath(stroke, FIELD));
    expect(commands.map((command) => command.letter).join("")).toBe("MCCCC");
    expect(commands).toHaveLength(stroke.length);
    stroke.forEach((point, index) => {
      const end = endOf(commands.at(index) ?? { letter: "", values: [] });
      expect(end.x).toBeCloseTo(point.x * FIELD.width, 0);
      expect(end.y).toBeCloseTo(point.y * FIELD.height, 0);
    });
  });

  it("L15-MAN-011 L15-MAN-017 OQ-282 starts the curve along the chord to the next point", () => {
    const path = smoothPath(
      [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.5 },
        { x: 1, y: 1 },
      ],
      FIELD,
    );
    const [, curve] = commandsOf(path);
    const [x1, y1] = curve?.values ?? [];
    expect((y1 ?? 0) / FIELD.height).toBeCloseTo((x1 ?? 0) / FIELD.width, 2);
  });

  it("L15-MAN-011 OQ-282 converts a rectangle of fractions to field px", () => {
    expect(fieldRect({ x0: 0.25, y0: 0.5, x1: 0.75, y1: 1 }, FIELD)).toEqual({
      x: 100,
      y: 100,
      width: 200,
      height: 100,
    });
  });
});
