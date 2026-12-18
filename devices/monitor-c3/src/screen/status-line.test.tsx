import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { powerOn, profileWith } from "../machine/harness.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { markupOf, renderScreen } from "./screen.test-support.js";
import { missionTimeText, timeOfDayText } from "./text-format.js";
import { ALARM_COLOURS, SCREEN_THEME } from "./theme.js";

import type { ScreenFixture } from "./screen.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

function xy(element: Element): readonly [string | null, string | null] {
  return [element.getAttribute("x"), element.getAttribute("y")];
}

function onScreen(options: Parameters<typeof renderScreen>[0] = {}): ScreenFixture {
  const fixture = renderScreen({ hooks: DEVICE_AREA_HOOKS, ...options });
  powerOn(fixture.harness);
  fixture.refresh();
  return fixture;
}

describe("status/alarm line layout", () => {
  it("C3-SCR-007 shows the patient label, the time block, the energy block and the connection icon on statusFill, with an empty telemetry area", () => {
    const screen = onScreen();
    const line = screen.byId("status-line");
    expect(line.querySelector("rect")?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.statusFill);
    expect(line.querySelector("rect")?.getAttribute("height")).toBe("25");
    expect(screen.byId("time-block")).toBeTruthy();
    expect(screen.byId("energy-block")).toBeTruthy();
    expect(screen.byId("connection-icon")).toBeTruthy();
    const xs = [...line.querySelectorAll("text")].map((text) => Number(text.getAttribute("x")));
    expect(xs.filter((x) => x > 347 && x < 436)).toEqual([]);
  });

  it("C3-SCR-008 draws the patient label Pat.ID n/a at x 6 with capitals at y 6..16, regular, in statusText", () => {
    const label = onScreen().textOf("Pat.ID n/a");
    expect(xy(label)).toEqual(["6", "17"]);
    expect(label.getAttribute("font-size")).toBe("15");
    expect(label.getAttribute("fill")).toBe("#FFFFFF");
  });

  it("C3-SCR-008 names the patient label in Czech too", () => {
    expect(onScreen({ locale: "cs" }).textOf("ID pac. n/a")).toBeTruthy();
  });

  it("C3-SCR-010 draws no telemetry symbol and leaves the area x 347..435 empty", () => {
    const screen = onScreen();
    const symbols = [...screen.byId("status-line").querySelectorAll("[data-symbol]")].map(
      (symbol) => symbol.getAttribute("data-symbol"),
    );
    expect(symbols).toEqual([
      "clock",
      "battery",
      "patient-module",
      "display-module",
      "defibrillator",
    ]);
  });
});

describe("time block", () => {
  it("C3-SCR-009 shows the clock symbol and the time of day HH:MM:SS from x 247 first after the switch-on", () => {
    const screen = onScreen();
    const block = screen.byId("time-block");
    expect(block.getAttribute("data-phase")).toBe("timeOfDay");
    expect(block.querySelector("[data-symbol]")?.getAttribute("data-symbol")).toBe("clock");
    const time = screen.textOf("16:14:21");
    expect(xy(time)).toEqual(["247", "17"]);
  });

  it("C3-SCR-009 C3-PWR-072 reads the local time of day from the injected wall clock and follows it (OQ-528)", () => {
    const screen = onScreen();
    screen.harness.clock.advanceBy(1000);
    screen.refresh();
    expect(screen.byId("time-block").textContent).toBe("16:14:22");
  });

  it("C3-PWR-072 writes the time of day in the time zone of the host, in winter and in summer time", () => {
    expect(timeOfDayText(Date.UTC(2026, 0, 1, 16, 14, 3))).toBe("17:14:03");
    expect(timeOfDayText(Date.UTC(2026, 6, 1, 16, 14, 3))).toBe("18:14:03");
    expect(timeOfDayText(Date.UTC(2026, 6, 1, 22, 0, 5))).toBe("00:00:05");
  });

  it("C3-SCR-009 switches every 5 s to the hourglass symbol with the deployment time since switch-on", () => {
    const screen = onScreen();
    screen.harness.clock.advanceBy(5000);
    screen.refresh();
    const block = screen.byId("time-block");
    expect(block.getAttribute("data-phase")).toBe("missionTime");
    expect(block.querySelector("[data-symbol]")?.getAttribute("data-symbol")).toBe("hourglass");
    expect(block.textContent).toBe("0:26");
    screen.harness.clock.advanceBy(5000);
    screen.refresh();
    expect(screen.byId("time-block").getAttribute("data-phase")).toBe("timeOfDay");
  });

  it("C3-SCR-009 writes the deployment time as m:ss below one hour and h:mm:ss from one hour", () => {
    expect(missionTimeText(21_000)).toBe("0:21");
    expect(missionTimeText(723_000)).toBe("12:03");
    expect(missionTimeText(3_599_999)).toBe("59:59");
    expect(missionTimeText(4_816_000)).toBe("1:20:16");
    expect(missionTimeText(-5)).toBe("0:00");
  });
});

describe("energy block", () => {
  it("C3-SCR-011 shows the battery symbol with four bars and the running time on battery operation", () => {
    const screen = onScreen();
    const block = screen.byId("energy-block");
    expect(block.getAttribute("data-form")).toBe("battery");
    expect(block.querySelector("[data-symbol='battery']")?.getAttribute("data-bars")).toBe("4");
    const text = screen.textOf("570 min");
    expect(xy(text)).toEqual(["467", "18"]);
  });

  it("C3-SCR-011 draws fewer bars and the recalculated running time for emptier batteries", () => {
    const setup = profileWith({
      simulation: {
        battery1: { kind: "charged", chargePercent: 50 },
        battery2: { kind: "charged", chargePercent: 50 },
        battery3: { kind: "charged", chargePercent: 50 },
      },
    });
    const screen = onScreen({ setup });
    expect(
      screen
        .byId("energy-block")
        .querySelector("[data-symbol='battery']")
        ?.getAttribute("data-bars"),
    ).toBe("2");
    expect(screen.textOf("285 min")).toBeTruthy();
  });

  it("C3-SCR-011 shows the plug with the state of charge on mains operation, with the flash while a battery charges", () => {
    const full = onScreen({ setup: profileWith({ simulation: { mains: true } }) });
    expect(full.byId("energy-block").getAttribute("data-form")).toBe("mains");
    expect(full.textOf("100 %")).toBeTruthy();
    expect(
      full
        .byId("energy-block")
        .querySelector("[data-symbol='plug']")
        ?.getAttribute("data-charging"),
    ).toBe("false");
    cleanup();
    const charging = onScreen({
      setup: profileWith({
        simulation: { mains: true, battery2: { kind: "charged", chargePercent: 70 } },
      }),
    });
    expect(
      charging
        .byId("energy-block")
        .querySelector("[data-symbol='plug']")
        ?.getAttribute("data-charging"),
    ).toBe("true");
    expect(charging.byId("energy-block").querySelector("[data-symbol='flash']")).not.toBeNull();
    expect(charging.textOf("90 %")).toBeTruthy();
  });

  it("C3-SCR-012 draws the change between the battery and the plug form in one frame, 4.5 s after mains comes on", () => {
    const screen = onScreen();
    screen.harness.actor.send({ type: "server.setMains", on: true });
    screen.harness.clock.advanceBy(4499);
    expect(screen.byId("energy-block").getAttribute("data-form")).toBe("battery");
    screen.harness.clock.advanceBy(1);
    expect(screen.byId("energy-block").getAttribute("data-form")).toBe("mains");
    expect(screen.byId("energy-block").querySelector("[data-symbol='battery']")).toBeNull();
  });

  it("C3-SCR-013 shows only values of the power model: no alarm text in the energy block", () => {
    const screen = onScreen();
    screen.harness.actor.send({ type: "msg.add", key: "batteryLow", params: {} });
    screen.refresh();
    const block = screen.byId("energy-block");
    expect(block.textContent).toBe("570 min");
    expect(screen.byId("technical-text").textContent).toContain("Battery low");
  });
});

describe("connection icon", () => {
  it("C3-SCR-014 OQ-535 is 84 x 20 px at x 545..628, y 2..21 in statusText: three symbols joined by two solid bars, static", () => {
    const screen = onScreen();
    const icon = screen.byId("connection-icon");
    const symbols = [...icon.querySelectorAll("[data-symbol]")].map((s) =>
      s.getAttribute("data-symbol"),
    );
    expect(symbols).toEqual(["patient-module", "display-module", "defibrillator"]);
    expect(icon.querySelectorAll(":scope > rect")).toHaveLength(2);
    const lefts = [...icon.querySelectorAll(":scope > rect")].map((bar) =>
      Number(bar.getAttribute("x")),
    );
    expect(Math.min(...lefts)).toBeGreaterThanOrEqual(545);
    expect(Math.max(...lefts) + 9).toBeLessThanOrEqual(629);
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    screen.harness.actor.send({ type: "msg.add", key: "co2SensorLoose", params: {} });
    expect(markupOf(screen.byId("connection-icon"))).toBe(markupOf(icon));
  });
});

describe("technical texts in the status/alarm line", () => {
  it("C3-SCR-015 draws a technical text over the left part, over the patient label and the time block, while its cause lasts", () => {
    const screen = onScreen();
    screen.harness.actor.send({ type: "msg.add", key: "co2SensorLoose", params: {} });
    screen.refresh();
    expect(screen.view.queryByText("Pat.ID n/a")).toBeNull();
    expect(screen.view.container.querySelector("[data-testid='time-block']")).toBeNull();
    expect(screen.byId("energy-block")).toBeTruthy();
    expect(screen.byId("connection-icon")).toBeTruthy();
    screen.harness.actor.send({ type: "msg.remove", key: "co2SensorLoose" });
    expect(screen.view.queryByText("Pat.ID n/a")).not.toBeNull();
  });

  it("C3-ALM-005 draws the alarm symbol, the count, the priority marks and the long text from x 26 on the priority colour over x 0..355", () => {
    const screen = onScreen();
    screen.harness.actor.send({ type: "msg.add", key: "co2SensorLoose", params: {} });
    const technical = screen.byId("technical-text");
    expect(technical.getAttribute("data-priority")).toBe("high");
    const rect = technical.querySelector("rect");
    expect(rect?.getAttribute("x")).toBe("0");
    expect(rect?.getAttribute("width")).toBe("356");
    expect(rect?.getAttribute("fill")).toBe(ALARM_COLOURS.inverted.high.fill);
    expect(technical.querySelector("[data-symbol='bell']")).not.toBeNull();
    const text = screen.textOf("(1) !!! CO2 sensor loose");
    expect(xy(text)).toEqual(["26", "17"]);
    expect(text.getAttribute("fill")).toBe("#2B2220");
  });

  it("C3-ALM-005 counts all active texts and shows the highest priority, the newest within a priority", () => {
    const screen = onScreen();
    screen.harness.actor.send({ type: "msg.add", key: "oxiCalibrating", params: {} });
    screen.harness.actor.send({ type: "msg.add", key: "ecgElectrodeLoose", params: { x: "R" } });
    expect(screen.byId("technical-text").textContent).toBe("(2) !! ECG electrode R loose");
    expect(screen.byId("technical-text").getAttribute("data-priority")).toBe("medium");
    screen.harness.actor.send({ type: "msg.add", key: "noBatteryInserted", params: {} });
    expect(screen.byId("technical-text").textContent).toBe("(3) !!! No battery inserted");
  });

  it("C3-ALM-005 uses the colours of OQ-634 in both palettes: red, yellow and blue", () => {
    expect(ALARM_COLOURS.default.high).toEqual({ fill: "#C50000", text: "#FFFFFF" });
    expect(ALARM_COLOURS.default.medium).toEqual({ fill: "#F0D040", text: "#000000" });
    expect(ALARM_COLOURS.default.low).toEqual({ fill: "#0000A5", text: "#FFFFFF" });
    expect(ALARM_COLOURS.inverted.high).toEqual({ fill: "#E89088", text: "#2B2220" });
    expect(ALARM_COLOURS.inverted.low).toEqual({ fill: "#40B0E8", text: "#002850" });
    const screen = onScreen({
      setup: { ...monitorC3FactoryProfile, display: { colours: "default" } },
    });
    screen.harness.actor.send({ type: "msg.add", key: "oxiCalibrating", params: {} });
    expect(screen.byId("technical-text").getAttribute("data-priority")).toBe("low");
    expect(screen.byId("technical-text").querySelector("rect")?.getAttribute("fill")).toBe(
      "#0000A5",
    );
  });

  it("C3-MSG-013 draws the long form of a text that has two forms, and the single form of one that has one", () => {
    const screen = onScreen();
    screen.harness.actor.send({ type: "msg.add", key: "connectTherapyElectrAlarm", params: {} });
    expect(screen.byId("technical-text").textContent).toBe("(1) !!! Connect therapy electr.");
    screen.harness.actor.send({ type: "msg.remove", key: "connectTherapyElectrAlarm" });
    screen.harness.actor.send({ type: "msg.add", key: "batteryLow", params: { slot: 1 } });
    expect(screen.byId("technical-text").textContent).toBe("(1) !!! Battery low");
  });
});
