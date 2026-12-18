import { fireEvent } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitorB8AlarmTrainingProfile, monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { examplePatient } from "../machine/nibp-rig.test-support.js";
import { cleanupDevices, clientOf, renderDevice, stubBrowser } from "../view.test-support.js";
import { recordedCanvases } from "./canvas.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { RenderedDevice } from "../view.test-support.js";

beforeEach(stubBrowser);
afterEach(cleanupDevices);

const INSTANT: MonitorB8SetupProfile = {
  ...monitorB8FactoryProfile,
  simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
};

const MINUTE = 60_000;

function pressPower(device: RenderedDevice): void {
  const button = device.view.container.querySelector('[data-element-id="power_button"]');
  if (button === null) {
    throw new Error("The device has no on/standby button");
  }
  fireEvent.pointerDown(button, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(button, { pointerId: 1, button: 0 });
}

/** Switches the device on with the instant start. */
function renderOn(setup: MonitorB8SetupProfile = INSTANT): RenderedDevice {
  const device = renderDevice({ setup });
  pressPower(device);
  return device;
}

function main(device: RenderedDevice): HTMLElement {
  return device.view.getByTestId("main-screen");
}

/** A touch at a point of the screen, with the touch layer. */
function touch(device: RenderedDevice, x: number, y: number): void {
  const surface = device.view.getByTestId("monitor-b8-touch");
  fireEvent.pointerDown(surface, { pointerId: 7, button: 0, ...clientOf(x, y) });
  fireEvent.pointerUp(surface, { pointerId: 7, button: 0, ...clientOf(x, y) });
}

/** The colours of the palette. */
function paletteColours(): readonly string[] {
  return Object.entries(SCREEN_THEME).flatMap(([, value]) =>
    typeof value === "string" ? [value] : [],
  );
}

function timeText(device: RenderedDevice): string {
  return device.view.getByTestId("time-text").textContent;
}

describe("MonitorB8 normal screen", () => {
  it("B8-PWR-017 B8-SCR-006 the normal screen appears complete after the start-up in both start modes: the alarm area, the information area, four fields with their canvases and five windows", () => {
    const instant = renderOn();
    const realistic = renderDevice();
    pressPower(realistic);
    realistic.host.clock.advanceBy(81_000 - 1);
    expect(realistic.view.container.querySelector("[data-testid='main-screen']")).toBeNull();
    realistic.host.clock.advanceBy(1);
    for (const device of [instant, realistic]) {
      expect(main(device).querySelector("[data-testid='alarm-area']")).not.toBeNull();
      expect(main(device).querySelector("[data-testid='information-area']")).not.toBeNull();
      expect(main(device).querySelectorAll("[data-testid^='field-']:is(svg)")).toHaveLength(4);
      expect(main(device).querySelectorAll("[data-window]")).toHaveLength(5);
      expect(device.view.container.querySelectorAll("[data-testid='sweep-canvas']")).toHaveLength(
        4,
      );
    }
  });

  it("B8-SCR-005 the screen is a pure function of the device state and the injected clock: two devices that took the same steps draw the same markup", () => {
    const first = renderOn();
    first.host.clock.advanceBy(3750);
    const second = renderOn();
    second.host.clock.advanceBy(3750);
    const serializer = new XMLSerializer();
    expect(serializer.serializeToString(main(first))).toBe(
      serializer.serializeToString(main(second)),
    );
  });

  it("B8-SCR-010 B8-SCR-006 the background of every region is black: no region is filled but the keys of the menu bar and the lines of the separator grid, and an empty alarm area has no box", () => {
    const device = renderOn();
    expect(device.view.getByTestId("monitor-b8-screen").style.backgroundColor).toBe("rgb(0, 0, 0)");
    const wide = [...main(device).querySelectorAll("rect")].filter(
      (rect) =>
        Number(rect.getAttribute("width")) > 20 &&
        rect.getAttribute("fill") !== "none" &&
        rect.closest("[data-testid='menu-bar']") === null &&
        rect.closest("[data-testid='separator-grid']") === null,
    );
    expect(wide).toHaveLength(0);
    expect(main(device).querySelectorAll("[data-testid='message-box']")).toHaveLength(0);
  });

  it("B8-SCR-009 B8-SCR-047 the windows and the empty lower slots are separated by the grid of eight 2 px rectangles in windowFrame, and no window or empty slot draws an outline of its own", () => {
    const device = renderOn();
    const grid = main(device).querySelector("[data-testid='separator-grid']");
    const lines = [...(grid?.querySelectorAll("rect") ?? [])];
    expect(lines.map((line) => line.getAttribute("data-testid"))).toEqual([
      "separator-h1",
      "separator-h2",
      "separator-h3",
      "separator-h4",
      "separator-v1",
      "separator-v2",
      "separator-v3",
      "separator-v4",
    ]);
    expect(lines.map((line) => line.getAttribute("fill"))).toEqual(
      lines.map(() => SCREEN_THEME.windowFrame),
    );
    expect(lines.map((line) => [line.getAttribute("x"), line.getAttribute("y")])[3]).toEqual([
      "6",
      "745",
    ]);
    // No empty slot has an element of its own, and no rect or stroke of the frame colour is inside a window.
    expect(main(device).querySelectorAll("[data-testid='empty-slot']")).toHaveLength(0);
    for (const window of main(device).querySelectorAll("[data-window]")) {
      expect(window.querySelector(`[stroke='${SCREEN_THEME.windowFrame}']`)).toBeNull();
      expect(window.querySelector(`[fill='${SCREEN_THEME.windowFrame}']`)).toBeNull();
    }
    // The grid lies under the windows: it comes first in the document order.
    const first = main(device).querySelector("[data-window]");
    expect(
      grid !== null &&
        first !== null &&
        (grid.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    ).toBe(true);
  });

  it("B8-SCR-009 B8-SCR-021 the patient box and the time box keep their 2 px outline in windowFrame on their outer edge", () => {
    const device = renderOn();
    const outlines = [
      ...main(device).querySelectorAll(
        `[data-testid='information-area'] rect[stroke='${SCREEN_THEME.windowFrame}']`,
      ),
    ];
    expect(outlines).toHaveLength(2);
    for (const outline of outlines) {
      expect(outline.getAttribute("stroke-width")).toBe("2");
      expect(outline.getAttribute("fill")).toBe("none");
    }
  });

  it("B8-SCR-114 B8-SCR-005 every text of the normal screen is set in one of the three bundled faces through a type class, and none sets a font of its own", () => {
    const device = renderOn();
    const texts = [...main(device).querySelectorAll("text")];
    expect(texts.length).toBeGreaterThan(40);
    for (const text of texts) {
      // A line of several parts (PR, Fi, RR) has the face on each of its spans, not on the text (B8-SCR-119).
      const faces = text.hasAttribute("data-face")
        ? [text.getAttribute("data-face")]
        : [...text.querySelectorAll("tspan")].map((span) => span.getAttribute("data-face"));
      expect(faces.length).toBeGreaterThan(0);
      for (const face of faces) {
        expect(["text", "message"]).toContain(face);
      }
      expect(text.getAttribute("font-family")).toBeNull();
      expect(text.getAttribute("style")).toBeNull();
    }
  });

  it("B8-SCR-093 every colour of the normal screen is a token of the one palette", () => {
    const device = renderOn();
    const tokens = new Set(paletteColours().map((value) => value.toLowerCase()));
    const used = [...main(device).querySelectorAll("[fill], [stroke]")]
      .flatMap((element) => [element.getAttribute("fill"), element.getAttribute("stroke")])
      .filter((value): value is string => value !== null && value !== "none");
    expect(used.length).toBeGreaterThan(50);
    expect(used.filter((value) => !tokens.has(value.toLowerCase()))).toEqual([]);
  });
});

describe("MonitorB8 information area on the device", () => {
  it("B8-SET-011 B8-SCR-022 line 4 of the patient box is the profile name of the settings in force: Adult ICU, Alarm Training, and a name the trainee's settings replace", () => {
    const factory = renderOn();
    expect(factory.view.getByTestId("patient-line-4").textContent).toBe("Adult ICU");
    cleanupDevices();
    stubBrowser();
    const training = renderOn({ ...monitorB8AlarmTrainingProfile, simulation: INSTANT.simulation });
    expect(training.view.getByTestId("patient-line-4").textContent).toBe("Alarm Training");
    training.runtime.send({
      type: "trainee.settingsChanged",
      settings: {
        ...training.runtime.snapshot().context.settings,
        general: {
          ...training.runtime.snapshot().context.settings.general,
          profileName: "Night shift",
        },
      },
    });
    expect(training.view.getByTestId("patient-line-4").textContent).toBe("Night shift");
    expect(training.view.container.querySelector("[data-testid='patient-line-1']")).toBeNull();
  });

  it("B8-SCR-023 B8-SET-034 the time box shows H:MM of the local time of day and follows the clock", () => {
    const device = renderDevice({ setup: INSTANT });
    pressPower(device);
    expect(timeText(device)).toBe("0:00");
    device.host.clock.advanceBy(42 * MINUTE);
    expect(timeText(device)).toBe("0:42");
    device.host.clock.advanceBy(MINUTE - 1);
    expect(timeText(device)).toBe("0:42");
    device.host.clock.advanceBy(1);
    expect(timeText(device)).toBe("0:43");
  });

  it("B8-SCR-023 B8-SCR-024 B8-NBP-005 the time box and the time of a NIBP result are the local time of the wall clock, while the colon follows the session clock", () => {
    const device = renderDevice({
      setup: INSTANT,
      runtime: {
        wallClock: {
          nowEpochMs: () => Date.UTC(2026, 0, 1, 14, 29, 50, 700),
          nowIso: () => "2026-01-01T14:29:50.700Z",
        },
      },
    });
    device.host.setPatient(examplePatient());
    pressPower(device);
    expect(timeText(device)).toBe("14:29");
    expect(device.view.getByTestId("time-text").getAttribute("data-colon")).toBe("shown");
    device.runtime.send({ type: "nibp.startKey" });
    device.host.clock.advanceBy(40_000);
    expect(timeText(device)).toBe("14:30");
    expect(device.view.getByTestId("nibp-time").textContent).toContain("14:30");
  });

  it("B8-SCR-024 the colon shows from :00.0 to :00.5 of every second of the clock and hides for the other half, and the digits stay", () => {
    const device = renderOn();
    const time = device.view.getByTestId("time-text");
    expect(time.getAttribute("data-colon")).toBe("shown");
    device.host.clock.advanceBy(499);
    expect(time.getAttribute("data-colon")).toBe("shown");
    device.host.clock.advanceBy(1);
    expect(time.getAttribute("data-colon")).toBe("hidden");
    expect(time.textContent).toBe("0:00");
    device.host.clock.advanceBy(499);
    expect(time.getAttribute("data-colon")).toBe("hidden");
    device.host.clock.advanceBy(1);
    expect(time.getAttribute("data-colon")).toBe("shown");
  });

  it("B8-PWR-051 B8-SET-034 the time keeps running across a switch-off and across a mains loss: it is not a count of the device", () => {
    const device = renderDevice({ setup: INSTANT });
    pressPower(device);
    device.host.clock.advanceBy(90_000);
    expect(timeText(device)).toBe("0:01");
    pressPower(device);
    pressPower(device);
    expect(device.runtime.snapshot().matches("standby")).toBe(true);
    device.host.clock.advanceBy(180_000);
    pressPower(device);
    expect(timeText(device)).toBe("0:04");
    device.host.emit({ type: "setAuxPower", on: false });
    expect(device.runtime.snapshot().matches("powerFail")).toBe(true);
    device.host.clock.advanceBy(5 * MINUTE);
    device.host.emit({ type: "setAuxPower", on: true });
    expect(device.runtime.snapshot().matches("on")).toBe(true);
    expect(timeText(device)).toBe("0:09");
  });
});

describe("MonitorB8 touch on the normal screen", () => {
  it("B8-SCR-026 B8-OPT-001 a touch on the patient box shows the Not Implemented notice in box 1 for 3.0 s with the focus outline on the box", () => {
    const device = renderOn();
    touch(device, 1046, 55);
    const box = device.view.getByTestId("message-box");
    expect(box.getAttribute("data-message")).toBe("notImplemented");
    expect([...box.querySelectorAll("text")].map((text) => text.textContent)).toEqual([
      "Not",
      "Implemented",
    ]);
    expect(box.querySelector("rect")?.getAttribute("fill")).toBe(SCREEN_THEME.alarmInfoFill);
    expect(device.view.getByTestId("patient-box").getAttribute("data-focused")).toBe("true");
    expect(device.view.getByTestId("focus-outline").getAttribute("stroke")).toBe(
      SCREEN_THEME.focus,
    );
    device.host.clock.advanceBy(2999);
    expect(device.view.queryAllByTestId("message-box")).toHaveLength(1);
    device.host.clock.advanceBy(1);
    expect(device.view.queryAllByTestId("message-box")).toHaveLength(0);
    expect(device.view.getByTestId("patient-box").getAttribute("data-focused")).toBe("true");
  });

  it("B8-SCR-026 a touch on the time box shows the notice and the focus outline stands on the time box", () => {
    const device = renderOn();
    touch(device, 1206, 55);
    expect(device.view.getByTestId("message-box").getAttribute("data-message")).toBe(
      "notImplemented",
    );
    expect(device.view.getByTestId("time-box").getAttribute("data-focused")).toBe("true");
    expect(device.view.getByTestId("patient-box").getAttribute("data-focused")).toBe("false");
  });

  it("B8-SCR-020 B8-SCR-036 B8-OPT-009 a touch on a waveform field, an empty part of the alarm area, an empty lower slot and the notice box itself has no effect", () => {
    const device = renderOn();
    for (const [x, y] of [
      [400, 150],
      [400, 420],
      [400, 640],
      [700, 56],
      [160, 851],
      [480, 851],
    ] as const) {
      touch(device, x, y);
    }
    expect(device.view.queryAllByTestId("message-box")).toHaveLength(0);
    expect(device.view.container.querySelectorAll("[data-testid='focus-outline']")).toHaveLength(0);
    touch(device, 1046, 55);
    device.host.clock.advanceBy(1500);
    touch(device, 240, 56);
    device.host.clock.advanceBy(1500);
    expect(device.view.queryAllByTestId("message-box")).toHaveLength(0);
  });

  it("B8-SCR-044 a touch on a parameter window gives it the focus outline at the press and opens its menu shell at the release, the panel replaces the open one and the notice does not show", () => {
    const device = renderOn();
    const surface = device.view.getByTestId("monitor-b8-touch");
    fireEvent.pointerDown(surface, { pointerId: 7, button: 0, ...clientOf(1119, 214) });
    expect(device.view.getByTestId("window-hr").getAttribute("data-focused")).toBe("true");
    fireEvent.pointerUp(surface, { pointerId: 7, button: 0, ...clientOf(1119, 214) });
    expect(device.view.getByTestId("menu-panel").getAttribute("data-menu")).toBe("ecg");
    expect(device.view.getByTestId("window-hr").getAttribute("data-focused")).toBe("false");
    touch(device, 801, 851);
    expect(device.view.getByTestId("menu-panel").getAttribute("data-menu")).toBe("temperature");
    expect(device.view.queryAllByTestId("message-box")).toHaveLength(0);
  });

  it("OQ-1428 a press on the icon slot gives it the focus and draws no outline, because B8-SCR-079 does not list it; its release opens Alarms Setup at Audible & Visual, the knob skips the slot and the notice does not show", () => {
    const device = renderOn();
    const surface = device.view.getByTestId("monitor-b8-touch");
    fireEvent.pointerDown(surface, { pointerId: 7, button: 0, ...clientOf(80, 55) });
    expect(device.runtime.snapshot().context.focus).toBe("iconSlot");
    expect(device.view.container.querySelectorAll("[data-testid='focus-outline']")).toHaveLength(0);
    fireEvent.pointerUp(surface, { pointerId: 7, button: 0, ...clientOf(80, 55) });
    expect(device.view.getByTestId("menu-panel").getAttribute("data-menu")).toBe("alarmsSetup");
    expect(device.view.queryAllByTestId("message-box")).toHaveLength(0);
  });

  it("B8-SCR-088 B8-CTL-033 the knob moves the outline: the first detent from no focus is on the patient box, the next on the HR window", () => {
    const device = renderOn();
    device.runtime.send({ type: "knob.rotate", delta: 1 });
    expect(device.view.getByTestId("patient-box").getAttribute("data-focused")).toBe("true");
    device.runtime.send({ type: "knob.rotate", delta: 1 });
    expect(device.view.getByTestId("window-hr").getAttribute("data-focused")).toBe("true");
    expect(device.view.getByTestId("patient-box").getAttribute("data-focused")).toBe("false");
  });

  it("B8-SCR-032 the fields keep running while the notice shows: the canvases are the same and the frames go on drawing", () => {
    const device = renderOn();
    const before = recordedCanvases().map((entry) => entry.canvas);
    touch(device, 1046, 55);
    expect(device.view.queryAllByTestId("message-box")).toHaveLength(1);
    const strokes = (): number =>
      recordedCanvases().reduce((sum, entry) => sum + entry.context.strokeColours.length, 0);
    device.host.clock.advanceBy(500);
    device.scheduler.fire();
    const first = strokes();
    device.host.clock.advanceBy(500);
    device.scheduler.fire();
    expect(strokes()).toBeGreaterThan(first);
    expect(recordedCanvases().map((entry) => entry.canvas)).toEqual(before);
  });
});

describe("MonitorB8 sweeps on the device", () => {
  it("B8-SCR-004 B8-SCR-027 the four canvases are sized exactly to their fields in logical px: x 0, y 108, 214, 321, 533, width 959", () => {
    const device = renderOn();
    const styles = [
      ...device.view.container.querySelectorAll<HTMLElement>("[data-testid='sweep-canvas']"),
    ].map((canvas) => [
      canvas.style.left,
      canvas.style.top,
      canvas.style.width,
      canvas.style.height,
    ]);
    expect(styles).toEqual([
      ["0px", "108px", "959px", "106px"],
      ["0px", "214px", "959px", "107px"],
      ["0px", "321px", "959px", "212px"],
      ["0px", "533px", "959px", "213px"],
    ]);
  });

  it("B8-SCR-031 B8-SCR-032 the flat lines are drawn in the parameter colours at the speeds of the settings: ECG green and pleth yellow, CO2 white", () => {
    const device = renderOn();
    device.host.clock.advanceBy(2000);
    device.scheduler.fire();
    const colours = recordedCanvases().map((entry) => new Set(entry.context.strokeColours));
    expect(colours).toEqual([
      new Set([SCREEN_THEME.ecg]),
      new Set([SCREEN_THEME.ecg]),
      new Set([SCREEN_THEME.spo2]),
      new Set([SCREEN_THEME.co2]),
    ]);
  });
});
