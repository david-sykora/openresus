import { describe, expect, it } from "vitest";

import { deviceLayout } from "../layout.generated.js";
import {
  CHANNEL_AREAS,
  DIVIDER,
  HEADER_BAND_HEIGHT,
  HEADER_LABEL_X,
  HEADER_UNIT_RIGHT,
  HEART_BOX,
  MESSAGE_ROWS,
  SCREEN_SURFACE,
  STATUS_BAR,
  TILE,
  TILE_X,
  VITAL_COLUMN_WIDTH,
} from "./layout.js";
import {
  BOOT_COLOURS,
  FULL_COLOUR_PALETTE,
  HIGH_CONTRAST_PALETTE,
  MENU_COLOURS,
  TILE_COLOURS,
} from "./theme.js";
import { TEXT_STYLES } from "./typography.js";
import {
  CO2_AREA,
  HR_AREA,
  NIBP_AREA,
  PRESSURE_AREA,
  SPO2_AREA,
  VALUE_DASHES,
  VITAL_AREA_HEIGHT,
  areaHeight,
  bellTop,
} from "./vital-layout.js";

describe("screen geometry from the specification", () => {
  it("L15-SCR-001 is 640 x 480 px", () => {
    expect(SCREEN_SURFACE).toEqual({ width: 640, height: 480 });
  });

  it("L15-SCR-002 keeps the 171 x 128 mm ratio of the active area in the display area of the layout", () => {
    const display = deviceLayout.elements.display_area;
    expect(display.width / display.height).toBeCloseTo(171 / 128, 1);
    expect(SCREEN_SURFACE.width / SCREEN_SURFACE.height).toBeCloseTo(171 / 128, 1);
  });

  it("L15-SCR-016 puts channel 1 at x 126..640, y 17..160", () => {
    expect(CHANNEL_AREAS.channel1).toEqual({ x: 126, y: 17, width: 514, height: 143 });
  });

  it("L15-SCR-017 starts channel 2 at y 165 and ends it above channel 3", () => {
    const { channel2, channel3 } = CHANNEL_AREAS;
    expect(channel2.x).toBe(126);
    expect(channel2.y).toBe(165);
    expect(channel2.y + channel2.height).toBeLessThanOrEqual(channel3.y);
  });

  it("L15-SCR-018 starts channel 3 at y 285 and ends it above the message rows", () => {
    const { channel3 } = CHANNEL_AREAS;
    expect(channel3.x).toBe(126);
    expect(channel3.y).toBe(285);
    expect(channel3.y + channel3.height).toBeLessThanOrEqual(MESSAGE_ROWS.upper.y);
  });

  it("L15-SCR-019 stacks the six areas at the reference heights and draws the divider at x 124", () => {
    const heights = (["hr", "spo2", "co2", "p1", "p2", "nibp"] as const).map((id) =>
      areaHeight(id),
    );
    expect(heights).toEqual([75, 58, 58, 97, 96, 96]);
    expect(heights.reduce((sum, height) => sum + height, 0)).toBe(480);
    expect(areaHeight("temp")).toBe(areaHeight("p2"));
    expect(VITAL_COLUMN_WIDTH).toBe(124);
    expect(DIVIDER).toEqual({ x: 124, y: 16, width: 1, height: 464 });
  });

  it("L15-SCR-020 places the message rows at y 421..449 and 451..478, x 163..640", () => {
    expect(MESSAGE_ROWS.upper).toEqual({ x: 163, y: 421, width: 477, height: 28 });
    expect(MESSAGE_ROWS.lower).toEqual({ x: 163, y: 451, width: 477, height: 27 });
  });

  it("L15-SCR-010 draws the heart 17 x 13 px at x 101, y 2", () => {
    expect(HEART_BOX).toEqual({ x: 101, y: 2, width: 17, height: 13 });
  });

  it("L15-SCR-069 draws the status bar over the full width, y 0..16, in the band colour", () => {
    expect(STATUS_BAR).toEqual({ x: 0, y: 0, width: 640, height: 16 });
    expect(FULL_COLOUR_PALETTE.band).toBe("#2E2C2C");
    expect(HEADER_LABEL_X).toBe(6);
  });

  it("L15-SCR-070 draws four tiles of 50 x 45 px at y 3 with the specified x positions", () => {
    expect(TILE).toMatchObject({ y: 3, width: 50, height: 45, radius: 3, edgeHeight: 1 });
    expect(TILE_X).toEqual({ wireless: 432, well1: 484, well2: 536, energy: 588 });
    expect(TILE_COLOURS.gradientTop).toBe("#CCCAC9");
    expect(TILE_COLOURS.gradientBottom).toBe("#999996");
  });

  it("L15-SCR-014 puts the energy tile at x 588..638 (L15-SCR-072)", () => {
    expect(TILE_X.energy + TILE.width).toBe(638);
  });

  it("L15-SCR-080 gives the header label x 6 and the unit the right edge x 117", () => {
    expect(HEADER_LABEL_X).toBe(6);
    expect(HEADER_UNIT_RIGHT).toBe(117);
    expect(HEADER_BAND_HEIGHT).toBeGreaterThanOrEqual(15);
    expect(HEADER_BAND_HEIGHT).toBeLessThanOrEqual(16);
  });

  it("L15-SCR-081 right aligns the HR value at x 117 and the bell at +20", () => {
    expect(HR_AREA.valueRight).toBe(117);
    expect(bellTop("hr")).toBe(20);
  });

  it("L15-SCR-082 draws the pulse bar 10 x 34 px at x 23, +21 and the value at x 118", () => {
    expect(SPO2_AREA.pulseBar).toEqual({ x: 23, y: 21, width: 10, height: 34 });
    expect(SPO2_AREA.valueRight).toBe(118);
    expect(bellTop("spo2")).toBe(20);
  });

  it("L15-SCR-083 places the RR at x 7 and the EtCO2 at x 118", () => {
    expect(CO2_AREA).toMatchObject({ rrLeft: 7, valueRight: 118 });
    expect(bellTop("co2")).toBe(19);
  });

  it("L15-SCR-084 places systolic, diastolic and mean of the pressure areas", () => {
    expect(PRESSURE_AREA).toMatchObject({
      valueRight: 118,
      primaryBaseline: 53,
      secondaryBaseline: 91,
      meanLeft: 7,
    });
  });

  it("L15-SCR-085 places the NIBP values and the MAP at x 4", () => {
    expect(NIBP_AREA).toMatchObject({ valueRight: 118, meanLeft: 4, countdownLeft: 4 });
  });

  it("L15-SCR-086 keeps the TEMP area at the height of the P2 area", () => {
    expect(VITAL_AREA_HEIGHT.temp).toBe(VITAL_AREA_HEIGHT.p2);
  });

  it("L15-SCR-091 draws three dash bars of 9 x 4 px with 6 px gaps right aligned at x 117", () => {
    expect(VALUE_DASHES).toEqual({ count: 3, barWidth: 9, barHeight: 4, gap: 6, right: 117 });
  });
});

describe("screen typography from the specification", () => {
  it("L15-SCR-100 sets the HR value at 52 px with 37 px digits and the others at 46 px with 33 px", () => {
    expect(TEXT_STYLES.hrValue).toMatchObject({ sizePx: 52, heightPx: 37, spacingEm: 0.04 });
    expect(TEXT_STYLES.largeValue).toMatchObject({ sizePx: 46, heightPx: 33, spacingEm: 0.04 });
  });

  it("L15-SCR-101 sets the header at 13 px and the time at 14 px, spaced +0.05 em", () => {
    expect(TEXT_STYLES.header).toMatchObject({ sizePx: 13, heightPx: 9, spacingEm: 0.05 });
    expect(TEXT_STYLES.time).toMatchObject({ sizePx: 14, heightPx: 10, spacingEm: 0.05 });
  });

  it("L15-SCR-102 sets the small values at 18 px, spaced +0.03 em", () => {
    expect(TEXT_STYLES.smallValue).toMatchObject({ sizePx: 18, heightPx: 13, spacingEm: 0.03 });
  });

  it("L15-SCR-103 sets the channel labels at 15 px, spaced +0.04 em", () => {
    expect(TEXT_STYLES.channelLabel).toMatchObject({ sizePx: 15, heightPx: 11, spacingEm: 0.04 });
  });

  it("L15-SCR-104 sets the menu text at 25 px in the medium face, spaced -0.007 em", () => {
    expect(TEXT_STYLES.menuItem).toMatchObject({ face: "medium", sizePx: 25, spacingEm: -0.007 });
    expect(TEXT_STYLES.message.face).toBe("medium");
  });

  it("L15-SCR-105 sets the menu title at 26 px in the medium face", () => {
    expect(TEXT_STYLES.menuTitle).toMatchObject({ face: "medium", sizePx: 26, spacingEm: -0.007 });
  });

  it("L15-SCR-062 uses the two bundled faces and nothing else", () => {
    const faces = new Set(Object.values(TEXT_STYLES).map((style) => style.face));
    expect([...faces].sort()).toEqual(["bold", "medium"]);
  });
});

describe("screen colours from the specification", () => {
  it("L15-SCR-110 uses the full colour values", () => {
    const palette = FULL_COLOUR_PALETTE;
    expect(palette.background).toBe("#11100E");
    expect(palette.band).toBe("#2E2C2C");
    expect(palette.bandText).toBe("#E8EB08");
    expect(palette.areas.hr).toEqual({ value: "#74C62C", header: "#53BD36" });
    expect(palette.areas.spo2).toEqual({ value: "#95C0E8", header: "#92DBEB" });
    expect(palette.areas.co2).toEqual({ value: "#F69B39", header: "#F5A03C" });
    expect(palette.areas.p1.value).toBe("#E8EB08");
    expect(palette.grey).toEqual({ value: "#BEBCBA", header: "#D1D2D2" });
    expect(palette.messageBar).toBe("#2E2C2C");
    expect(palette.messageText).toBe("#E8EB08");
  });

  it("L15-SCR-111 uses the high contrast values and keeps the tiles in full colour", () => {
    const palette = HIGH_CONTRAST_PALETTE;
    expect(palette.background).toBe("#FFFFFF");
    expect(palette.band).toBe("#30335E");
    expect(palette.messageBar).toBe("#2A2F56");
    expect(palette.messageText).toBe("#FFFFFF");
    expect(palette.areas.hr.value).toBe("#000000");
    expect(palette.leadLabel).toBe("#707070");
    expect(palette.baselineDash).toBe("#B0B0B0");
    expect(palette.divider).toBe("#E0E0E0");
    expect(TILE_COLOURS.gradientTop).toBe("#CCCAC9");
  });

  it("L15-SCR-112 uses the menu and dialog values in both modes", () => {
    expect(MENU_COLOURS).toMatchObject({
      frame: "#100F0E",
      titleBar: "#2F2D2E",
      titleText: "#ECEE27",
      body: "#A7A7A6",
      text: "#100F0D",
      selectedRow: "#FFFFFF",
      highlight: "#2A3686",
      confirmBody: "#A5A6A4",
      therapyBody: "#555658",
    });
  });

  it("L15-SCR-131 draws the splash on black with a grey panel #4A4A4A", () => {
    expect(BOOT_COLOURS.splashBackground).toBe("#000000");
    expect(BOOT_COLOURS.splashPanel).toBe("#4A4A4A");
  });
});
