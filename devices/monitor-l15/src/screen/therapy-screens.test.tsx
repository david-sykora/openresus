import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { powerOn, send } from "../machine/harness.test-support.js";
import { patientWith } from "./patient.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import { TILE_COLOURS } from "./theme.js";

import type { PatientOverrides } from "./patient.test-support.js";
import type { ScreenFixture } from "./screen.test-support.js";

afterEach(cleanup);

function manualScreen(overrides: PatientOverrides = {}): ScreenFixture {
  const fixture = renderScreen({ patient: patientWith(overrides) });
  powerOn(fixture.harness);
  send(fixture.harness, { type: "patient.updated", snapshot: patientWith(overrides) });
  fixture.refresh();
  return fixture;
}

function press(
  fixture: ScreenFixture,
  control: "charge" | "shock" | "energyUp" | "options" | "sync",
): void {
  send(fixture.harness, { type: `press.${control}` });
  send(fixture.harness, { type: `release.${control}` });
  fixture.refresh();
}

function advance(fixture: ScreenFixture, ms: number): void {
  fixture.harness.clock.advanceBy(ms);
  fixture.refresh();
}

function panelText(fixture: ScreenFixture): string {
  return fixture.byId("menu-panel").textContent;
}

function charged(): ScreenFixture {
  const fixture = manualScreen();
  press(fixture, "charge");
  advance(fixture, 5700);
  return fixture;
}

describe("SC-040 energy dialog", () => {
  it("L15-MAN-004 L15-MAN-019 shows the title, the label and the value with a space before J", () => {
    const fixture = manualScreen();
    press(fixture, "energyUp");
    expect(panelText(fixture)).toBe("Manual ModeSelect Biphasic Energy200 J");
  });

  it("L15-MAN-003 shows the new energy after each step", () => {
    const fixture = manualScreen();
    press(fixture, "energyUp");
    press(fixture, "energyUp");
    expect(fixture.byId("energy-box").textContent).toBe("225 J");
  });
});

describe("SC-041 charging", () => {
  it("L15-MAN-010 shows Charging to 200J, 0J at the start and the cancel line", () => {
    const fixture = manualScreen();
    press(fixture, "charge");
    expect(panelText(fixture)).toBe("Manual ModeCharging to 200J0JTo cancel, push Speed Dial");
    expect(fixture.byId("charge-fill").getAttribute("width")).toBe("0");
  });

  it("L15-MAN-010 L15-MAN-012 fills the bar and shows the stored energy while charging", () => {
    const fixture = manualScreen();
    press(fixture, "charge");
    advance(fixture, 2850);
    expect(panelText(fixture)).toContain("100J");
    expect(fixture.byId("charge-fill").getAttribute("width")).toBe("144");
    advance(fixture, 2849);
    expect(panelText(fixture)).toContain("199J");
  });

  it("L15-MAN-010 the energy tile keeps the selected energy while charging", () => {
    const fixture = manualScreen();
    press(fixture, "charge");
    expect(fixture.byId("status-bar").textContent).toContain("200J");
  });
});

describe("SC-042 charged", () => {
  it("L15-MAN-014 shows 200J Available, Push SHOCK button! and the cancel line", () => {
    expect(panelText(charged())).toBe(
      "Manual Mode200J AvailablePush SHOCK button!To cancel, push Speed Dial",
    );
  });

  it("L15-MAN-014 flashes the triangle 0.47 s on and 0.47 s off from the charge complete", () => {
    const fixture = charged();
    const on = (): string | null => fixture.byId("shock-triangle").getAttribute("data-on");
    expect(on()).toBe("true");
    advance(fixture, 469);
    expect(on()).toBe("true");
    advance(fixture, 1);
    expect(on()).toBe("false");
    advance(fixture, 470);
    expect(on()).toBe("true");
  });

  it("L15-MAN-014 draws the shock symbol box", () => {
    const fixture = charged();
    expect(fixture.byId("shock-symbol")).toBeDefined();
    expect(fixture.byId("shock-symbol-box")).toBeDefined();
  });
});

describe("SC-043 discharge and SC-044 energy delivered", () => {
  it("L15-MAN-021 OQ-282 dims the whole screen for 0.3 s while the charged panel stays", () => {
    const fixture = charged();
    expect(fixture.view.queryByTestId("discharge-dim")).toBeNull();
    press(fixture, "shock");
    expect(fixture.byId("discharge-dim")).toBeDefined();
    expect(panelText(fixture)).toContain("Push SHOCK button!");
    advance(fixture, 299);
    expect(fixture.view.queryByTestId("discharge-dim")).not.toBeNull();
    advance(fixture, 1);
    expect(fixture.view.queryByTestId("discharge-dim")).toBeNull();
  });

  it("L15-MAN-021 L15-MAN-023 shows Energy delivered with the counter 1 in the title", () => {
    const fixture = charged();
    press(fixture, "shock");
    advance(fixture, 300);
    expect(panelText(fixture)).toBe("Manual Mode1Energy delivered");
    expect(fixture.byId("shock-counter").textContent).toBe("1");
  });

  it("L15-MAN-021 closes the panel after 2.5 s", () => {
    const fixture = charged();
    press(fixture, "shock");
    advance(fixture, 300 + 2499);
    expect(fixture.view.queryByTestId("menu-panel")).not.toBeNull();
    advance(fixture, 1);
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
  });

  it("L15-MAN-023 counts the second shock", () => {
    const fixture = charged();
    press(fixture, "shock");
    advance(fixture, 2800);
    press(fixture, "charge");
    advance(fixture, 5700);
    press(fixture, "shock");
    advance(fixture, 300);
    expect(fixture.byId("shock-counter").textContent).toBe("2");
  });

  it("L15-MAN-027 shows grey batteries and an empty energy tile for the first 1.0 s of Energy delivered", () => {
    const fixture = charged();
    const bolts = (): number => fixture.view.queryAllByTestId("energy-bolt").length;
    const bars = (): number => fixture.view.queryAllByTestId("battery-bar").length;
    expect(bolts()).toBe(1);
    expect(bars()).toBeGreaterThan(0);
    press(fixture, "shock");
    advance(fixture, 300);
    expect(bolts()).toBe(0);
    expect(bars()).toBe(0);
    advance(fixture, 999);
    expect(bolts()).toBe(0);
    advance(fixture, 1);
    expect(bolts()).toBe(1);
    expect(bars()).toBeGreaterThan(0);
  });

  it("L15-MAN-027 the grey battery body uses the absent colour", () => {
    const fixture = charged();
    press(fixture, "shock");
    advance(fixture, 300);
    const fills = Array.from(fixture.byId("status-bar").querySelectorAll("rect")).map((rect) =>
      rect.getAttribute("fill"),
    );
    expect(fills).toContain(TILE_COLOURS.absent);
  });
});

describe("SC-045 and SC-046 refused charge", () => {
  it("L15-MAN-011 shows Connect electrodes over the picture of the torso with flashing pads", () => {
    const fixture = manualScreen({ attachments: { pads: false } });
    press(fixture, "charge");
    expect(panelText(fixture)).toBe("Manual ModeConnect electrodes");
    const filled = (): readonly (string | null)[] =>
      fixture.view.getAllByTestId("electrode-pad").map((pad) => pad.getAttribute("data-filled"));
    expect(filled()).toEqual(["true", "true"]);
    advance(fixture, 469);
    expect(filled()).toEqual(["true", "true"]);
    advance(fixture, 1);
    expect(filled()).toEqual(["false", "false"]);
    advance(fixture, 470);
    expect(filled()).toEqual(["true", "true"]);
  });

  it("L15-MAN-017 shows Connect cable and Cannot Charge with the flashing arrow", () => {
    const fixture = manualScreen();
    send(fixture.harness, { type: "server.cableFault" });
    press(fixture, "charge");
    expect(panelText(fixture)).toBe("Manual ModeConnect cable");
    expect(fixture.text()).toContain("Cannot Charge");
    expect(fixture.byId("cable-arrow").getAttribute("data-on")).toBe("true");
    advance(fixture, 470);
    expect(fixture.byId("cable-arrow").getAttribute("data-on")).toBe("false");
  });

  it("L15-MAN-018 draws no energy tile while the cable is not connected", () => {
    const fixture = manualScreen();
    expect(fixture.view.queryAllByTestId("energy-bolt")).toHaveLength(1);
    send(fixture.harness, { type: "server.cableFault" });
    fixture.refresh();
    expect(fixture.view.queryAllByTestId("energy-bolt")).toHaveLength(0);
    send(fixture.harness, { type: "server.cableOk" });
    fixture.refresh();
    expect(fixture.view.queryAllByTestId("energy-bolt")).toHaveLength(1);
  });
});

describe("menus over therapy panels", () => {
  it("L15-SCR-128 OQ-138 draws the menu over the charged panel and the panel returns when it closes", () => {
    const fixture = charged();
    press(fixture, "options");
    expect(fixture.view.getAllByTestId("menu-panel")).toHaveLength(2);
    send(fixture.harness, { type: "press.home" });
    fixture.refresh();
    expect(fixture.view.getAllByTestId("menu-panel")).toHaveLength(1);
    expect(panelText(fixture)).toContain("Push SHOCK button!");
  });
});

describe("SC-047 synchronised discharge", () => {
  /** A charged device in Sync mode, SHOCK held and a QRS sensed: the blank screen shows. */
  function synchronised(): ScreenFixture {
    const fixture = charged();
    press(fixture, "sync");
    send(fixture.harness, { type: "press.shock" });
    advance(fixture, 20);
    send(fixture.harness, {
      type: "qrs.detected",
      at: fixture.harness.clock.now() - 20,
      qrsMs: 90,
    });
    fixture.refresh();
    return fixture;
  }

  it("L15-SYN-008 SC-047 blanks the whole screen in black, HR and SpO2 values too, on top of everything", () => {
    const fixture = synchronised();
    const blank = fixture.byId("sync-blank");
    expect(blank.getAttribute("fill")).toBe("#000000");
    expect(blank.getAttribute("width")).toBe("640");
    expect(blank.getAttribute("height")).toBe("480");
    expect(fixture.byId("home-screen").lastElementChild).toBe(blank);
  });

  it("L15-SYN-008 SC-047 blanks for 0.35 s and then Energy delivered shows with the shock counter", () => {
    const fixture = synchronised();
    advance(fixture, 349);
    expect(fixture.view.queryByTestId("sync-blank")).not.toBeNull();
    advance(fixture, 1);
    expect(fixture.view.queryByTestId("sync-blank")).toBeNull();
    expect(panelText(fixture)).toBe("Manual Mode1Energy delivered");
    expect(fixture.byId("shock-counter").textContent).toBe("1");
  });

  it("L15-SYN-008 SC-047 does not blank at the asynchronous discharge or while SHOCK is only held", () => {
    const fixture = charged();
    press(fixture, "sync");
    send(fixture.harness, { type: "press.shock" });
    fixture.refresh();
    expect(fixture.view.queryByTestId("sync-blank")).toBeNull();
    send(fixture.harness, { type: "release.shock" });
    press(fixture, "sync");
    press(fixture, "shock");
    expect(fixture.view.queryByTestId("sync-blank")).toBeNull();
    expect(fixture.view.queryByTestId("discharge-dim")).not.toBeNull();
  });
});
