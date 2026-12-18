import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorC3FactoryProfile } from "@openresus/protocol";

import { dialPress, rotate, send, sendPatient } from "../machine/harness.test-support.js";
import { channelDisplayFrom } from "../machine/index.js";
import { freshMonitoring } from "../monitoring/channel-state.js";
import { monitoredPatient, patientWith } from "../monitoring/fixtures.test-support.js";
import { restoreCanvas } from "./canvas.test-support.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { parameterValueText } from "./parameter-values.js";
import { SCREEN_THEME } from "./theme.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

afterEach(() => {
  cleanup();
  restoreCanvas();
});

function field(screen: MonitoredScreen, id: string): Element {
  const found = screen.view.container.querySelector(
    `[data-field='${id}'][data-testid='parameter-field']`,
  );
  if (found === null) {
    throw new Error(`No field ${id}`);
  }
  return found;
}

function textsOf(screen: MonitoredScreen, id: string): readonly string[] {
  return [...field(screen, id).querySelectorAll("text")].map((text) => text.textContent);
}

function hasBars(screen: MonitoredScreen, id: string): boolean {
  return field(screen, id).querySelector("[data-testid='no-value-bars']") !== null;
}

function beats(screen: MonitoredScreen, count: number): void {
  for (let beat = 0; beat < count; beat += 1) {
    screen.harness.clock.advanceBy(1000);
    send(screen.harness, { type: "patient.qrs", at: screen.harness.clock.now() });
  }
}

const en = createTranslator({ locale: "en", catalogues });

describe("HR, SpO2 and PR values", () => {
  it("C3-ECG-017 shows the HR value in the ECG colour 5 s after the first beat and the bars before", () => {
    const screen = monitoredScreen({});
    expect(hasBars(screen, "parameter1")).toBe(true);
    beats(screen, 4);
    expect(hasBars(screen, "parameter1")).toBe(true);
    beats(screen, 2);
    expect(textsOf(screen, "parameter1")).toContain("60");
    const value = [...field(screen, "parameter1").querySelectorAll("text")].find(
      (text) => text.textContent === "60",
    );
    expect(value?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.ecg);
  });

  it("C3-ECG-017 shows the bars again when the lead is lost", () => {
    const screen = monitoredScreen({});
    beats(screen, 6);
    sendPatient(screen.harness, patientWith());
    expect(hasBars(screen, "parameter1")).toBe(true);
  });

  it("C3-SPO-001 C3-SPO-002 shows SpO2 and PR in the SpO2 colour once the oximeter measures, and the bars with the empty pulse bar before", () => {
    const screen = monitoredScreen({});
    expect(hasBars(screen, "parameter2")).toBe(true);
    expect(hasBars(screen, "parameter3")).toBe(true);
    expect(field(screen, "parameter2").querySelector("[data-testid='pulse-bar-fill']")).toBeNull();
    screen.harness.clock.advanceBy(10_000);
    expect(textsOf(screen, "parameter2")).toContain("97");
    expect(textsOf(screen, "parameter3")).toContain("60");
    const value = [...field(screen, "parameter2").querySelectorAll("text")].find(
      (text) => text.textContent === "97",
    );
    expect(value?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.spo2);
  });

  it("C3-SPO-001 fills the pulse-signal bar from the left with the perfusion index divided by 10 %", () => {
    const screen = monitoredScreen({ vitals: { perfusionIndex: 5 } });
    screen.harness.clock.advanceBy(10_000);
    const fill = field(screen, "parameter2").querySelector("[data-testid='pulse-bar-fill']");
    expect(fill?.getAttribute("width")).toBe("11");
    expect(fill?.getAttribute("x")).toBe("150");
    sendPatient(screen.harness, monitoredPatient({ vitals: { perfusionIndex: 12 } }));
    screen.harness.clock.advanceBy(1000);
    expect(
      field(screen, "parameter2")
        .querySelector("[data-testid='pulse-bar-fill']")
        ?.getAttribute("width"),
    ).toBe("22");
  });

  it("C3-SPO-004 C3-ALM-004 replaces the crossed bell by the hourglass in the SpO2 field while the oximeter calibrates", () => {
    const screen = monitoredScreen({});
    expect(field(screen, "parameter2").querySelector("[data-symbol='hourglass']")).not.toBeNull();
    expect(field(screen, "parameter2").querySelector("[data-symbol='bell-off']")).toBeNull();
    expect(field(screen, "parameter3").querySelector("[data-symbol='bell-off']")).not.toBeNull();
    screen.harness.clock.advanceBy(10_000);
    expect(field(screen, "parameter2").querySelector("[data-symbol='hourglass']")).toBeNull();
    expect(field(screen, "parameter2").querySelector("[data-symbol='bell-off']")).not.toBeNull();
  });

  it("C3-SPO-004 shows `Oxi: Calibrating` in the status/alarm line while the oximeter calibrates", () => {
    const screen = monitoredScreen({});
    expect(screen.view.container.textContent).toContain("Oxi: Calibrating");
    screen.harness.clock.advanceBy(10_000);
    expect(screen.view.container.textContent).not.toContain("Oxi: Calibrating");
  });

  it("C3-SPO-009 shows `Oxi sensor loose` with the bars and an empty pulse bar after the sensor came off", () => {
    const screen = monitoredScreen({});
    screen.harness.clock.advanceBy(10_000);
    sendPatient(screen.harness, monitoredPatient({ attachments: { spo2Probe: false } }));
    expect(screen.view.container.textContent).toContain("Oxi sensor loose");
    expect(hasBars(screen, "parameter2")).toBe(true);
    expect(field(screen, "parameter2").querySelector("[data-testid='pulse-bar-fill']")).toBeNull();
  });
});

describe("EtCO2 value", () => {
  it("C3-CO2-001 shows `No` and `Sensor` on two lines in the value position without a sensor", () => {
    const screen = monitoredScreen({ attachments: { co2Line: false } });
    const texts = textsOf(screen, "parameter5");
    expect(texts).toContain("No");
    expect(texts).toContain("Sensor");
    expect(hasBars(screen, "parameter5")).toBe(false);
  });

  it("C3-CO2-002 shows the bars while the sensor starts and the value at the end of the first exhalation", () => {
    const screen = monitoredScreen({});
    expect(hasBars(screen, "parameter5")).toBe(true);
    expect(textsOf(screen, "parameter5")).not.toContain("Sensor");
    screen.harness.clock.advanceBy(5000);
    send(screen.harness, { type: "patient.breathEnd" });
    expect(textsOf(screen, "parameter5")).toContain("38");
  });

  it("C3-CO2-003 C3-CO2-008 shows the value in the unit of the field: an integer in mmHg, one decimal in kPa, and converts at once", () => {
    const screen = monitoredScreen({});
    screen.harness.clock.advanceBy(5000);
    send(screen.harness, { type: "patient.breathEnd" });
    rotate(screen.harness, 1, 9);
    dialPress(screen.harness);
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    const texts = textsOf(screen, "parameter5");
    expect(texts).toContain("5.1");
    expect(texts).toContain("kPa");
    expect(texts).toContain("6.7");
    expect(texts).toContain("4.0");
  });

  it("C3-CO2-003 shows the bars for a value outside 1 to 100 mmHg and while the sensor is loose", () => {
    const screen = monitoredScreen({ vitals: { etco2: 0 } });
    screen.harness.clock.advanceBy(15_000);
    expect(hasBars(screen, "parameter5")).toBe(true);
    cleanup();
    const loose = monitoredScreen({});
    loose.harness.clock.advanceBy(15_000);
    expect(textsOf(loose, "parameter5")).toContain("38");
    sendPatient(loose.harness, monitoredPatient({ attachments: { co2Line: false } }));
    expect(hasBars(loose, "parameter5")).toBe(true);
    expect(loose.view.container.textContent).toContain("CO2 sensor loose");
  });

  it("C3-CO2-004 C3-SET-058 shows no RR field: the CO2 field holds the value only", () => {
    const screen = monitoredScreen({});
    expect(screen.view.container.querySelectorAll("[data-testid='parameter-field']")).toHaveLength(
      5,
    );
    expect(screen.view.container.textContent).not.toMatch(/\bRR\b/u);
  });
});

describe("the text of a value", () => {
  const source = (mode: "monitoring" = "monitoring"): ReturnType<typeof channelDisplayFrom> =>
    channelDisplayFrom({ monitoring: freshMonitoring(monitorC3FactoryProfile), mode });

  it("C3-SCR-035 gives no text for a field without a value and none for the NIBP field", () => {
    for (const id of [
      "parameter1",
      "parameter2",
      "parameter3",
      "parameter4",
      "parameter5",
    ] as const) {
      expect(parameterValueText(id, source(), en)).toBeUndefined();
    }
  });

  it("C3-SCR-035 gives the value of each field in the unit of the field", () => {
    const channels = source();
    const withValues = {
      ...channels,
      ecg: { ...channels.ecg, hr: 72 },
      spo2: { ...channels.spo2, values: { spo2: 98, pr: 71 } },
      co2: { ...channels.co2, value: 41, unit: "kPa" as const },
    };
    expect(
      ["parameter1", "parameter2", "parameter3", "parameter5"].map((id) =>
        parameterValueText(id as "parameter1", withValues, en),
      ),
    ).toEqual(["72", "98", "71", "5.5"]);
    const czech = createTranslator({ locale: "cs", catalogues });
    expect(parameterValueText("parameter5", withValues, czech)).toBe("5,5");
  });
});
