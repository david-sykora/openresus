import { describe, expect, it } from "vitest";

import {
  deviceMaxBytes,
  DEVICE_IDS,
  DEVICE_WIDTHS,
  SCREEN_DEVICE_IDS,
  VIEWS,
  viewMaxBytes,
  VIEW_WIDTHS,
  WEBP_MIN_QUALITY,
  WEBP_QUALITY,
  allPictures,
  deviceFileName,
  screenHeight,
  devicePictures,
  viewFileName,
  viewHeight,
  viewPictures,
} from "./picture-set.js";

describe("the picture set", () => {
  it("a view picture is named <view>-<theme>-<locale>-<width>.webp", () => {
    expect(viewFileName("panel-patient", "dark", "cs", 1280)).toBe(
      "panel-patient-dark-cs-1280.webp",
    );
    expect(viewFileName("session-setup", "light", "en", 640)).toBe(
      "session-setup-light-en-640.webp",
    );
  });

  it("the five views exist for each theme and each of the three languages in widths 640, 1280 and 1800: 90 files", () => {
    expect(VIEWS).toEqual([
      "session-setup",
      "panel-patient",
      "panel-devices",
      "panel-scenario",
      "panel-debriefing",
    ]);
    expect(VIEW_WIDTHS).toEqual([640, 1280, 1800]);
    const views = allPictures().filter((spec) => spec.kind === "view");
    expect(views).toHaveLength(5 * 2 * 3 * 3);
    expect(viewPictures("panel-scenario").map((spec) => spec.fileName)).toEqual([
      "panel-scenario-light-en-640.webp",
      "panel-scenario-light-en-1280.webp",
      "panel-scenario-light-en-1800.webp",
      "panel-scenario-light-cs-640.webp",
      "panel-scenario-light-cs-1280.webp",
      "panel-scenario-light-cs-1800.webp",
      "panel-scenario-light-uk-640.webp",
      "panel-scenario-light-uk-1280.webp",
      "panel-scenario-light-uk-1800.webp",
      "panel-scenario-dark-en-640.webp",
      "panel-scenario-dark-en-1280.webp",
      "panel-scenario-dark-en-1800.webp",
      "panel-scenario-dark-cs-640.webp",
      "panel-scenario-dark-cs-1280.webp",
      "panel-scenario-dark-cs-1800.webp",
      "panel-scenario-dark-uk-640.webp",
      "panel-scenario-dark-uk-1280.webp",
      "panel-scenario-dark-uk-1800.webp",
    ]);
  });

  it("a view is 16 to 10: 640 gives 400, 1280 gives 800, 1800 gives 1125", () => {
    expect([640, 1280, 1800].map(viewHeight)).toEqual([400, 800, 1125]);
    for (const spec of viewPictures("panel-devices")) {
      expect(spec.height).toBe(viewHeight(spec.width));
    }
  });

  it("the files are at most 35 kB at 640, 90 kB at 1280 and 160 kB at 1800", () => {
    expect(VIEW_WIDTHS.map(viewMaxBytes)).toEqual([35_000, 90_000, 160_000]);
    for (const spec of viewPictures("panel-patient")) {
      expect(spec.maxBytes).toBe(viewMaxBytes(spec.width));
    }
  });

  it("the quality starts at 0.85 and may go down to 0.75", () => {
    expect(WEBP_QUALITY).toBe(0.85);
    expect(WEBP_MIN_QUALITY).toBe(0.75);
  });

  it("a device picture is named monitor-<id>-device-<width>.webp, in widths 640 and 1280: 10 files for the five devices", () => {
    expect(deviceFileName("l15", 640)).toBe("monitor-l15-device-640.webp");
    expect(DEVICE_WIDTHS).toEqual([640, 1280]);
    expect(devicePictures("c3").map((spec) => spec.fileName)).toEqual([
      "monitor-c3-device-640.webp",
      "monitor-c3-device-1280.webp",
    ]);
    expect(devicePictures("b8").map((spec) => spec.fileName)).toEqual([
      "monitor-b8-device-640.webp",
      "monitor-b8-device-1280.webp",
    ]);
    expect(devicePictures("d3").map((spec) => spec.fileName)).toEqual([
      "monitor-d3-device-640.webp",
      "monitor-d3-device-1280.webp",
    ]);
    expect(devicePictures("g1").map((spec) => spec.fileName)).toEqual([
      "monitor-g1-device-640.webp",
      "monitor-g1-device-1280.webp",
    ]);
    expect(DEVICE_IDS).toEqual(["c3", "l15", "b8", "d3", "g1"]);
    expect(allPictures().filter((spec) => spec.kind === "device")).toHaveLength(10);
  });

  it("the picture of MonitorG1 is its screen: 640 x 360 and 1280 x 720, 16 to 9, while a front has no fixed height", () => {
    expect(SCREEN_DEVICE_IDS).toEqual(["g1"]);
    expect(screenHeight(640)).toBe(360);
    expect(screenHeight(1280)).toBe(720);
    expect(devicePictures("g1").map((spec) => [spec.width, spec.height])).toEqual([
      [640, 360],
      [1280, 720],
    ]);
    expect(devicePictures("d3").map((spec) => spec.height)).toEqual([undefined, undefined]);
  });

  it("a device front is at most 60 kB at 640 and 120 kB at 1280", () => {
    expect(DEVICE_WIDTHS.map(deviceMaxBytes)).toEqual([60_000, 120_000]);
  });

  it("the set holds 100 pictures (90 view pictures and 10 device pictures) with unique kebab-case names and none of the pictures nothing shows", () => {
    const names = allPictures().map((spec) => spec.fileName);
    expect(names).toHaveLength(100);
    expect(new Set(names).size).toBe(100);
    for (const name of names) {
      expect(name).toMatch(/^[a-z0-9-]+\.webp$/u);
      expect(name).not.toMatch(/^-|--|-\./u);
    }
    expect(names.join("\n")).not.toMatch(/device-manual|-screen|panel-evaluation/u);
  });
});
