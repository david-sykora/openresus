import { describe, expect, it } from "vitest";

import { deviceFrontUrl, layout, monitorD3 } from "./index.js";

describe("MonitorD3 package entry", () => {
  it("D3-SET-004 exports the definition with the three built-in profiles", () => {
    expect(Object.keys(monitorD3.setupProfiles)).toEqual([
      "factory",
      "als-training",
      "aed-training",
    ]);
  });

  it("D3-CTL-001 exports the device front image as an SVG URL", () => {
    expect(deviceFrontUrl).toMatch(/svg/);
  });

  it("D3-CTL-012 exports the generated layout with the 26 declared elements", () => {
    expect(Object.keys(layout.elements)).toHaveLength(26);
    expect(Object.keys(layout.elements)).toContain("screen");
    expect(layout.stage).toEqual({ x: 0, y: 0, width: 1301.2, height: 1080 });
    expect(monitorD3.manifest.stage).toEqual({
      width: layout.stage.width,
      height: layout.stage.height,
    });
  });
});
