import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { click, profileWith } from "../machine/harness.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { fieldRect, slotCentre } from "./geometry.js";
import { advanceScreen, basicScreen, placementScreen } from "./pacer-screen-rig.test-support.js";
import { PACER_THEME } from "./pacer-theme.js";
import { SCREEN_THEME } from "./theme.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { ScreenOptions } from "./screen.test-support.js";
import type { PaletteName } from "./theme.js";

beforeEach(() => {
  installCanvasStub();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const PALETTES: readonly PaletteName[] = ["inverted", "default"];

function attr(element: Element | null | undefined, name: string): string | null {
  return element?.getAttribute(name) ?? null;
}

function picture(screen: MonitoredScreen): Element | null {
  return screen.view.container.querySelector("[data-testid='pacer-placement']");
}

function inPalette(palette: PaletteName): ScreenOptions {
  return { setup: profileWith({ display: { colours: palette } }) };
}

function instruction(screen: MonitoredScreen): string | null | undefined {
  return screen.byId("instruction-line").querySelector("text")?.textContent;
}

describe("the electrode placement picture", () => {
  it("C3-PAC-004 draws the window x 121..520, y 160..388 with a 1 px frame in the panel colour over curve field 1, curve field 2 and the panel above the divider", () => {
    for (const palette of PALETTES) {
      const screen = placementScreen(undefined, inPalette(palette));
      const window = screen.byId("pacer-placement-window");
      expect(
        ["x", "y", "width", "height", "stroke", "stroke-width", "fill"].map((name) =>
          attr(window, name),
        ),
      ).toEqual([
        "121.5",
        "160.5",
        "399",
        "228",
        entryOf(SCREEN_THEME, palette).pacerFill,
        "1",
        entryOf(PACER_THEME, palette).placement.window,
      ]);
      const first = fieldRect("curve1");
      const second = fieldRect("curve2");
      expect(160).toBeLessThan(first.y + first.height);
      expect(160 + 229).toBeGreaterThan(second.y + second.height);
      expect(160 + 229).toBeLessThan(406);
      cleanup();
    }
  });

  it("C3-PAC-004 C3-PAC-083 OQ-820 draws the front pad red and filled, the rear pad blue and hatched and a dashed cable line between them, in the colours of each palette", () => {
    for (const palette of PALETTES) {
      const screen = placementScreen(undefined, inPalette(palette));
      const colours = entryOf(PACER_THEME, palette).placement;
      const front = screen.byId("pacer-front-pad");
      const rear = screen.byId("pacer-rear-pad");
      const cable = screen.byId("pacer-cable");
      expect(attr(front, "fill")).toBe(colours.frontPad);
      expect(attr(rear, "stroke")).toBe(colours.rearPad);
      expect(attr(rear, "fill")).toMatch(/^url\(#.+\)$/u);
      const hatch = screen.byId("pacer-placement").querySelector("pattern path");
      expect(attr(hatch, "stroke")).toBe(colours.rearPad);
      expect(attr(cable, "stroke-dasharray")).toBe("6 4");
      expect(attr(screen.byId("pacer-placement-drawing"), "stroke")).toBe(colours.lines);
      expect(colours.frontPad).toBe(palette === "default" ? "#FF0000" : "#E03020");
      cleanup();
    }
  });

  it("C3-PAC-004 puts the front pad at the level of the lower third of the sternum and the rear pad beside the spine below the left shoulder blade, joined by the cable", () => {
    const screen = placementScreen();
    const sternumBottom = 150;
    const sternumTop = 40;
    const front = screen.byId("pacer-front-pad");
    const frontCentre = Number(attr(front, "y")) + Number(attr(front, "height")) / 2;
    expect(frontCentre).toBeGreaterThan(sternumTop + ((sternumBottom - sternumTop) * 2) / 3);
    expect(frontCentre).toBeLessThanOrEqual(sternumBottom);
    const rear = screen.byId("pacer-rear-pad");
    const left = [...screen.byId("pacer-placement").querySelectorAll("ellipse")][0] ?? null;
    const [cx, cy, rx, ry] = ["cx", "cy", "rx", "ry"].map((name) => Number(attr(left, name)));
    const spineX = 300;
    const rearLeft = Number(attr(rear, "x"));
    const rearRight = rearLeft + Number(attr(rear, "width"));
    expect(Number(attr(rear, "y"))).toBeGreaterThan((cy ?? 0) + (ry ?? 0));
    expect(rearRight).toBeLessThan(spineX);
    expect(spineX - rearRight).toBeLessThanOrEqual(20);
    expect((rearLeft + rearRight) / 2).toBeGreaterThan((cx ?? 0) - (rx ?? 0));
    expect((rearLeft + rearRight) / 2).toBeLessThan((cx ?? 0) + (rx ?? 0));
    expect(attr(screen.byId("pacer-cable"), "d")).toContain("M152,124");
  });
});

describe("when the picture is shown", () => {
  it("C3-PAC-003 C3-PAC-076 shows the picture with the instruction Recommended electrode placement and only OK in softkey 4 at the first entry after a switch-on", () => {
    const screen = placementScreen();
    expect(picture(screen)).not.toBeNull();
    expect(instruction(screen)).toBe("Recommended electrode placement");
    const texts = [...screen.byId("softkey-line").querySelectorAll("text")];
    expect(texts.map((text) => text.textContent)).toEqual(["OK"]);
    expect(attr(texts[0] ?? null, "x")).toBe(String(slotCentre(4)));
  });

  it("C3-PAC-003 shows the panel behind the picture with Pacer, DEMAND, 0mA and 70/min", () => {
    const screen = placementScreen();
    const panel = screen.byId("pacer-panel");
    expect(
      [...screen.byId("pacer-left-column").querySelectorAll("text")].map(
        (text) => text.textContent,
      ),
    ).toEqual(["Pacer", "DEMAND"]);
    expect(
      [...panel.querySelectorAll("[data-testid='pacer-value']")].map((value) => value.textContent),
    ).toEqual(["0mA", "70/min"]);
  });

  it("C3-PAC-003 PA03 closes the picture with OK and shows the basic panel; only OK closes it", () => {
    const screen = placementScreen();
    for (const key of ["soft3", "soft5", "soft7", "back", "home"] as const) {
      click(screen.harness, key);
      screen.refresh();
      expect(picture(screen)).not.toBeNull();
    }
    click(screen.harness, "soft4");
    screen.refresh();
    expect(picture(screen)).toBeNull();
    expect(instruction(screen)).toBe("Select intensity/frequency");
  });

  it("C3-PAC-003 has no timeout: the picture is still there after a minute", () => {
    const screen = placementScreen();
    advanceScreen(screen, 60_000);
    expect(picture(screen)).not.toBeNull();
    expect(instruction(screen)).toBe("Recommended electrode placement");
  });

  it("C3-PAC-003 OQ-720 counts the picture as shown as soon as it is displayed: no picture at a later entry in the same power cycle, whether OK closed it or not", () => {
    const left = placementScreen();
    click(left.harness, "monitor");
    click(left.harness, "pacer");
    left.refresh();
    expect(picture(left)).toBeNull();
    expect(instruction(left)).toBe("Select intensity/frequency");
    cleanup();
    const closed = basicScreen();
    click(closed.harness, "pacer");
    click(closed.harness, "pacer");
    closed.refresh();
    expect(picture(closed)).toBeNull();
  });

  it("C3-PAC-003 draws the picture in pacer mode only", () => {
    const screen = placementScreen();
    click(screen.harness, "monitor");
    screen.refresh();
    expect(picture(screen)).toBeNull();
    expect(screen.view.container.querySelector("[data-testid='pacer-panel']")).toBeNull();
  });

  it("C3-PAC-003 C3-PAC-081 OQ-807 keeps the picture drawn while the manual panel switches in after the Manual key, and draws it no more once the manual panel is in", () => {
    const screen = placementScreen();
    click(screen.harness, "manual");
    advanceScreen(screen, 1000);
    expect(picture(screen)).not.toBeNull();
    advanceScreen(screen, 600);
    expect(picture(screen)).toBeNull();
    expect(screen.byId("therapy-panel")).toBeTruthy();
  });
});
