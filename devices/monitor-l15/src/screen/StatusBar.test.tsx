import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { powerOn, send } from "../machine/harness.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { patientWith } from "./patient.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import { TILE_COLOURS } from "./theme.js";

import type { SetupProfile } from "../setup-profile.js";
import type { ScreenOptions } from "./screen.test-support.js";

afterEach(cleanup);

function poweredScreen(options: ScreenOptions = {}): ReturnType<typeof renderScreen> {
  const fixture = renderScreen({ patient: patientWith(), ...options });
  powerOn(fixture.harness);
  fixture.refresh();
  return fixture;
}

describe("status bar time", () => {
  it("L15-SCR-011 shows the real time and follows the clock", () => {
    const fixture = poweredScreen();
    expect(fixture.byId("status-bar").textContent).toContain("16:14:08");
    fixture.harness.clock.advanceBy(1000);
    fixture.refresh();
    expect(fixture.byId("status-bar").textContent).toContain("16:14:09");
  });

  it("L15-SCR-011 shows the time since power on in elapsed mode", () => {
    const setup = {
      ...factoryProfile,
      general: { ...factoryProfile.general, clockMode: "elapsed" },
    } as const;
    const fixture = poweredScreen({ setup });
    expect(fixture.byId("status-bar").textContent).toContain("00:00:08");
  });
});

describe("status bar tiles", () => {
  it("L15-SCR-010 leaves the heart dark while no QRS is detected", () => {
    expect(poweredScreen().view.queryByTestId("heart")).toBeNull();
  });

  it("L15-SCR-013 boxes the number of the battery in use", () => {
    expect(poweredScreen().view.getAllByTestId("well-box")).toHaveLength(1);
  });

  it("L15-SCR-013 boxes no number on auxiliary power", () => {
    const fixture = poweredScreen();
    send(fixture.harness, { type: "server.setAux", on: true });
    fixture.refresh();
    expect(fixture.view.queryAllByTestId("well-box")).toHaveLength(0);
  });

  it("L15-SCR-071 draws four green bars for a full battery", () => {
    const fixture = poweredScreen();
    send(fixture.harness, { type: "server.setBattery", well: 1, level: 100 });
    fixture.refresh();
    const green = fixture.view
      .getAllByTestId("battery-bar")
      .filter((bar) => bar.getAttribute("fill") === TILE_COLOURS.charged);
    expect(green.length).toBeGreaterThanOrEqual(4);
  });

  it("L15-SCR-071 draws a question mark for an unrecognised battery", () => {
    const fixture = poweredScreen();
    send(fixture.harness, { type: "server.setBattery", well: 2, level: "unrecognised" });
    fixture.refresh();
    expect(fixture.byId("status-bar").textContent).toContain("?");
  });

  it("L15-SCR-012 draws the wireless tile with a red cross when wireless is off", () => {
    const setup = {
      ...factoryProfile,
      transmission: { ...factoryProfile.transmission, wireless: false },
    } as const;
    expect(poweredScreen({ setup }).view.queryByTestId("wireless-disabled")).not.toBeNull();
  });

  it("L15-REP-025 shows the indicator lit (connected) while wireless is on and dark while it is off", () => {
    const withWireless = (wireless: boolean): SetupProfile => ({
      ...factoryProfile,
      transmission: { ...factoryProfile.transmission, wireless },
    });
    const lit = poweredScreen({ setup: withWireless(true) }).view.getByTestId("wireless-indicator");
    const dark = poweredScreen({ setup: withWireless(false) }).view.getByTestId(
      "wireless-indicator",
    );
    expect(lit.getAttribute("fill")).toBe(TILE_COLOURS.wirelessLit);
    expect(dark.getAttribute("fill")).toBe(TILE_COLOURS.wirelessUnlit);
  });

  it("L15-SCR-012 draws no cross when wireless is on", () => {
    const setup = {
      ...factoryProfile,
      transmission: { ...factoryProfile.transmission, wireless: true },
    } as const;
    expect(poweredScreen({ setup }).view.queryByTestId("wireless-disabled")).toBeNull();
  });

  it("L15-SCR-014 shows the selected energy with a bolt while pads are attached (L15-SCR-072)", () => {
    const fixture = poweredScreen();
    expect(fixture.view.queryByTestId("energy-bolt")).not.toBeNull();
    expect(fixture.byId("status-bar").textContent).toMatch(/\d+J/u);
  });

  it("L15-SCR-014 hides the energy tile without pads (OQ-245)", () => {
    const fixture = poweredScreen({
      patient: patientWith({ attachments: { pads: false } }),
    });
    expect(fixture.view.queryByTestId("energy-bolt")).toBeNull();
  });
});
