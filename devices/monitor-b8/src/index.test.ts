import { describe, expect, it } from "vitest";

import { deviceFrontUrl, layout, monitorB8 } from "./index.js";

describe("MonitorB8 package entry", () => {
  it("exports the definition with the three built-in profiles", () => {
    expect(Object.keys(monitorB8.setupProfiles)).toEqual([
      "factory",
      "als-training",
      "alarm-training",
    ]);
  });

  it("exports the device front image as an SVG URL (small images are inlined as data URLs)", () => {
    expect(deviceFrontUrl).toMatch(/svg/);
  });

  it("B8-CTL-012 exports the generated layout with the seven declared elements", () => {
    expect(Object.keys(layout.elements).sort()).toEqual([
      "alarm_light_left",
      "alarm_light_right",
      "display_area",
      "knob",
      "mains_led",
      "power_button",
      "power_led",
    ]);
    expect(layout.stage).toEqual({ x: 0, y: 0, width: 1153.85, height: 1080 });
    expect(monitorB8.manifest.stage).toEqual({
      width: layout.stage.width,
      height: layout.stage.height,
    });
  });
});
