import { describe, expect, expectTypeOf, it } from "vitest";

import type { DeviceLayout, LayoutElement, LayoutRect, LayoutShape } from "./index.js";

type SampleId = "a" | "b";

describe("layout types", () => {
  it("LayoutElement is a LayoutRect with an id and a shape", () => {
    expectTypeOf<LayoutElement>().toExtend<LayoutRect>();
    expectTypeOf<LayoutElement["id"]>().toEqualTypeOf<string>();
    expectTypeOf<LayoutElement["shape"]>().toEqualTypeOf<LayoutShape>();
    expectTypeOf<LayoutShape>().toEqualTypeOf<"rect" | "ellipse">();
  });

  it("DeviceLayout requires exactly the declared element IDs", () => {
    expectTypeOf<DeviceLayout<SampleId>["elements"]>().toEqualTypeOf<
      Readonly<Record<SampleId, LayoutElement>>
    >();
    const rect: LayoutRect = { x: 0, y: 0, width: 10, height: 5 };
    const layout = {
      stage: rect,
      image: rect,
      elements: {
        a: { id: "a", ...rect, shape: "rect" },
        b: { id: "b", ...rect, shape: "ellipse" },
      },
    } satisfies DeviceLayout<SampleId>;
    expect(Object.keys(layout.elements)).toEqual(["a", "b"]);
  });
});
