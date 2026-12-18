import { describe, expect, it } from "vitest";

import { deviceFrontUrl, deviceLayout, templateDevice } from "./index.js";

describe("template package entry", () => {
  it("exports the definition", () => {
    expect(templateDevice.setupProfiles["factory"]).toEqual({ startsPowered: false });
  });

  it("exports the device front image as an SVG URL (small images are inlined as data URLs)", () => {
    expect(deviceFrontUrl).toMatch(/svg/);
  });

  it("declares the two hotspots the view uses in the generated layout", () => {
    expect(Object.keys(deviceLayout.elements).sort()).toEqual([
      "display_area",
      "power_button_outline",
    ]);
    expect(deviceLayout.stage.width).toBe(1920);
  });
});
