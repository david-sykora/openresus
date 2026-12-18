import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8AlarmTrainingProfile, monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { windowsOf } from "./windows.js";

import type { WindowView } from "./windows.js";

function windows(
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
  locale = "en",
): readonly WindowView[] {
  return windowsOf(settings, createTranslator({ locale, catalogues }));
}

function windowOf(id: string, settings?: MonitorB8SetupProfile): WindowView {
  const found = windows(settings).find((view) => view.id === id);
  if (found === undefined) {
    throw new Error(`No window ${id}`);
  }
  return found;
}

/** The limits of one alarm in a test. */
interface TestLimits {
  readonly enabled: boolean;
  readonly high: number | "off";
  readonly low: number | "off";
}

/** A profile with one alarm changed. */
function withAlarm(
  name: "hr" | "spo2" | "etco2" | "t1" | "nibpSys",
  limits: TestLimits,
): MonitorB8SetupProfile {
  return {
    ...monitorB8FactoryProfile,
    alarms: { ...monitorB8FactoryProfile.alarms, [name]: limits },
  };
}

describe("MonitorB8 parameter windows", () => {
  it("B8-SCR-012 B8-SCR-011 the five windows of the factory page are always drawn, in the order HR, SpO2, CO2, temperature, NIBP, with their label and unit", () => {
    expect(windows().map((view) => [view.id, view.label, view.unit])).toEqual([
      ["hr", "HR", "/min"],
      ["spo2", "SpO2", "%"],
      ["co2", "CO2", "mmHg"],
      ["temp", "T1", "°C"],
      ["nibp", "NIBP", "mmHg"],
    ]);
  });

  it("B8-SCR-038 B8-SCR-094 the windows use the parameter colours: ECG green, SpO2 yellow, CO2 white, temperature white, NIBP red", () => {
    expect(windows().map((view) => view.colour)).toEqual(["ecg", "spo2", "co2", "temp", "nibp"]);
  });

  it("B8-SCR-039 B8-SCR-118 the limits of the factory profile: 50 and 150, 90 and OFF, 30 and 45, 36.0 and 39.0 with one decimal, SYS 80 and 180", () => {
    expect(
      windows().map((view) => [view.limits.prefix, view.limits.low, view.limits.high]),
    ).toEqual([
      [undefined, { kind: "value", text: "50" }, { kind: "value", text: "150" }],
      [undefined, { kind: "value", text: "90" }, { kind: "off" }],
      [undefined, { kind: "value", text: "30" }, { kind: "value", text: "45" }],
      [undefined, { kind: "value", text: "36.0" }, { kind: "value", text: "39.0" }],
      ["SYS", { kind: "value", text: "80" }, { kind: "value", text: "180" }],
    ]);
  });

  it("B8-SCR-039 the limits are those of the settings in force: the alarm-training profile gives 60 and 100, 94 and OFF, SYS 100 and 160", () => {
    const limits = windows(monitorB8AlarmTrainingProfile).map((view) => view.limits);
    expect(limits[0]).toMatchObject({ low: { text: "60" }, high: { text: "100" } });
    expect(limits[1]).toMatchObject({ low: { text: "94" }, high: { kind: "off" } });
    expect(limits[3]).toMatchObject({ low: { text: "36.0" }, high: { text: "38.0" } });
    expect(limits[4]).toMatchObject({ prefix: "SYS", low: { text: "100" }, high: { text: "160" } });
  });

  it("B8-SCR-039 a limit that is off reads OFF on either side", () => {
    const view = windowOf("hr", withAlarm("hr", { enabled: true, high: "off", low: "off" }));
    expect(view.limits.low).toEqual({ kind: "off" });
    expect(view.limits.high).toEqual({ kind: "off" });
  });

  it("B8-SCR-118 the temperature limits have one decimal, other limits are integers", () => {
    const view = windowOf("temp", withAlarm("t1", { enabled: true, high: 38.5, low: 34 }));
    expect(view.limits).toMatchObject({ low: { text: "34.0" }, high: { text: "38.5" } });
  });

  it("B8-SCR-041 B8-ALM-096 the alarm-off symbol shows while the alarm of the parameter is off in the settings, and only for that parameter", () => {
    expect(windows().map((view) => view.alarmOff)).toEqual([false, false, false, false, false]);
    for (const [name, id] of [
      ["hr", "hr"],
      ["spo2", "spo2"],
      ["etco2", "co2"],
      ["t1", "temp"],
      ["nibpSys", "nibp"],
    ] as const) {
      const settings = withAlarm(name, { enabled: false, high: 100, low: 50 });
      expect(
        windows(settings)
          .filter((view) => view.alarmOff)
          .map((view) => view.id),
      ).toEqual([id]);
    }
  });

  it("B8-SCR-095 B8-SCR-119 every value field of the factory windows is three dashes, the PR, Fi and RR lines in their parts (prefix, number, unit): HR, SpO2 and PR, EtCO2 with Fi and RR, the temperature, and --- / --- with (---) for NIBP", () => {
    expect(windows().map((view) => view.body)).toEqual([
      { kind: "hr", value: "---", source: "ECG", heart: false },
      {
        kind: "spo2",
        value: "---",
        pulseRate: { prefix: "PR", value: "---", unit: "/min" },
        stars: 0,
        heart: false,
      },
      {
        kind: "co2",
        value: "---",
        label: "Et",
        fi: { prefix: "Fi", value: "---", unit: "" },
        rr: { prefix: "RR", value: "---", unit: "/min" },
      },
      { kind: "temp", value: "---" },
      {
        kind: "nibp",
        primary: { text: "---/---", labels: ["SYS", "DIA"] },
        secondary: { text: "(---)", labels: ["M"] },
        cuffSize: "Adult",
        bottom: {
          mode: "Manual",
          cuff: undefined,
          stat: undefined,
          bar: undefined,
          cuffField: "Cuff 000",
        },
      },
    ]);
  });

  it("B8-SCR-095 B8-SPO-001 the PR line stands only while Show Pulse Rate is on", () => {
    const off = {
      ...monitorB8FactoryProfile,
      spo2: { ...monitorB8FactoryProfile.spo2, showPulseRate: false },
    };
    expect(windowOf("spo2", off).body).toEqual({
      kind: "spo2",
      value: "---",
      pulseRate: undefined,
      stars: 0,
      heart: false,
    });
  });

  it("B8-SCR-119 B8-NBP-003 the display format (Mean) Sys/Dia swaps the lines: the larger line is (---) with M, the smaller one ---/--- with SYS and DIA", () => {
    const settings = {
      ...monitorB8FactoryProfile,
      nibp: { ...monitorB8FactoryProfile.nibp, displayFormat: "meanSysDia" },
    } as const;
    expect(windowOf("nibp", settings).body).toMatchObject({
      kind: "nibp",
      primary: { text: "(---)", labels: ["M"] },
      secondary: { text: "---/---", labels: ["SYS", "DIA"] },
    });
  });

  it("B8-TMP-001 B8-SCR-038 the temperature label is the site of the settings", () => {
    const settings = {
      ...monitorB8FactoryProfile,
      temperature: { ...monitorB8FactoryProfile.temperature, label: "Rect" },
    } as const;
    expect(windowOf("temp", settings).label).toBe("Rect");
  });

  it("B8-SCR-043 B8-SCR-045 a window of a monitor that has measured nothing has no message and no alarm box", () => {
    expect(
      windows().every(
        (view) =>
          view.message === undefined && view.alarm === undefined && view.lineAlarm === undefined,
      ),
    ).toBe(true);
  });

  it("B8-SCR-116 the texts of the windows are the same in the other languages: units and abbreviations stay, the decimal point is a point", () => {
    const czech = windows(monitorB8FactoryProfile, "cs");
    const ukrainian = windows(monitorB8FactoryProfile, "uk");
    expect(czech.map((view) => view.limits.low)).toEqual(windows().map((view) => view.limits.low));
    expect(ukrainian.map((view) => view.label)).toEqual(windows().map((view) => view.label));
    expect(czech[3]?.limits.high).toEqual({ kind: "value", text: "39.0" });
    expect(czech[1]?.limits.high).toEqual({ kind: "off" });
  });
});
