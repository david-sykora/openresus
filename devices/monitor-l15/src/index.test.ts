import { describe, expect, it } from "vitest";

import { deviceFrontUrl, layout, monitorL15 } from "./index.js";
import { deviceLayout } from "./layout.generated.js";

const FRONT = Object.values(
  import.meta.glob<string>("../assets/device-front.svg", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");
const LAYOUT = Object.values(
  import.meta.glob<string>("../assets/layout.svg", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");

describe("MonitorL15 package entry", () => {
  it("exports the generated layout as layout", () => {
    expect(layout).toBe(deviceLayout);
    expect(layout.elements.power_button_outline.id).toBe("power_button_outline");
    expect(layout.elements.display_area.shape).toBe("rect");
  });

  it("maps the view box onto the stage 1744.17 x 1080 at the origin, which is the manifest stage, with the screen at x 316.16", () => {
    expect(layout.stage).toEqual({ x: 0, y: 0, width: 1744.17, height: 1080 });
    expect(monitorL15.manifest.stage).toEqual({
      width: layout.stage.width,
      height: layout.stage.height,
    });
    expect(layout.elements.display_area).toMatchObject({ x: 316.16, y: 127.78 });
  });

  it("exports the device front image as a URL ending in .svg", () => {
    expect(deviceFrontUrl).toMatch(/\.svg$/);
  });

  it("draws the front in the frame of the layout image and clips it to the layout view box", () => {
    expect(LAYOUT).toContain('viewBox="98 20 604 374"');
    expect(LAYOUT).toContain('xlink:href="device-front.svg"');
    expect(FRONT).toMatch(/<svg[^>]*viewBox="-6\.6316264 -144\.4220791 731\.43048 731\.43048"/u);
    expect(FRONT).toMatch(
      /<clipPath id="l15-crop"><rect x="98" y="20" width="604" height="374"\/><\/clipPath>/u,
    );
    expect(FRONT).toContain('clip-path="url(#l15-crop)"');
    expect(FRONT).not.toContain("<text");
    expect(FRONT).not.toContain("<image");
  });
});
