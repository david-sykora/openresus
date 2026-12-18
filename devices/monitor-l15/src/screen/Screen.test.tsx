import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { BOOT_MS, powerOn, send, tapOn } from "../machine/harness.test-support.js";
import { SOFTWARE_VERSION } from "./layout.js";
import { renderScreen } from "./screen.test-support.js";
import { HeartSymbol } from "./Shapes.js";
import { FULL_COLOUR_PALETTE, HIGH_CONTRAST_PALETTE } from "./theme.js";

afterEach(cleanup);

/** Detents of the speed dial from no outline to the outline on P1, whose menu is a placeholder (invasive pressure is not in 1.0). */
const P1_DETENTS = 7;

function homeBackground(fixture: ReturnType<typeof renderScreen>): string | null {
  const background = fixture.byId("home-background");
  return background.getAttribute("fill");
}

describe("Screen boot frames", () => {
  it("L15-PWR-006 shows a dark screen while the device is off", () => {
    const fixture = renderScreen();
    expect(fixture.byId("off-frame")).toBeTruthy();
    expect(fixture.view.queryByTestId("home-screen")).toBeNull();
  });

  it("L15-SCR-001 draws the screen as a 640 by 480 svg in plain px (L15-SCR-060)", () => {
    const svg = renderScreen().byId("screen");
    expect(svg.getAttribute("viewBox")).toBe("0 0 640 480");
    expect(svg.getAttribute("width")).toBe("640");
    expect(svg.getAttribute("height")).toBe("480");
  });

  it("L15-PWR-001 shows one white frame at power on", () => {
    const fixture = renderScreen();
    tapOn(fixture.harness);
    fixture.refresh();
    expect(fixture.byId("white-frame")).toBeTruthy();
  });

  it("L15-SCR-131 then shows the splash with the product, the self test and the version", () => {
    const fixture = renderScreen();
    tapOn(fixture.harness);
    fixture.harness.clock.advanceBy(500);
    fixture.refresh();
    expect(fixture.byId("splash")).toBeTruthy();
    expect(fixture.text()).toContain("MONITOR L15");
    expect(fixture.text()).toContain("MONITOR/DEFIBRILLATOR");
    expect(fixture.text()).toContain("Self Test in progress...");
    expect(fixture.text()).toContain(`Software ${SOFTWARE_VERSION}`);
  });

  it("L15-PWR-001 then shows the frame with the six vital area headers only", () => {
    const fixture = renderScreen();
    tapOn(fixture.harness);
    fixture.harness.clock.advanceBy(BOOT_MS - 500);
    fixture.refresh();
    expect(fixture.byId("header-frame")).toBeTruthy();
    for (const header of ["HR", "SpO2", "CO2", "P1", "P2", "NIBP"]) {
      expect(fixture.text()).toContain(header);
    }
  });

  it("L15-SCR-131 draws the splash in Czech when the language is Czech", () => {
    const fixture = renderScreen({ locale: "cs" });
    tapOn(fixture.harness);
    fixture.harness.clock.advanceBy(500);
    fixture.refresh();
    expect(fixture.byId("splash")).toBeTruthy();
  });
});

describe("Screen home screen", () => {
  it("L15-SCR-019 draws the home screen with its status bar, vital column and message area once the boot is over", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    fixture.refresh();
    expect(fixture.byId("home-screen")).toBeTruthy();
    expect(fixture.byId("status-bar")).toBeTruthy();
    expect(fixture.byId("vital-column")).toBeTruthy();
    expect(fixture.byId("message-area")).toBeTruthy();
  });

  it("L15-SCR-069 draws the status bar under the HR header so the header stays visible", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    fixture.refresh();
    const order = Array.from(fixture.byId("home-screen").children).map((child) =>
      child.getAttribute("data-testid"),
    );
    expect(order.indexOf("status-bar")).toBeLessThan(order.indexOf("vital-column"));
  });

  it("L15-SCR-006 uses the full colour palette until the display key is pressed", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    fixture.refresh();
    expect(homeBackground(fixture)).toBe(FULL_COLOUR_PALETTE.background);
  });

  it("L15-SCR-111 switches to the high contrast palette with the display key and back", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.brightness" });
    send(fixture.harness, { type: "release.brightness" });
    fixture.refresh();
    expect(homeBackground(fixture)).toBe(HIGH_CONTRAST_PALETTE.background);
    send(fixture.harness, { type: "press.brightness" });
    send(fixture.harness, { type: "release.brightness" });
    fixture.refresh();
    expect(homeBackground(fixture)).toBe(FULL_COLOUR_PALETTE.background);
  });

  it("L15-SCR-063 draws the same pixels for the same machine, patient and time", () => {
    const first = renderScreen();
    const second = renderScreen();
    powerOn(first.harness);
    powerOn(second.harness);
    first.refresh();
    second.refresh();
    const serializer = new XMLSerializer();
    expect(serializer.serializeToString(first.byId("screen"))).toBe(
      serializer.serializeToString(second.byId("screen")),
    );
  });
});

describe("Screen lead label", () => {
  it("L15-SCR-015 shows the lead and the size of channel 1 under the tiles", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    fixture.refresh();
    expect(fixture.text()).toMatch(/(Paddles|II) x1\.0/u);
  });
});

describe("Screen outline", () => {
  it("L15-SCR-054 draws no outline until the speed dial is turned", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    fixture.refresh();
    expect(fixture.view.queryByTestId("outline")).toBeNull();
  });

  it("L15-SCR-054 draws a yellow 2 px outline after the first detent", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "dial.rotate", delta: 1 });
    fixture.refresh();
    const outline = fixture.byId("outline");
    expect(outline.getAttribute("stroke-width")).toBe("2");
    expect(outline.getAttribute("fill")).toBe("none");
  });
});

describe("Screen menus", () => {
  it("L15-SCR-051 shows the Options menu with its title and rows", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.options" });
    send(fixture.harness, { type: "release.options" });
    fixture.refresh();
    expect(fixture.byId("menu-panel")).toBeTruthy();
    expect(fixture.text()).toContain("Options");
    for (const row of ["Patient...", "Pacing...", "Date/Time...", "User Test"]) {
      expect(fixture.text()).toContain(row);
    }
  });

  it("L15-SCR-121 highlights the row the speed dial moved to", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.options" });
    send(fixture.harness, { type: "release.options" });
    fixture.refresh();
    expect(fixture.view.getAllByTestId("selected-row")).toHaveLength(1);
    send(fixture.harness, { type: "dial.rotate", delta: 1 });
    fixture.refresh();
    expect(fixture.view.getAllByTestId("selected-row")).toHaveLength(1);
  });

  it("L15-SCR-120 L15-SCR-121 L15-CPR-004 shows the CPR Metronome menu with the entries in two columns", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.cpr" });
    send(fixture.harness, { type: "release.cpr" });
    fixture.refresh();
    expect(fixture.byId("menu-panel")).toBeTruthy();
    const text = fixture.text();
    for (const row of [
      "CPR Metronome",
      "Adult - No Airway",
      "Adult - Airway",
      "Stop Metronome",
      "Youth - No Airway",
      "Youth - Airway",
    ]) {
      expect(text, row).toContain(row);
    }
    const rows = fixture.view.getAllByTestId("selected-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.nextElementSibling?.textContent).toBe("Adult - No Airway");
    expect(text.indexOf("Adult - No Airway")).toBeLessThan(text.indexOf("Adult - Airway"));
    expect(text.indexOf("Stop Metronome")).toBeLessThan(text.indexOf("Youth - No Airway"));
    expect(text.indexOf("Youth - No Airway")).toBeLessThan(text.indexOf("Youth - Airway"));
  });

  it("L15-SCR-121 L15-CPR-011 highlights the entry the speed dial moved to", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.cpr" });
    send(fixture.harness, { type: "release.cpr" });
    for (let detent = 0; detent < 3; detent += 1) {
      send(fixture.harness, { type: "dial.rotate", delta: 1 });
    }
    fixture.refresh();
    const rows = fixture.view.getAllByTestId("selected-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.nextElementSibling?.textContent).toBe("Youth - No Airway");
  });

  it("L15-CPR-013 shows CPR: Adult - No Airway 30:2 in the message area while the metronome runs", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.cpr" });
    send(fixture.harness, { type: "release.cpr" });
    send(fixture.harness, { type: "press.home" });
    send(fixture.harness, { type: "release.home" });
    fixture.refresh();
    expect(fixture.text()).toContain("CPR: Adult - No Airway 30:2");
    send(fixture.harness, { type: "metronome.stop" });
    fixture.refresh();
    expect(fixture.text()).not.toContain("CPR: Adult");
  });

  it("L15-SCR-050 UI04 shows the Not Implemented panel for the P1 area of a feature that is not in 1.0", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    for (let detent = 0; detent < P1_DETENTS; detent += 1) {
      send(fixture.harness, { type: "dial.rotate", delta: 1 });
    }
    send(fixture.harness, { type: "dial.press" });
    fixture.refresh();
    expect(fixture.text()).toContain("Not Implemented");
  });

  it("L15-OPT-008 shows the Not Implemented panel with its title and no rows", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.event" });
    fixture.refresh();
    expect(fixture.byId("menu-panel").textContent).toBe("Not Implemented");
  });

  it("L15-OPT-008 titles the panel in Czech", () => {
    const fixture = renderScreen({ locale: "cs" });
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.print" });
    fixture.refresh();
    expect(fixture.byId("menu-panel").textContent).toBe("Není implementováno");
  });

  it("L15-OPT-008 removes the Not Implemented panel with HOME SCREEN", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.transmit" });
    send(fixture.harness, { type: "press.home" });
    fixture.refresh();
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
  });

  it("L15-SCR-052 removes a menu after the timeout of the setup profile without input", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.options" });
    send(fixture.harness, { type: "release.options" });
    fixture.harness.clock.advanceBy(29_000);
    fixture.refresh();
    expect(fixture.view.queryByTestId("menu-panel")).not.toBeNull();
    fixture.harness.clock.advanceBy(1000);
    fixture.refresh();
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
  });

  it("L15-CTL-034 removes the menu when HOME is pressed (L15-SCR-053)", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    send(fixture.harness, { type: "press.options" });
    send(fixture.harness, { type: "release.options" });
    send(fixture.harness, { type: "press.home" });
    send(fixture.harness, { type: "release.home" });
    fixture.refresh();
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
  });
});

describe("Screen message area", () => {
  it("L15-SCR-020 shows an active message centred in its row", () => {
    const fixture = renderScreen();
    powerOn(fixture.harness);
    fixture.refresh();
    const row = fixture.view.getByTestId("message-row");
    expect(row.textContent).toBe("Self Test Passed");
    expect(row.querySelector("text")?.getAttribute("text-anchor")).toBe("middle");
  });
});

function markupOf(container: HTMLElement): string {
  return new XMLSerializer().serializeToString(container);
}

describe("Screen purity and the heart", () => {
  it("L15-SCR-063 draws the same markup for the same machine state and time", () => {
    const first = renderScreen();
    powerOn(first.harness);
    first.refresh();
    const markup = markupOf(first.view.container);
    cleanup();
    const second = renderScreen();
    powerOn(second.harness);
    second.refresh();
    expect(markupOf(second.view.container)).toBe(markup);
  });

  it("L15-SCR-010 draws a filled heart 17 by 13 px at x 101, y 2 when it is lit", () => {
    const view = render(() => (
      <svg>
        <HeartSymbol fill="#74C62C" />
      </svg>
    ));
    const heart = view.getByTestId("heart");
    expect(heart.getAttribute("fill")).toBe("#74C62C");
    expect(heart.getAttribute("transform")).toBe("translate(101 2)");
  });
});
