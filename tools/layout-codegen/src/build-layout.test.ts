import { describe, expect, it } from "vitest";

import type { LayoutElement } from "@openresus/device-sdk";

import { buildLayout } from "./build-layout.js";

import type { BuildResult, BuiltLayout } from "./build-layout.js";
import type { LayoutConfig } from "./config.js";

const IMAGE = '<image id="img" x="0" y="0" width="100" height="50" />';

interface Fixture {
  readonly body: string;
  readonly ids: readonly string[];
  readonly viewBox?: string;
  readonly stage?: LayoutConfig["stage"];
  readonly imageId?: string;
  readonly centredInWidth?: number;
}

function build(fixture: Fixture): BuildResult {
  const config: LayoutConfig = {
    svg: "assets/layout.svg",
    output: "src/layout.generated.ts",
    stage: fixture.stage ?? { x: 0, y: 0, width: 200 },
    imageElementId: fixture.imageId ?? "img",
    elements: [...fixture.ids],
    ...(fixture.centredInWidth === undefined ? {} : { centredInWidth: fixture.centredInWidth }),
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fixture.viewBox ?? "0 0 100 50"}">${IMAGE}${fixture.body}</svg>`;
  return buildLayout(config, svg);
}

function layoutOf(fixture: Fixture): BuiltLayout {
  const result = build(fixture);
  if (result.kind !== "layout") {
    throw new Error(`expected a layout, got problems: ${result.problems.join("; ")}`);
  }
  return result.layout;
}

function elementOf(fixture: Fixture, id: string): LayoutElement {
  const element = layoutOf(fixture).elements.find((candidate) => candidate.id === id);
  if (element === undefined) {
    throw new Error(`no element ${id}`);
  }
  return element;
}

function problemsOf(fixture: Fixture): readonly string[] {
  const result = build(fixture);
  if (result.kind !== "problems") {
    throw new Error("expected problems");
  }
  return result.problems;
}

describe("buildLayout geometry", () => {
  it("maps the view box uniformly onto the stage and derives the height from the aspect ratio", () => {
    const layout = layoutOf({
      body: "",
      ids: [],
      viewBox: "0 0 717.42999 387.42999",
      stage: { x: 0, y: 21.6, width: 1920 },
    });
    // 1920 / 717.42999 * 387.42999 = 1036.8476..., rounded to 0.01
    expect(layout.stage).toEqual({ x: 0, y: 21.6, width: 1920, height: 1036.85 });
  });

  it("writes the image box, which may extend beyond the stage", () => {
    const layout = layoutOf({
      body: "",
      ids: [],
      stage: { x: 10, y: 5, width: 200 },
    });
    expect(layout.image).toEqual({ x: 10, y: 5, width: 200, height: 100 });
    const larger = buildLayout(
      {
        svg: "a",
        output: "b",
        stage: { x: 0, y: 0, width: 100 },
        imageElementId: "big",
        elements: [],
      },
      '<svg viewBox="0 0 100 50"><image id="big" x="-10" y="-20" width="200" height="200"/></svg>',
    );
    expect(larger).toMatchObject({
      kind: "layout",
      layout: { image: { x: -10, y: -20, width: 200, height: 200 } },
    });
  });

  it("applies nested translate transforms and the stage scale", () => {
    const element = elementOf(
      {
        body: `<g transform="translate(10,20)"><g transform="translate(5,-3)">
                 <rect id="nest" x="1" y="2" width="4" height="6"/></g></g>`,
        ids: ["nest"],
      },
      "nest",
    );
    // user units: x 1+5+10 = 16, y 2-3+20 = 19, 4 x 6; stage scale 2
    expect(element).toEqual({ id: "nest", x: 32, y: 38, width: 8, height: 12, shape: "rect" });
  });

  it("applies a matrix with scale and the stage offset", () => {
    const element = elementOf(
      {
        body: '<rect id="m" transform="matrix(2,0,0,3,10,20)" x="1" y="1" width="2" height="2"/>',
        ids: ["m"],
        stage: { x: 5, y: 7, width: 100 },
      },
      "m",
    );
    // x 2*1+10 = 12, width 4, y 3*1+20 = 23, height 6; stage scale 1 plus offset (5,7)
    expect(element).toEqual({ id: "m", x: 17, y: 30, width: 4, height: 6, shape: "rect" });
  });

  it("applies the element's own transform before the transforms of its ancestors", () => {
    const element = elementOf(
      {
        body: `<g transform="translate(10,0)">
                 <rect id="order" transform="scale(2)" x="1" y="1" width="2" height="2"/></g>`,
        ids: ["order"],
        stage: { x: 0, y: 0, width: 100 },
      },
      "order",
    );
    // scale first: x 2, width 4; translate second: x 12
    expect(element).toMatchObject({ x: 12, y: 2, width: 4, height: 4 });
  });

  it("honours a view box that does not start at the origin", () => {
    const element = elementOf(
      {
        body: '<rect id="vb" x="10" y="20" width="5" height="5"/>',
        ids: ["vb"],
        viewBox: "10 20 100 50",
        stage: { x: 3, y: 4, width: 100 },
      },
      "vb",
    );
    expect(element).toMatchObject({ x: 3, y: 4, width: 5, height: 5 });
  });

  it("measures the exact box of a rotated rect", () => {
    const element = elementOf(
      {
        body: '<rect id="rot" transform="translate(50,0) rotate(45)" x="0" y="0" width="10" height="10"/>',
        ids: ["rot"],
        stage: { x: 0, y: 0, width: 100 },
      },
      "rot",
    );
    // corners (0,0) (7.071,7.071) (-7.071,7.071) (0,14.142): x -7.071..7.071 -> 42.93, width 14.14
    expect(element).toEqual({
      id: "rot",
      x: 42.93,
      y: 0,
      width: 14.14,
      height: 14.14,
      shape: "rect",
    });
  });

  it("measures the exact box of a cubic path", () => {
    const element = elementOf(
      {
        body: '<path id="cubic" transform="translate(20,20)" d="M 0 0 C 0 10 10 10 10 0"/>',
        ids: ["cubic"],
        stage: { x: 0, y: 0, width: 100 },
      },
      "cubic",
    );
    // the curve peaks at y = 7.5
    expect(element).toEqual({ id: "cubic", x: 20, y: 20, width: 10, height: 7.5, shape: "rect" });
  });

  it("measures the exact box of an arc path, also when it is rotated", () => {
    const stage = { x: 0, y: 0, width: 100 };
    const arc = elementOf(
      {
        body: '<path id="arc" transform="translate(20,20)" d="M 0 0 A 5 5 0 0 0 10 0"/>',
        ids: ["arc"],
        stage,
      },
      "arc",
    );
    expect(arc).toMatchObject({ x: 20, y: 20, width: 10, height: 5, shape: "rect" });
    const rotated = elementOf(
      {
        body: '<path id="arc" transform="translate(50,10) rotate(90)" d="M 0 0 A 5 5 0 0 0 10 0"/>',
        ids: ["arc"],
        stage,
      },
      "arc",
    );
    // rotate(90) maps (x,y) to (-y,x): x in [-5,0], y in [0,10]
    expect(rotated).toMatchObject({ x: 45, y: 10, width: 5, height: 10, shape: "rect" });
  });
});

describe("buildLayout shapes", () => {
  it("writes an ellipse for an ellipse without rotation, scaled with the stage", () => {
    const element = elementOf(
      { body: '<ellipse id="e" cx="50" cy="20" rx="10" ry="5"/>', ids: ["e"] },
      "e",
    );
    expect(element).toEqual({ id: "e", x: 80, y: 30, width: 40, height: 20, shape: "ellipse" });
  });

  it("writes an ellipse for a circle and for a non-uniformly scaled ellipse", () => {
    const fixture: Fixture = {
      body: `<circle id="c" cx="10" cy="10" r="4"/>
             <ellipse id="s" transform="scale(1,0.5)" cx="50" cy="40" rx="10" ry="8"/>`,
      ids: ["c", "s"],
    };
    expect(elementOf(fixture, "c")).toEqual({
      id: "c",
      x: 12,
      y: 12,
      width: 16,
      height: 16,
      shape: "ellipse",
    });
    // scale(1,.5): cy 20, ry 4 -> user box x 40..60, y 16..24 -> stage x2
    expect(elementOf(fixture, "s")).toEqual({
      id: "s",
      x: 80,
      y: 32,
      width: 40,
      height: 16,
      shape: "ellipse",
    });
  });

  it("writes a rect with the exact box for a rotated ellipse", () => {
    const element = elementOf(
      {
        body: '<ellipse id="r" transform="translate(50,20) rotate(30)" cx="0" cy="0" rx="10" ry="5"/>',
        ids: ["r"],
        stage: { x: 0, y: 0, width: 100 },
      },
      "r",
    );
    // half width sqrt(100 cos^2 30 + 25 sin^2 30) = 9.0139, half height sqrt(100 sin^2 30 + 25 cos^2 30) = 6.6144
    expect(element).toEqual({
      id: "r",
      x: 40.99,
      y: 13.39,
      width: 18.03,
      height: 13.23,
      shape: "rect",
    });
  });

  it("writes a rect for a rect, a path, a polygon and a line", () => {
    const fixture: Fixture = {
      body: `<rect id="a" width="4" height="4"/>
             <path id="b" d="M 0 0 L 4 4 L 0 4 Z"/>
             <polygon id="c" points="0,0 4,0 4,4"/>
             <line id="d" x1="0" y1="0" x2="4" y2="4"/>`,
      ids: ["a", "b", "c", "d"],
    };
    expect(layoutOf(fixture).elements.map((element) => element.shape)).toEqual([
      "rect",
      "rect",
      "rect",
      "rect",
    ]);
  });

  it("sorts the elements by ID, independent of the declared order", () => {
    const layout = layoutOf({
      body: '<rect id="b" width="4" height="4"/><rect id="a" width="4" height="4"/>',
      ids: ["b", "a"],
    });
    expect(layout.elements.map((element) => element.id)).toEqual(["a", "b"]);
  });

  it("accepts an element that is only partly outside the stage", () => {
    const element = elementOf(
      {
        body: '<rect id="edge" x="-2" y="10" width="4" height="4"/>',
        ids: ["edge"],
        stage: { x: 0, y: 0, width: 100 },
      },
      "edge",
    );
    expect(element).toMatchObject({ x: -2, width: 4 });
  });
});

describe("buildLayout problems", () => {
  it("reports a declared ID that is not in the SVG", () => {
    expect(problemsOf({ body: "", ids: ["missing_button"] })).toEqual([
      "missing_button: not found in the SVG",
    ]);
  });

  it("reports an ID that is used twice", () => {
    expect(
      problemsOf({
        body: '<rect id="twice" width="1" height="1"/><rect id="twice" width="2" height="2"/>',
        ids: ["twice"],
      }),
    ).toEqual(["twice: duplicate ID: 2 elements have this ID"]);
  });

  it("reports an unsupported element type", () => {
    expect(
      problemsOf({ body: '<text id="label"><tspan>x</tspan></text>', ids: ["label"] }),
    ).toEqual(["label: unsupported element type <text>"]);
    expect(problemsOf({ body: '<g id="group"/>', ids: ["group"] })).toEqual([
      "group: unsupported element type <g>",
    ]);
  });

  it("reports a degenerate box with zero width or zero height", () => {
    const problems = problemsOf({
      body: `<rect id="flat" width="10" height="0"/>
             <rect id="thin" width="0" height="10"/>
             <path id="point" d="M 5 5"/>
             <line id="tiny" x1="0" y1="0" x2="10" y2="0.001"/>`,
      ids: ["flat", "thin", "point", "tiny"],
    });
    expect(problems).toHaveLength(4);
    for (const problem of problems) {
      expect(problem).toMatch(/^(flat|thin|point|tiny): degenerate bounding box/);
    }
  });

  it("reports an element entirely outside the stage, also when it only touches the edge", () => {
    const stage = { x: 0, y: 0, width: 100 };
    const problems = problemsOf({
      body: `<rect id="right" x="300" y="10" width="4" height="4"/>
             <rect id="left" x="-20" y="10" width="10" height="4"/>
             <rect id="below" x="10" y="200" width="4" height="4"/>
             <rect id="above" x="10" y="-20" width="4" height="10"/>
             <rect id="touching" x="100" y="10" width="4" height="4"/>`,
      ids: ["right", "left", "below", "above", "touching"],
      stage,
    });
    expect(problems.map((problem) => problem.split(":")[0])).toEqual([
      "right",
      "left",
      "below",
      "above",
      "touching",
    ]);
    expect(problems[0]).toContain("entirely outside the stage");
  });

  it("reports every problem, naming each ID", () => {
    const problems = problemsOf({
      body: '<rect id="flat" width="1" height="0"/><text id="label">x</text>',
      ids: ["flat", "gone", "label"],
    });
    expect(problems.map((problem) => problem.split(":")[0])).toEqual(["flat", "gone", "label"]);
  });

  it("names the ID when the geometry or a transform is invalid", () => {
    expect(problemsOf({ body: '<rect id="bad" width="x" height="1"/>', ids: ["bad"] })).toEqual([
      'bad: attribute "width" is not a plain number: "x"',
    ]);
    expect(
      problemsOf({
        body: '<rect id="skewed" transform="wobble(1)" width="1" height="1"/>',
        ids: ["skewed"],
      }),
    ).toEqual(["skewed: unsupported transform function wobble()"]);
  });

  it("reports a missing or non-image image element", () => {
    expect(problemsOf({ body: "", ids: [], imageId: "nothing" })).toEqual([
      "nothing: not found in the SVG",
    ]);
    expect(
      problemsOf({ body: '<rect id="r" width="1" height="1"/>', ids: [], imageId: "r" }),
    ).toEqual(["r: the image element must be <image>, not <rect>"]);
    expect(
      problemsOf({ body: '<image id="deg" width="0" height="4"/>', ids: [], imageId: "deg" })[0],
    ).toContain("deg: degenerate bounding box");
  });

  it("reports a malformed SVG as one problem", () => {
    const result = buildLayout(
      {
        svg: "a",
        output: "b",
        stage: { x: 0, y: 0, width: 100 },
        imageElementId: "img",
        elements: ["a"],
      },
      "<svg viewBox='0 0 1 1'><g></svg>",
    );
    expect(result.kind).toBe("problems");
    expect(result).toMatchObject({ problems: [expect.stringMatching(/^not well-formed XML/)] });
  });
});

describe("buildLayout reference viewport", () => {
  const BODY = [
    '<rect id="a" x="100" y="10" width="40" height="20" />',
    '<rect id="b" x="333.3" y="40" width="12.5" height="9" />',
    '<ellipse id="c" cx="600" cy="100" rx="30" ry="30" />',
  ].join("");
  const VIEW_BOX = "0 0 604 374";
  const IDS = ["a", "b", "c"];
  /** 1744.17 px wide: the centre in 1920 px is 87.915, rounded 87.92. */
  const STAGE_WIDTH = 1744.17;
  const OLD_STAGE_X = 87.92;
  /** The stage box is placed on a whole pixel: 87.915 rounds to 88. */
  const OFFSET = 88;

  const aligned = {
    body: BODY,
    ids: IDS,
    viewBox: VIEW_BOX,
    stage: { x: 0, y: 0, width: STAGE_WIDTH },
    centredInWidth: 1920,
  };
  const old = {
    body: BODY,
    ids: IDS,
    viewBox: VIEW_BOX,
    stage: { x: OLD_STAGE_X, y: 0, width: STAGE_WIDTH },
  };

  it("writes every x as the old absolute x minus the whole stage offset, so that the sum is the old x", () => {
    for (const id of IDS) {
      const before = elementOf(old, id);
      const after = elementOf(aligned, id);
      expect(after.x, id).toBeCloseTo(before.x - OFFSET, 9);
      expect(Math.abs(after.x - (before.x - OLD_STAGE_X)), id).toBeLessThanOrEqual(0.08 + 1e-9);
      expect([after.y, after.width, after.height], id).toEqual([
        before.y,
        before.width,
        before.height,
      ]);
    }
    expect(layoutOf(aligned).image.x).toBeCloseTo(layoutOf(old).image.x - OFFSET, 9);
    expect(layoutOf(aligned).stage).toEqual({ x: 0, y: 0, width: STAGE_WIDTH, height: 1080 });
  });

  it("keeps a negative old absolute x and shifts it like any other", () => {
    const wide = { body: '<rect id="a" x="-100" y="10" width="300" height="20" />', ids: ["a"] };
    const before = elementOf({ ...old, ...wide }, "a");
    expect(before.x).toBeLessThan(0);
    expect(elementOf({ ...aligned, ...wide }, "a").x).toBeCloseTo(before.x - OFFSET, 9);
  });

  it("changes nothing without a reference viewport and for a stage as wide as the viewport", () => {
    const plain = { body: BODY, ids: IDS, viewBox: VIEW_BOX, stage: aligned.stage };
    expect(layoutOf(aligned)).not.toEqual(layoutOf(plain));
    const full = { ...plain, stage: { x: 0, y: 0, width: 1920 } };
    expect(layoutOf({ ...full, centredInWidth: 1920 })).toEqual(layoutOf(full));
    expect(layoutOf({ ...plain, centredInWidth: 1000 })).toEqual(layoutOf(plain));
  });
});
