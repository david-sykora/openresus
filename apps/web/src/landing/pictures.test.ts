import { describe, expect, it } from "vitest";

import {
  DEVICES,
  PANEL_VIEWS,
  PictureSetError,
  deviceAspect,
  deviceSource,
  deviceSourceOfId,
  pictureLocaleOf,
  pictureUrl,
  viewSource,
} from "./pictures.js";

import type { LandingView, PictureLook } from "./pictures.js";

const VIEWS: readonly LandingView[] = [
  "session-setup",
  "panel-patient",
  "panel-devices",
  "panel-scenario",
  "panel-debriefing",
];

const LOOKS: readonly PictureLook[] = [
  { theme: "light", locale: "en" },
  { theme: "light", locale: "cs" },
  { theme: "dark", locale: "en" },
  { theme: "dark", locale: "cs" },
  { theme: "light", locale: "uk" },
  { theme: "dark", locale: "uk" },
];

describe("viewSource", () => {
  it("LN-20 gives the file of the theme and the language: all 5 views in all 6 looks exist and differ", () => {
    const seen = new Set<string>();
    for (const view of VIEWS) {
      for (const look of LOOKS) {
        const source = viewSource(view, look);
        expect(source.src).toContain(`${view}-${look.theme}-${look.locale}-640`);
        seen.add(source.src);
      }
    }
    expect(seen.size).toBe(30);
  });

  it("LN-23 FD-01 the subject of a source is the view or the device, the same in every theme and language", () => {
    expect(viewSource("panel-devices", { theme: "light", locale: "en" }).subject).toBe(
      "panel-devices",
    );
    expect(viewSource("panel-devices", { theme: "dark", locale: "cs" }).subject).toBe(
      "panel-devices",
    );
    expect(deviceSource("c3").subject).toBe("monitor-c3");
    expect(deviceSource("b8").subject).toBe("monitor-b8");
    expect(deviceSource("d3").subject).toBe("monitor-d3");
    expect(deviceSource("g1").subject).toBe("monitor-g1");
  });

  it("LN-21 the srcset holds the 640 px and the 1280 px file of the look, in that order, and never the 1800 px one", () => {
    const source = viewSource("panel-patient", { theme: "dark", locale: "cs" });
    const entries = source.srcset.split(", ");
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatch(/panel-patient-dark-cs-640\S*\.webp 640w$/u);
    expect(entries[1]).toMatch(/panel-patient-dark-cs-1280\S*\.webp 1280w$/u);
    expect(source.srcset).not.toContain("1800");
  });

  it("LN-24 the large file is the 1800 px file of the same look", () => {
    expect(viewSource("session-setup", { theme: "light", locale: "en" }).large).toMatch(
      /session-setup-light-en-1800\S*\.webp$/u,
    );
  });

  it("LN-21 a view is 1280 x 800, 16 to 10", () => {
    const { width, height } = viewSource(
      "panel-devices",
      LOOKS[0] ?? { theme: "light", locale: "en" },
    );
    expect([width, height]).toEqual([1280, 800]);
  });
});

describe("deviceSource", () => {
  it("LN-21 gives the 640 px and 1280 px file of the device, the same in every theme and language", () => {
    for (const device of DEVICES) {
      const source = deviceSource(device);
      const [small, medium] = source.srcset.split(", ");
      expect(small).toContain(`monitor-${device}-device-640`);
      expect(small).toMatch(/ 640w$/u);
      expect(medium).toContain(`monitor-${device}-device-1280`);
      expect(medium).toMatch(/ 1280w$/u);
      expect(source.srcset).not.toContain("1800");
    }
  });

  it("LN-24 the large file of a device is its 1280 px file", () => {
    for (const device of DEVICES) {
      const { large } = deviceSource(device);
      expect(large).toContain(`monitor-${device}-device-1280`);
      expect(large).toMatch(/\.webp$/u);
    }
  });

  it("LN-21 the proportions of a device are its width over its height (the files are compared in the committed-set test of the tool): MonitorB8 1280 x 1198, MonitorD3 1280 x 1062, the screen of MonitorG1 1280 x 720", () => {
    for (const device of DEVICES) {
      const { width, height } = deviceSource(device);
      expect(deviceAspect(device)).toBeCloseTo(width / height, 5);
    }
    expect(deviceAspect("c3")).toBeGreaterThan(deviceAspect("l15") * 0.8);
    expect(deviceAspect("b8")).toBeLessThan(deviceAspect("c3"));
    expect(deviceAspect("d3")).toBeLessThan(deviceAspect("c3"));
    expect(deviceAspect("d3")).toBeGreaterThan(deviceAspect("b8"));
    expect(deviceAspect("b8")).toBeCloseTo(1280 / 1198, 5);
    expect(deviceAspect("d3")).toBeCloseTo(1280 / 1062, 5);
    expect(deviceAspect("g1")).toBeCloseTo(16 / 9, 5);
    expect(deviceAspect("g1")).toBeGreaterThan(deviceAspect("c3"));
  });
});

describe("deviceSourceOfId", () => {
  it("MP-31 gives the sources of the device front for the id of every registered model, the same as deviceSource", () => {
    for (const device of DEVICES) {
      expect(deviceSourceOfId(`monitor-${device}`)).toEqual(deviceSource(device));
    }
  });

  it("MP-34 gives nothing for a model that is not in the set and for an id that is only similar", () => {
    expect(deviceSourceOfId("monitor-x9")).toBeUndefined();
    expect(deviceSourceOfId("l15")).toBeUndefined();
    expect(deviceSourceOfId("monitor-l15 ")).toBeUndefined();
    expect(deviceSourceOfId("")).toBeUndefined();
  });
});

describe("the picture set in the build", () => {
  it("LN-20 a file that is not in the build is a PictureSetError with the code PICTURE_MISSING", () => {
    expect(() => pictureUrl("panel-unknown-light-en-640.webp")).toThrow(PictureSetError);
    expect(() => pictureUrl("panel-unknown-light-en-640.webp")).toThrow(/is not in the build/u);
  });

  it("FD-01 the tabs of step 3 are Patient, Devices and Scenario and the tabs of step 2 MonitorC3, MonitorL15, MonitorB8, MonitorD3 and MonitorG1, in display order", () => {
    expect(PANEL_VIEWS).toEqual(["panel-patient", "panel-devices", "panel-scenario"]);
    expect(DEVICES).toEqual(["c3", "l15", "b8", "d3", "g1"]);
  });
});

describe("pictureLocaleOf", () => {
  it("LN-20 gives Czech for cs, Ukrainian for uk and English for every other language", () => {
    expect(pictureLocaleOf("cs")).toBe("cs");
    expect(pictureLocaleOf("uk")).toBe("uk");
    expect(pictureLocaleOf("uk-UA")).toBe("en");
    expect(pictureLocaleOf("en")).toBe("en");
    expect(pictureLocaleOf("de")).toBe("en");
    expect(pictureLocaleOf("")).toBe("en");
  });
});
