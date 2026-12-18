import { fireEvent, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import {
  ASYSTOLE,
  attachedPatient,
  monitoredPatient,
  patientWith,
} from "./patient.test-support.js";
import {
  LANDSCAPE_HOST,
  PORTRAIT_HOST,
  cleanupScreens,
  renderScreen,
} from "./render.test-support.js";
import { LANDSCAPE_LAYOUT, PORTRAIT_LAYOUT } from "./screen/layout.js";
import { regionOf } from "./screen/regions.js";

import type { RecordedCanvas } from "./canvas.test-support.js";
import type { RenderedScreen } from "./render.test-support.js";
import type { RegionName, StageLayout } from "./screen/layout.js";

afterEach(cleanupScreens);

/** The regions of the `Pacing` block with the region of their positioned parent (G1-PAC-012). */
const PACE_REGIONS: readonly (readonly [RegionName, RegionName | undefined])[] = [
  ["pace.block", undefined],
  ["pace.title", "pace.block"],
  ["pace.state", "pace.block"],
  ["pace.rateWell", "pace.block"],
  ["pace.rateLabel", "pace.rateWell"],
  ["pace.rateDown", "pace.rateWell"],
  ["pace.rateValue", "pace.rateWell"],
  ["pace.rateUp", "pace.rateWell"],
  ["pace.curWell", "pace.block"],
  ["pace.curLabel", "pace.curWell"],
  ["pace.curDown", "pace.curWell"],
  ["pace.curValue", "pace.curWell"],
  ["pace.curUp", "pace.curWell"],
  ["pace.button", "pace.block"],
];

const STAGES: readonly (readonly [string, typeof LANDSCAPE_HOST, StageLayout])[] = [
  ["landscape", LANDSCAPE_HOST, LANDSCAPE_LAYOUT],
  ["portrait", PORTRAIT_HOST, PORTRAIT_LAYOUT],
];

/** The element at a region. */
function at(screen: RenderedScreen, region: string): HTMLElement {
  const element = screen.container.querySelector<HTMLElement>(`[data-region="${region}"]`);
  if (element === null) {
    throw new Error(`No element at ${region}`);
  }
  return element;
}

/** The button at a region; the element is narrowed, not asserted. */
function buttonAt(screen: RenderedScreen, region: string): HTMLButtonElement {
  const element = at(screen, region);
  if (!(element instanceof HTMLButtonElement)) {
    throw new Error(`The element at ${region} is not a button`);
  }
  return element;
}

/** Presses a control by its region. */
function press(screen: RenderedScreen, region: string): void {
  fireEvent.click(at(screen, region));
}

/** The inline boxes of the regions of the block: position and size as the layout tables gave them. */
function boxes(screen: RenderedScreen): readonly string[] {
  return PACE_REGIONS.map(([region]) => {
    const { left, top, width, height } = at(screen, region).style;
    return `${region} ${left} ${top} ${width} ${height}`;
  });
}

/** What the block shows, in one line: the state text, the two numbers and the button. */
function lookOf(screen: RenderedScreen): string {
  const button = buttonAt(screen, "pace.button");
  return [
    `state ${at(screen, "pace.state").textContent}`,
    `rate ${at(screen, "pace.rateValue").textContent}`,
    `current ${at(screen, "pace.curValue").textContent}`,
    `button ${button.textContent} ${button.disabled ? "off" : "on"} ${String(button.dataset["running"])}`,
  ].join(" | ");
}

/** A screen with every source attached, in asystole so that every pulse is the device's own. */
function paced(host = LANDSCAPE_HOST, captured = false): RenderedScreen {
  const screen = renderScreen("cs", host);
  screen.host.setPatient(
    monitoredPatient({ rhythm: ASYSTOLE, flags: { pacingCaptured: captured } }),
  );
  return screen;
}

/** The ECG canvas of a screen. */
function ecgCanvas(screen: RenderedScreen): RecordedCanvas {
  const [ecg] = screen.canvases;
  if (ecg === undefined) {
    throw new Error("The screen has no canvas");
  }
  return ecg;
}

/** The highest point (the smallest y) of everything the ECG canvas drew, in px of the band. */
function highestPoint(screen: RenderedScreen): number {
  return Math.min(
    ...ecgCanvas(screen).context.strokes.flatMap((stroke) => stroke.points.map((point) => point.y)),
  );
}

describe("MonitorG1 pacing block", () => {
  it.each(STAGES)(
    "G1-PAC-012 G1-STG-026 G1-STG-036 the %s rectangles of the block and of every control are the same off, running, captured, with and without pads and before the first snapshot",
    (_name, host, layout) => {
      const screen = renderScreen("cs", host);
      const first = boxes(screen);
      expect(first).toEqual(
        PACE_REGIONS.map(([region, parent]) => {
          const { x, y, width, height } = regionOf(layout, region);
          const origin = parent === undefined ? { x: 0, y: 0 } : regionOf(layout, parent);
          return `${region} ${String(x - origin.x)}px ${String(y - origin.y)}px ${String(width)}px ${String(height)}px`;
        }),
      );
      screen.host.setPatient(
        monitoredPatient({ rhythm: ASYSTOLE, flags: { pacingCaptured: false } }),
      );
      expect(boxes(screen)).toEqual(first);
      press(screen, "pace.button");
      expect(boxes(screen)).toEqual(first);
      screen.host.clock.advanceBy(3000);
      screen.host.setPatient(
        monitoredPatient({ rhythm: ASYSTOLE, flags: { pacingCaptured: true }, vitals: { hr: 70 } }),
      );
      screen.host.clock.advanceBy(3000);
      expect(boxes(screen)).toEqual(first);
      for (let step = 0; step < 12; step += 1) {
        press(screen, "pace.rateUp");
        press(screen, "pace.curDown");
      }
      expect(boxes(screen)).toEqual(first);
      screen.host.setPatient(patientWith({ rhythm: ASYSTOLE }));
      expect(boxes(screen)).toEqual(first);
      press(screen, "pace.button");
      expect(boxes(screen)).toEqual(first);
    },
  );

  it("G1-PAC-001 G1-PAC-005 G1-PAC-006 the state text and the button read Off and Start pacing while pacing is off and ● Running and Stop pacing while it runs", () => {
    const screen = paced();
    expect(lookOf(screen)).toBe(
      "state Vypnuto | rate 70 | current 60 | button Spustit stimulaci on false",
    );
    expect(at(screen, "pace.state").dataset["running"]).toBe("false");
    press(screen, "pace.button");
    expect(lookOf(screen)).toBe(
      "state ● Běží | rate 70 | current 60 | button Zastavit stimulaci on true",
    );
    expect(at(screen, "pace.state").dataset["running"]).toBe("true");
    press(screen, "pace.button");
    expect(lookOf(screen)).toBe(
      "state Vypnuto | rate 70 | current 60 | button Spustit stimulaci on false",
    );
    expect(screen.host.actions.filter((action) => action.type === "pacingChanged")).toMatchObject([
      { on: true },
      { on: false },
    ]);
  });

  it("G1-PAC-002 G1-PAC-003 the wells show Rate /min and Current mA with the values as whole numbers; the buttons have the names of the specification and change the values at once", () => {
    const screen = paced();
    const block = within(within(screen.container).getByRole("region", { name: "Stimulace" }));
    expect(at(screen, "pace.rateLabel").textContent).toBe("Frekvence /min");
    expect(at(screen, "pace.curLabel").textContent).toBe("Proud mA");
    fireEvent.click(block.getByRole("button", { name: "Zvýšit frekvenci" }));
    fireEvent.click(block.getByRole("button", { name: "Zvýšit proud" }));
    expect(at(screen, "pace.rateValue").textContent).toBe("80");
    expect(at(screen, "pace.curValue").textContent).toBe("65");
    fireEvent.click(block.getByRole("button", { name: "Snížit frekvenci" }));
    fireEvent.click(block.getByRole("button", { name: "Snížit proud" }));
    expect(at(screen, "pace.rateValue").textContent).toBe("70");
    expect(at(screen, "pace.curValue").textContent).toBe("60");
  });

  it("G1-PAC-004 the four stepper buttons are enabled off, running and at the ends of their ranges, and the values stay at the ends", () => {
    const screen = paced();
    const steppers = ["pace.rateDown", "pace.rateUp", "pace.curDown", "pace.curUp"];
    const enabled = (): readonly boolean[] =>
      steppers.map((region) => !buttonAt(screen, region).disabled);
    expect(enabled()).toEqual([true, true, true, true]);
    for (let step = 0; step < 12; step += 1) {
      press(screen, "pace.rateUp");
    }
    for (let step = 0; step < 41; step += 1) {
      press(screen, "pace.curUp");
    }
    expect([
      at(screen, "pace.rateValue").textContent,
      at(screen, "pace.curValue").textContent,
    ]).toEqual(["180", "200"]);
    expect(enabled()).toEqual([true, true, true, true]);
    press(screen, "pace.button");
    expect(enabled()).toEqual([true, true, true, true]);
    for (let step = 0; step < 16; step += 1) {
      press(screen, "pace.rateDown");
    }
    for (let step = 0; step < 41; step += 1) {
      press(screen, "pace.curDown");
    }
    expect([
      at(screen, "pace.rateValue").textContent,
      at(screen, "pace.curValue").textContent,
    ]).toEqual(["30", "0"]);
    expect(enabled()).toEqual([true, true, true, true]);
  });

  it("G1-PAC-001 G1-PAC-005 G1-PAC-011 G1-PLT-002 OQ-2581 before the first snapshot and without the pads the button is disabled and the state text asks for the pads; pads taken off stop the pacing", () => {
    const screen = renderScreen("cs");
    const refused =
      "state Připojte elektrody | rate 70 | current 60 | button Spustit stimulaci off false";
    expect(lookOf(screen)).toBe(refused);
    press(screen, "pace.button");
    expect(lookOf(screen)).toBe(refused);
    screen.host.setPatient(attachedPatient({ rhythm: ASYSTOLE }));
    expect(lookOf(screen)).toBe(
      "state Vypnuto | rate 70 | current 60 | button Spustit stimulaci on false",
    );
    press(screen, "pace.button");
    expect(at(screen, "pace.state").textContent).toBe("● Běží");
    screen.host.setPatient(patientWith({ rhythm: ASYSTOLE }));
    expect(lookOf(screen)).toBe(refused);
    expect(at(screen, "pace.state").dataset["running"]).toBe("false");
    expect(screen.host.actions.filter((action) => action.type === "pacingChanged")).toMatchObject([
      { on: true },
      { on: false },
    ]);
  });

  it("G1-PAC-006 G1-PLT-013 G1-PLT-033 the reports and the reported status follow the block", () => {
    const screen = paced();
    press(screen, "pace.rateUp");
    expect(screen.runtime.status().pacer).toEqual({
      on: false,
      rateBpm: 80,
      currentMa: 60,
      mode: "demand",
      paused: false,
    });
    press(screen, "pace.button");
    press(screen, "pace.curUp");
    expect(screen.runtime.status().pacer).toEqual({
      on: true,
      rateBpm: 80,
      currentMa: 65,
      mode: "demand",
      paused: false,
    });
    expect(screen.host.statuses.at(-1)).toMatchObject({ pacer: { on: true, currentMa: 65 } });
    expect(screen.host.actions.filter((action) => action.type === "pacingChanged")).toMatchObject([
      { on: true, rateBpm: 80, currentMa: 60 },
      { on: true, rateBpm: 80, currentMa: 65 },
    ]);
  });
});

describe("MonitorG1 pacing on the screen", () => {
  it("G1-PAC-010 HR and PR are the numbers of the snapshot: the paced rate the platform publishes while the heart is captured, and nothing of the set rate", () => {
    const screen = renderScreen("cs");
    screen.host.setPatient(monitoredPatient({ rhythm: ASYSTOLE, vitals: { hr: 0 } }));
    press(screen, "pace.button");
    for (let step = 0; step < 3; step += 1) {
      press(screen, "pace.rateUp");
    }
    expect(at(screen, "pace.rateValue").textContent).toBe("100");
    expect(at(screen, "ecg.number").textContent).toBe("0");
    screen.host.setPatient(
      monitoredPatient({ rhythm: ASYSTOLE, vitals: { hr: 70 }, flags: { pacingCaptured: true } }),
    );
    expect(at(screen, "ecg.number").textContent).toBe("70");
    expect(at(screen, "spo2.pulse").textContent).toBe("Puls 70 /min");
    expect(at(screen, "pace.rateValue").textContent).toBe("100");
  });

  it("G1-PAC-010 captured without a pulse: HR follows the snapshot while PR and SpO₂ read –", () => {
    const screen = renderScreen("cs");
    screen.host.setPatient(
      monitoredPatient({
        rhythm: ASYSTOLE,
        vitals: { hr: 70 },
        flags: { pacingCaptured: true, pulsePresent: false },
      }),
    );
    press(screen, "pace.button");
    expect(at(screen, "ecg.number").textContent).toBe("70");
    expect(at(screen, "spo2.pulse").textContent).toBe("Puls – /min");
    expect(at(screen, "spo2.number").textContent).toBe("–");
  });

  it("G1-PAC-008 while pacing runs the ECG trace shows the pace spike of each pulse at the top of its band; without pacing the trace of the same patient stays on its baseline", () => {
    const idle = paced();
    idle.frame();
    idle.host.clock.advanceBy(2000);
    idle.frame();
    const baselineTop = highestPoint(idle);
    expect(baselineTop).toBeGreaterThan(20);
    const screen = paced();
    screen.frame();
    press(screen, "pace.button");
    screen.host.clock.advanceBy(2000);
    screen.frame();
    expect(highestPoint(screen)).toBeLessThan(baselineTop - 10);
  });

  it("G1-PAC-008 G1-ECG-006 spikes are drawn only while the ECG source in use is available: with II and no ECG cable the band is a dashed baseline and shows no spike while pacing runs", () => {
    const screen = renderScreen("cs");
    screen.host.setPatient(attachedPatient({ rhythm: ASYSTOLE }));
    screen.frame();
    press(screen, "ecg.leadII");
    press(screen, "pace.button");
    expect(at(screen, "ecg.trace").dataset["trace"]).toBe("dashed");
    screen.host.clock.advanceBy(3000);
    screen.frame();
    expect(at(screen, "ecg.trace").dataset["trace"]).toBe("dashed");
    expect(at(screen, "pace.state").textContent).toBe("● Běží");
  });
});
