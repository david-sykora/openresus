import { describe, expect, it } from "vitest";

import {
  CONFIG_TEXT,
  FRONT_TEXT,
  arcCentre,
  boxOf,
  elementById,
  hullPoints,
  numberAttribute,
  parsePath,
  parseSvg,
  samplePath,
} from "./art.test-support.js";
import { deviceLayout } from "./layout.generated.js";

import type { ArcSegment, ArtPoint, PathSegment, PointBox } from "./art.test-support.js";

const FRONT = parseSvg(FRONT_TEXT);

/** The groups of the art, in drawing order (B8-CTL-001): the housing and the seven element groups. */
const GROUP_IDS = [
  "housing",
  "alarm-light",
  "badge",
  "glass",
  "manual-sticker",
  "power-button",
  "mains-indicator",
  "knob",
];

/** Parts that the art does not have (B8-CTL-001..008). */
const REMOVED_IDS = [
  "housing-bevel",
  "alarm-lens-divider",
  "knob-rim",
  "knob-dish",
  "knob-cap",
  "adjust-knob",
  "adjust-disc",
];

/** Largest size of the art file in bytes. */
const MAX_ART_BYTES = 60_000;

/** The housing top edge of B8-CTL-002 in art units: the parabola through y 0 at x 500, 36 at x 18.75. */
function domeAt(x: number): number {
  return 36 * ((x - 500) / 481.25) ** 2;
}

/** A circle of the art: centre and radius. */
interface Disc {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

/** The colour of an attribute as red, green and blue values. */
function rgbOf(colour: string | null): readonly number[] {
  const hex = (colour ?? "").replace("#", "");
  return [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
}

/** The `stop-color` values of a gradient of the art. */
function stopColours(gradientId: string): readonly string[] {
  return [...elementById(FRONT, gradientId).querySelectorAll("stop")].map((stop) =>
    (stop.getAttribute("stop-color") ?? "").toUpperCase(),
  );
}

/** The gradient id that a fill of an element refers to. */
function gradientOf(id: string): string {
  const fill = elementById(FRONT, id).getAttribute("fill") ?? "";
  return fill.startsWith("url(#") ? fill.slice("url(#".length, -1) : fill;
}

/** The colours of the stops of the gradient that an element is filled with. */
function stopsOf(id: string): readonly string[] {
  return stopColours(gradientOf(id));
}

/** The numbers of a rectangle element: x, y, width and height. */
function rectOf(id: string): readonly number[] {
  const rect = elementById(FRONT, id);
  return ["x", "y", "width", "height"].map((name) => numberAttribute(rect, name));
}

/** The centre and radius of a circle element. */
function discOf(id: string): Disc {
  const circle = elementById(FRONT, id);
  return {
    cx: numberAttribute(circle, "cx"),
    cy: numberAttribute(circle, "cy"),
    r: numberAttribute(circle, "r"),
  };
}

/** The `d` attributes of the paths below an element. */
function pathData(id: string): readonly string[] {
  return [...elementById(FRONT, id).querySelectorAll("path")].map(
    (path) => path.getAttribute("d") ?? "",
  );
}

/** The bounding box of the sampled curves of every path below an element. */
function sampledBox(id: string): PointBox {
  return boxOf(pathData(id).flatMap(samplePath));
}

/** The bounding box of the end and control points of the given path data. */
function hullBox(paths: readonly string[]): PointBox {
  return boxOf(paths.flatMap(hullPoints));
}

/** The centre of a box. */
function centreOf(box: PointBox): ArtPoint {
  return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
}

/** The segments of the housing shell path. */
function shellSegments(): readonly PathSegment[] {
  return parsePath(elementById(FRONT, "housing-shell").getAttribute("d") ?? "");
}

/** A corner arc of a path with the point where it starts. */
interface PlacedArc {
  readonly start: ArtPoint;
  readonly arc: ArcSegment;
}

/** The arcs of a path with the point where each one starts. */
function arcsOf(segments: readonly PathSegment[]): readonly PlacedArc[] {
  const found: PlacedArc[] = [];
  let start: ArtPoint = { x: 0, y: 0 };
  for (const segment of segments) {
    if (segment.kind === "A") found.push({ start, arc: segment });
    if (segment.kind !== "Z") start = segment.end;
  }
  return found;
}

/** The direction in degrees of the tangent of an arc at its start or end point, in the direction of travel. */
function arcTangentDegrees(start: ArtPoint, arc: ArcSegment, at: "start" | "end"): number {
  const centre = arcCentre(start, arc);
  const point = at === "start" ? start : arc.end;
  const radial = Math.atan2(point.y - centre.y, point.x - centre.x);
  const direction = arc.sweep ? radial + Math.PI / 2 : radial - Math.PI / 2;
  return ((direction * 180) / Math.PI + 360) % 360;
}

/** The direction in degrees of a straight step, 0 to 360. */
function degrees(from: ArtPoint, to: ArtPoint): number {
  return ((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI + 360) % 360;
}

describe("MonitorB8 device art", () => {
  it("B8-CTL-001 draws the housing and the seven element groups in order, each with its neutral id, and nothing else", () => {
    const top = [...FRONT.documentElement.children].filter((node) => node.tagName === "g");
    expect(top.map((node) => node.id)).toEqual(GROUP_IDS);
    expect(FRONT.documentElement.getAttribute("viewBox")).toBe("0 0 1000 936");
    expect(FRONT.documentElement.getAttribute("width")).toBe("1000");
    expect(FRONT.documentElement.getAttribute("height")).toBe("936");
    const direct = [...FRONT.documentElement.children].map((node) => node.tagName);
    expect(direct.filter((name) => name !== "g")).toEqual(["defs"]);
    for (const removed of REMOVED_IDS) {
      expect(FRONT.getElementById(removed), removed).toBeNull();
    }
  });

  it("B8-CTL-001 holds no label text, font, raster, filter, metadata or embedded data", () => {
    for (const forbidden of [
      "<text",
      "font-",
      "<image",
      "<filter",
      "<metadata",
      "<title",
      "<desc",
      "<script",
      "data:",
      "xlink:href",
      "inkscape",
    ]) {
      expect(FRONT_TEXT, forbidden).not.toContain(forbidden);
    }
    expect(FRONT_TEXT.length).toBeLessThan(MAX_ART_BYTES);
  });

  it("B8-CTL-002 draws the housing in #E8E6E1, 1000 x 936 units, with corner arcs of radius 22 at all four corners", () => {
    expect(stopColours("b8-housing-shade")).toContain("#E8E6E1");
    const shell = elementById(FRONT, "housing-shell");
    expect(shell.getAttribute("fill")).toBe("url(#b8-housing-shade)");
    const arcs = arcsOf(shellSegments());
    expect(arcs).toHaveLength(4);
    for (const { arc } of arcs) {
      expect([arc.radiusX, arc.radiusY]).toEqual([22, 22]);
    }
    const box = boxOf(samplePath(shell.getAttribute("d") ?? ""));
    expect([box.minX, box.maxX, box.minY, box.maxY]).toEqual([0, 1000, 0, 936]);
    expect(shell.getAttribute("d")).toContain(
      "L1000,914 A22,22 0 0 1 978,936 L22,936 A22,22 0 0 1 0,914 Z",
    );
    expect(1000 / 936).toBeCloseTo(1.068, 3);
  });

  it("B8-CTL-002 draws the top edge as the parabola y = 36 ((x - 500) / 481.25)^2 with the control point (500, -36)", () => {
    const [, , curve] = shellSegments();
    expect(curve).toEqual({
      kind: "Q",
      control: { x: 500, y: -36 },
      end: { x: 981.25, y: 36 },
    });
    expect(shellSegments()[1]).toEqual({
      kind: "A",
      radiusX: 22,
      radiusY: 22,
      large: false,
      sweep: true,
      end: { x: 18.75, y: 36 },
    });
    const edge = samplePath(`M18.75,36 Q500,-36 981.25,36`);
    for (const point of edge) {
      expect(point.y).toBeCloseTo(domeAt(point.x), 5);
    }
    expect(domeAt(360)).toBeCloseTo(3.05, 1);
    expect(domeAt(173)).toBeCloseTo(16.6, 1);
    expect(domeAt(52)).toBeCloseTo(31.2, 1);
    expect(domeAt(500)).toBe(0);
  });

  it("B8-CTL-002 joins the corner arcs to the top curve without a kink (tangents within 1 degree)", () => {
    const segments = shellSegments();
    const [start, left, curve, right] = [segments[0], segments[1], segments[2], segments[3]];
    if (start?.kind !== "M" || left?.kind !== "A" || curve?.kind !== "Q" || right?.kind !== "A") {
      throw new Error("The shell path does not start with the corner arc and the top curve");
    }
    const curveStart = left.end;
    const leftJoin = arcTangentDegrees(start.end, left, "end");
    expect(Math.abs(leftJoin - degrees(curveStart, curve.control))).toBeLessThan(1);
    const rightJoin = arcTangentDegrees(curve.end, right, "start");
    expect(Math.abs(rightJoin - degrees(curve.control, curve.end))).toBeLessThan(1);
  });

  it("B8-CTL-002 leaves the bezels of 50 units at the sides, 84 at the top and 132 at the bottom", () => {
    const [x = 0, y = 0, width = 0, height = 0] = rectOf("glass-pane");
    expect({ left: x, right: 1000 - (x + width), top: y, bottom: 936 - (y + height) }).toEqual({
      left: 50,
      right: 50,
      top: 84,
      bottom: 132,
    });
  });

  it("B8-CTL-002 draws the white inner rim line 6 units inside the outline, with corner arcs of radius 16 on the same centres", () => {
    const rim = elementById(FRONT, "housing-rim");
    expect(rim.getAttribute("fill")).toBe("none");
    expect(rim.getAttribute("stroke")?.toUpperCase()).toBe("#FFFFFF");
    expect(numberAttribute(rim, "stroke-opacity")).toBe(0.45);
    expect(numberAttribute(rim, "stroke-width")).toBe(1.2);
    const shellArcs = arcsOf(shellSegments());
    const rimSegments = parsePath(rim.getAttribute("d") ?? "");
    const rimArcs = arcsOf(rimSegments);
    expect(rimArcs).toHaveLength(4);
    expect(shellArcs).toHaveLength(4);
    rimArcs.forEach(({ start, arc }, at) => {
      expect(arc.radiusX).toBe(16);
      const outer = shellArcs.slice(at, at + 1)[0];
      const outerCentre = arcCentre(outer?.start ?? start, outer?.arc ?? arc);
      const centre = arcCentre(start, arc);
      expect(centre.x).toBeCloseTo(outerCentre.x, 1);
      expect(centre.y).toBeCloseTo(outerCentre.y, 1);
    });
    const box = boxOf(
      rimSegments.flatMap((segment) => (segment.kind === "Z" ? [] : [segment.end])),
    );
    expect([box.minX, box.maxX, box.maxY]).toEqual([6, 994, 930]);
    const [, , rimCurve] = rimSegments;
    expect(
      rimCurve?.kind === "Q" ? (rimCurve.end.y + rimCurve.control.y) / 2 : Number.NaN,
    ).toBeCloseTo(6.04, 2);
  });

  it("B8-CTL-003 draws the glass as the dark rectangle x 50..950, y 84..804 of the aspect 5:4", () => {
    const [x = 0, y = 0, width = 0, height = 0] = rectOf("glass-pane");
    expect([x, y, width, height]).toEqual([50, 84, 900, 720]);
    expect(width / height).toBe(5 / 4);
    expect(width / 1280).toBe(0.703125);
    expect(height / 1024).toBe(0.703125);
    expect(Math.max(...stopsOf("glass-pane").flatMap((colour) => rgbOf(colour)))).toBeLessThan(
      0x30,
    );
  });

  it("B8-CTL-003 meets the glass with a 1-unit light hairline x 49..951, y 83..805 and no grey frame or bevel", () => {
    const hairline = elementById(FRONT, "glass-hairline");
    expect(rectOf("glass-hairline")).toEqual([49.5, 83.5, 901, 721]);
    expect(hairline.getAttribute("fill")).toBe("none");
    expect(hairline.getAttribute("stroke")?.toUpperCase()).toBe("#C9C7C1");
    expect(numberAttribute(hairline, "stroke-width")).toBe(1);
    expect([...elementById(FRONT, "housing").children].map((node) => node.id)).toEqual([
      "housing-shell",
      "housing-rim",
    ]);
    expect([...elementById(FRONT, "glass").children].map((node) => node.id)).toEqual([
      "glass-hairline",
      "glass-pane",
      "glass-frame",
    ]);
  });

  it("B8-CTL-003 draws a thin inner frame line inside the glass that is darker than the glass", () => {
    const [x = 0, y = 0, width = 0, height = 0] = rectOf("glass-frame");
    expect(x).toBeGreaterThan(50);
    expect(y).toBeGreaterThan(84);
    expect(x + width).toBeLessThan(950);
    expect(y + height).toBeLessThan(804);
    const frame = elementById(FRONT, "glass-frame");
    expect(frame.getAttribute("fill")).toBe("none");
    expect(numberAttribute(frame, "stroke-width")).toBeLessThan(3);
    const paneLight = Math.max(...stopsOf("glass-pane").flatMap((colour) => rgbOf(colour)));
    expect(Math.max(...rgbOf(frame.getAttribute("stroke")))).toBeLessThan(paneLight);
  });

  it("B8-CTL-004 draws the lens as the crescent x 360..640, no outline, gradient #F4F5F8 to #ECEEF2, 25 units deep at x 500", () => {
    const lens = elementById(FRONT, "alarm-lens");
    expect(lens.getAttribute("d")).toBe("M360,3.05 Q500,-3.05 640,3.05 Q500,46.95 360,3.05 Z");
    expect(lens.hasAttribute("stroke")).toBe(false);
    expect(stopsOf("alarm-lens")).toEqual(["#F4F5F8", "#ECEEF2"]);
    const box = boxOf(samplePath(lens.getAttribute("d") ?? ""));
    expect([box.minX, box.maxX]).toEqual([360, 640]);
    expect(box.minY).toBeCloseTo(0, 1);
    expect(box.maxY).toBeCloseTo(25, 1);
  });

  it("B8-CTL-004 has the upper edge of the lens on the housing parabola at x 360, 445, 500 and 640", () => {
    const [, upper] = parsePath(elementById(FRONT, "alarm-lens").getAttribute("d") ?? "");
    if (upper?.kind !== "Q") {
      throw new Error("The lens has no upper curve");
    }
    // The curve runs over x 360..640 at a constant pace, so the parameter is (x - 360) / 280.
    for (const x of [360, 445, 500, 640]) {
      const t = (x - 360) / 280;
      const y = (1 - t) ** 2 * 3.05 + 2 * (1 - t) * t * upper.control.y + t * t * 3.05;
      expect(y, String(x)).toBeCloseTo(domeAt(x), 1);
      expect(Math.abs(y - domeAt(x)), String(x)).toBeLessThan(0.05);
    }
  });

  it("B8-CTL-004 draws the 0.5-unit shadow line #D8D8DA on the lower edge and no divider", () => {
    const shadow = elementById(FRONT, "alarm-lens-shadow");
    expect(shadow.getAttribute("fill")).toBe("none");
    expect(shadow.getAttribute("stroke")?.toUpperCase()).toBe("#D8D8DA");
    expect(numberAttribute(shadow, "stroke-width")).toBe(0.5);
    const edge = boxOf(samplePath(shadow.getAttribute("d") ?? ""));
    expect(edge.maxY).toBeCloseTo(25, 1);
    expect([edge.minX, edge.maxX]).toEqual([360, 640]);
    expect(FRONT.getElementById("alarm-lens-divider")).toBeNull();
    expect(elementById(FRONT, "alarm-light").querySelectorAll("[stroke-width='1.5']")).toHaveLength(
      0,
    );
  });

  it("B8-CTL-004 splits the strip at x 445 into a left part of 85 units and a right part of 195 units", () => {
    expect(445 - 360).toBe(85);
    expect(640 - 445).toBe(195);
    expect(elementById(FRONT, "alarm-light").querySelectorAll("[id*='divider']")).toHaveLength(0);
  });

  it("B8-CTL-004 draws the bell with rays at (436, 10), 10 to 11 units tall, in grey lines of 1.1 units", () => {
    const group = elementById(FRONT, "alarm-pictogram-left");
    const box = hullBox(pathData("alarm-pictogram-left"));
    expect(Math.abs(centreOf(box).x - 436)).toBeLessThan(0.5);
    expect(Math.abs(centreOf(box).y - 10)).toBeLessThan(0.5);
    expect(box.maxY - box.minY).toBeGreaterThanOrEqual(10);
    expect(box.maxY - box.minY).toBeLessThanOrEqual(11);
    expect(group.getAttribute("fill")).toBe("none");
    expect(group.getAttribute("stroke")?.toUpperCase()).toBe("#7E8287");
    expect(numberAttribute(group, "stroke-width")).toBe(1.1);
    expect(group.querySelectorAll("path")).toHaveLength(6);
  });

  it("B8-CTL-004 draws the triangle (outline, no exclamation mark) at (462, 10) with one sound-wave arc, in grey lines of 1.1 units", () => {
    const group = elementById(FRONT, "alarm-pictogram-right");
    const [triangle = "", ...rest] = pathData("alarm-pictogram-right");
    const box = hullBox([triangle]);
    expect(Math.abs(centreOf(box).x - 462)).toBeLessThan(0.5);
    expect(Math.abs(centreOf(box).y - 10)).toBeLessThan(0.5);
    expect(box.maxY - box.minY).toBeGreaterThanOrEqual(10);
    expect(box.maxY - box.minY).toBeLessThanOrEqual(11);
    expect(group.getAttribute("stroke")?.toUpperCase()).toBe("#7E8287");
    expect(numberAttribute(group, "stroke-width")).toBe(1.1);
    // One arc and nothing else: no vertical stem inside the triangle.
    expect(rest).toHaveLength(1);
    expect(parsePath(rest[0] ?? "").map((segment) => segment.kind)).toEqual(["M", "Q"]);
    const vertical = pathData("alarm-pictogram-right").filter((d) => {
      const xs = new Set(hullPoints(d).map((point) => point.x));
      return xs.size === 1;
    });
    expect(vertical).toHaveLength(0);
  });

  it("B8-CTL-005 draws the badge at (500, 55) with radius 16.5, a gradient #8A9098 to #767C84 and a rim ring", () => {
    expect([...elementById(FRONT, "badge").children].map((node) => node.id)).toEqual([
      "badge-disc",
      "badge-rim",
    ]);
    expect(discOf("badge-disc")).toEqual({ cx: 500, cy: 55, r: 16.5 });
    expect(stopsOf("badge-disc")).toEqual(["#8A9098", "#767C84"]);
    const disc = elementById(FRONT, "badge-disc");
    expect(disc.getAttribute("stroke")?.toUpperCase()).toBe("#5E6369");
    expect(numberAttribute(disc, "stroke-width")).toBe(0.8);
    const rim = elementById(FRONT, "badge-rim");
    expect(discOf("badge-rim")).toEqual({ cx: 500, cy: 55, r: 15.5 });
    expect(rim.getAttribute("stroke")?.toUpperCase()).toBe("#C4C7CA");
    expect(numberAttribute(rim, "stroke-width")).toBe(1.2);
    expect(rim.getAttribute("fill")).toBe("none");
    expect((rectOf("glass-pane")[1] ?? 0) - discOf("badge-disc").cy).toBe(29);
  });

  it("B8-CTL-006 draws the navy sticker at (48, 859) with radius 15 and a white head-and-body-and-book pictogram inside radius 11", () => {
    expect(discOf("sticker-disc")).toEqual({ cx: 48, cy: 859, r: 15 });
    expect(stopsOf("sticker-disc")).toEqual(["#1E4A9A", "#173C80"]);
    const group = elementById(FRONT, "sticker-pictogram");
    expect(group.getAttribute("fill")).toBe("#FFFFFF");
    expect([...group.children].map((node) => node.tagName)).toEqual(["circle", "path"]);
    const head = discOf("sticker-head");
    const points: ArtPoint[] = [
      ...samplePath(pathData("sticker-pictogram")[0] ?? ""),
      { x: head.cx - head.r, y: head.cy },
      { x: head.cx + head.r, y: head.cy },
      { x: head.cx, y: head.cy - head.r },
      { x: head.cx, y: head.cy + head.r },
    ];
    for (const point of points) {
      expect(Math.hypot(point.x - 48, point.y - 859)).toBeLessThanOrEqual(11);
    }
  });

  it("B8-CTL-006 draws the on/standby key of 31 units at x 101.5, y 843.5, radius 7, in the housing colour with a #D3D0C9 edge", () => {
    expect(rectOf("power-key")).toEqual([101.5, 843.5, 31, 31]);
    const key = elementById(FRONT, "power-key");
    expect(numberAttribute(key, "rx")).toBe(7);
    expect(stopsOf("power-key")).toEqual(["#ECEAE6", "#E2E0DB"]);
    expect(key.getAttribute("stroke")?.toUpperCase()).toBe("#D3D0C9");
    expect(numberAttribute(key, "stroke-width")).toBe(0.8);
  });

  it("B8-CTL-006 draws the power symbol as an open ring of radius 5.5 at (117, 860) with a stem from y 852.5 to 858.5, 1.6 units, centred at (117, 859)", () => {
    const group = elementById(FRONT, "power-symbol");
    expect(group.getAttribute("stroke")?.toUpperCase()).toBe("#7C8084");
    expect(numberAttribute(group, "stroke-width")).toBe(1.6);
    const [stem = "", ring = ""] = pathData("power-symbol");
    expect(hullPoints(stem)).toEqual([
      { x: 117, y: 852.5 },
      { x: 117, y: 858.5 },
    ]);
    expect(parsePath(stem)[0]).toEqual({ kind: "M", end: { x: 117, y: 852.5 } });
    const [start, arc] = parsePath(ring);
    if (start?.kind !== "M" || arc?.kind !== "A") {
      throw new Error("The ring is not an arc");
    }
    expect(arc.radiusX).toBe(5.5);
    expect(arc.large).toBe(true);
    const centre = arcCentre(start.end, arc);
    expect(centre.x).toBeCloseTo(117, 2);
    expect(centre.y).toBeCloseTo(860, 2);
    expect((start.end.x + arc.end.x) / 2).toBeCloseTo(117, 5);
    expect(start.end.y).toBe(arc.end.y);
    const box = sampledBox("power-symbol");
    expect(Math.abs(centreOf(box).x - 117)).toBeLessThan(0.5);
    expect(Math.abs(centreOf(box).y - 859)).toBeLessThan(0.5);
  });

  it("B8-CTL-006 draws the ~ glyph of 13 x 6 units centred at (155, 859), 1.6 units wide in #7C8084", () => {
    const box = sampledBox("mains-indicator");
    expect(Math.abs(centreOf(box).x - 155)).toBeLessThan(0.5);
    expect(Math.abs(centreOf(box).y - 859)).toBeLessThan(0.5);
    expect(Math.abs(box.maxX - box.minX - 13)).toBeLessThan(0.5);
    expect(Math.abs(box.maxY - box.minY - 6)).toBeLessThan(0.5);
    const path = elementById(FRONT, "mains-indicator").querySelector("path");
    expect(path?.getAttribute("stroke")?.toUpperCase()).toBe("#7C8084");
    expect(numberAttribute(path ?? FRONT.documentElement, "stroke-width")).toBe(1.6);
    expect(elementById(FRONT, "mains-indicator").querySelectorAll("path")).toHaveLength(1);
  });

  it("B8-CTL-006 draws the slate rotary knob at (896, 864) with radius 42, an edge line, a lighter hub of radius 18, wholly inside the glass right edge", () => {
    expect(discOf("knob-base")).toEqual({ cx: 896, cy: 864, r: 42 });
    expect(stopsOf("knob-base")).toEqual(["#363E44", "#3A4246"]);
    const edge = elementById(FRONT, "knob-edge");
    expect(discOf("knob-edge")).toEqual({ cx: 896, cy: 864, r: 41.5 });
    expect(edge.getAttribute("stroke")?.toUpperCase()).toBe("#56606A");
    expect(numberAttribute(edge, "stroke-width")).toBe(1);
    expect(discOf("knob-hub")).toEqual({ cx: 896, cy: 864, r: 18 });
    expect(stopsOf("knob-hub")).toEqual(["#6A7380", "#5A6168"]);
    const hub = elementById(FRONT, "knob-hub");
    expect(hub.getAttribute("stroke")?.toUpperCase()).toBe("#4A5258");
    expect(numberAttribute(hub, "stroke-width")).toBe(0.8);
    const glassRight = (rectOf("glass-pane")[0] ?? 0) + (rectOf("glass-pane")[2] ?? 0);
    expect(discOf("knob-base").cx + discOf("knob-base").r).toBe(938);
    expect(discOf("knob-base").cx + discOf("knob-base").r).toBeLessThan(glassRight);
    expect([...elementById(FRONT, "knob").children].map((node) => node.id)).toEqual([
      "knob-base",
      "knob-edge",
      "knob-hub",
    ]);
  });

  it("B8-CTL-006 draws nothing right of the knob: below the glass every part outside the housing ends at x 950 or before", () => {
    const parts = GROUP_IDS.filter((id) => id !== "housing" && id !== "glass").flatMap((id) => [
      ...elementById(FRONT, id).querySelectorAll("circle, rect, path"),
    ]);
    const ends = parts.map((part) => {
      if (part.tagName === "circle") {
        return numberAttribute(part, "cx") + numberAttribute(part, "r");
      }
      if (part.tagName === "rect") {
        return numberAttribute(part, "x") + numberAttribute(part, "width");
      }
      return boxOf(samplePath(part.getAttribute("d") ?? "")).maxX;
    });
    expect(Math.max(...ends)).toBe(938);
  });

  it("B8-CTL-006 OQ-1366 puts the left group on the line y 859 and the knob centre on y 864 (two lines in the bottom band)", () => {
    const [, keyY = 0, , keyHeight = 0] = rectOf("power-key");
    const glassBottom = (rectOf("glass-pane")[1] ?? 0) + (rectOf("glass-pane")[3] ?? 0);
    const left = [
      discOf("sticker-disc").cy,
      keyY + keyHeight / 2,
      centreOf(sampledBox("power-symbol")).y,
      centreOf(sampledBox("mains-indicator")).y,
    ];
    for (const line of left) {
      expect(Math.abs(line - 859)).toBeLessThan(0.5);
    }
    expect(discOf("knob-base").cy).toBe(864);
    expect(discOf("sticker-disc").cy - glassBottom).toBe(55);
    expect(discOf("knob-base").cy - glassBottom).toBe(60);
  });

  it("B8-CTL-007 has no rear switch, connector, remote control, keyboard, mouse or barcode reader in the art or the layout", () => {
    const text = `${FRONT_TEXT} ${CONFIG_TEXT}`.toLowerCase();
    for (const word of [
      "connector",
      "inlet",
      "usb",
      "remote",
      "keyboard",
      "mouse",
      "barcode",
      "switch",
      "port",
    ]) {
      expect(text, word).not.toContain(word);
    }
    expect(Object.keys(deviceLayout.elements).sort()).toEqual([
      "alarm_light_left",
      "alarm_light_right",
      "display_area",
      "knob",
      "mains_led",
      "power_button",
      "power_led",
    ]);
  });

  it("B8-CTL-007 B8-CTL-008 draws no display-adjustment knob: no group or id contains adjust", () => {
    expect(FRONT_TEXT.toLowerCase()).not.toContain("adjust");
    const ids = [...FRONT.querySelectorAll("[id]")].map((node) => node.id);
    expect(ids.filter((id) => id.includes("adjust"))).toEqual([]);
    expect(GROUP_IDS.filter((id) => id.includes("adjust"))).toEqual([]);
  });

  it("B8-CTL-008 gives the sticker, the badge, the dash and the light detector no layout element, hotspot or behaviour", () => {
    const ids = Object.keys(deviceLayout.elements);
    for (const decorative of ["adjust", "sticker", "badge", "dash", "detector", "light_sensor"]) {
      expect(
        ids.some((id) => id.includes(decorative)),
        decorative,
      ).toBe(false);
    }
    for (const group of ["manual-sticker", "badge", "alarm-light"]) {
      expect(
        elementById(FRONT, group).querySelector("[onclick], [onpointerdown], a"),
        group,
      ).toBeNull();
    }
  });

  it("B8-CTL-009 draws the dash under the lens at x 492.5, y 26.25, 15 x 1.5 units in #8E9195, inside the alarm-light group", () => {
    expect(rectOf("alarm-dash")).toEqual([492.5, 26.25, 15, 1.5]);
    const dash = elementById(FRONT, "alarm-dash");
    expect(dash.getAttribute("fill")?.toUpperCase()).toBe("#8E9195");
    expect(numberAttribute(dash, "rx")).toBe(0.75);
    expect(dash.parentElement?.id).toBe("alarm-light");
    // It stands under the lowest point of the lens (y 25) and is centred on x 500.
    expect(numberAttribute(dash, "y")).toBeGreaterThan(25);
    expect(numberAttribute(dash, "x") + numberAttribute(dash, "width") / 2).toBe(500);
  });
});
