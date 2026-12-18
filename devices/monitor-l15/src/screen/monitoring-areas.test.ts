import { describe, expect, it } from "vitest";

import { startMachine } from "../machine/harness.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { STEADY_MONITORING, monitoringWith } from "./monitoring.test-support.js";
import { patientWith } from "./patient.test-support.js";
import { deriveVitalAreas } from "./vital-areas.js";
import { dashes, text } from "./vital-rules.js";

import type { PatientOverrides } from "./patient.test-support.js";
import type { Co2Area, HrArea, Spo2Area, VitalArea, VitalInputs } from "./vital-areas.js";

const { settings } = startMachine().actor.getSnapshot().context;

function areasFor(
  overrides: PatientOverrides,
  rest: Partial<VitalInputs> = {},
): readonly VitalArea[] {
  return deriveVitalAreas({
    patient: patientWith(overrides),
    setup: factoryProfile,
    settings,
    spo2Ready: true,
    monitoring: STEADY_MONITORING,
    nowMs: 100_000,
    nibp: undefined,
    ...rest,
  });
}

function spo2Of(overrides: PatientOverrides, rest: Partial<VitalInputs> = {}): Spo2Area {
  const area = areasFor(overrides, rest).find((entry): entry is Spo2Area => entry.id === "spo2");
  if (area === undefined) {
    throw new Error("The SpO2 area is not drawn");
  }
  return area;
}

function co2Of(overrides: PatientOverrides, rest: Partial<VitalInputs> = {}): Co2Area {
  const area = areasFor({ attachments: { co2Line: true }, ...overrides }, rest).find(
    (entry): entry is Co2Area => entry.id === "co2",
  );
  if (area === undefined) {
    throw new Error("The CO2 area is not drawn");
  }
  return area;
}

function hrOf(rest: Partial<VitalInputs>, overrides: PatientOverrides = {}): HrArea {
  const area = areasFor(overrides, rest).find((entry): entry is HrArea => entry.id === "hr");
  if (area === undefined) {
    throw new Error("The HR area is not drawn");
  }
  return area;
}

describe("SpO2 area", () => {
  it("L15-SPO-003 shows the saturation from 50 to 100 and <50 below", () => {
    expect(spo2Of({ vitals: { spo2: 100 } }).value).toEqual(text("100"));
    expect(spo2Of({ vitals: { spo2: 50 } }).value).toEqual(text("50"));
    expect(spo2Of({ vitals: { spo2: 49 } }).value).toEqual(
      text("device.monitorL15.screen.belowRange"),
    );
  });

  it("L15-SPO-004 fills the pulse strength bar in proportion to the perfusion index", () => {
    const low = spo2Of({ vitals: { perfusionIndex: 2 } }).pulseFill;
    const high = spo2Of({ vitals: { perfusionIndex: 6 } }).pulseFill;
    expect(low).toBeCloseTo(0.2, 6);
    expect(high).toBeCloseTo(0.6, 6);
    expect(spo2Of({ vitals: { perfusionIndex: 20 } }).pulseFill).toBe(1);
  });

  it("L15-SPO-005 keeps the values for the averaging time after the pulse is lost and then dashes them", () => {
    const lost = monitoringWith({ pulseLostAtMs: 90_000, averagingS: 8 });
    expect(spo2Of({}, { monitoring: lost, nowMs: 97_999 }).value).toEqual(text("98"));
    expect(spo2Of({}, { monitoring: lost, nowMs: 98_000 }).value).toEqual(dashes());
  });

  it("L15-SPO-006 shows COHb in a light blue box while the view is active", () => {
    const area = spo2Of({}, { monitoring: monitoringWith({ spo2View: "cohb" }) });
    expect(area).toMatchObject({ box: "view", parameter: "cohb", value: text("1") });
    expect(area.header).toEqual({ kind: "key", key: "device.monitorL15.menu.spo2.value.cohb" });
  });

  it("L15-SPO-006 shows MetHb in the box with its own header", () => {
    const area = spo2Of({}, { monitoring: monitoringWith({ spo2View: "methb" }) });
    expect(area).toMatchObject({ box: "view", parameter: "methb" });
    expect(area.header).toEqual({ kind: "key", key: "device.monitorL15.menu.spo2.value.methb" });
  });

  it("L15-SPO-009 shows the parameter of an advisory in a red box until the alarm is silenced", () => {
    const advisory = monitoringWith({ advisory: "methb" });
    expect(spo2Of({}, { monitoring: advisory })).toMatchObject({
      box: "advisory",
      parameter: "methb",
    });
    const silenced = monitoringWith({ advisory: "methb", advisorySilenced: true });
    expect(spo2Of({}, { monitoring: silenced }).box).toBe("none");
  });

  it("L15-SPO-009 toggles the number of an advisory every second", () => {
    const advisory = monitoringWith({ advisory: "cohb" });
    const first = spo2Of({}, { monitoring: advisory, nowMs: 100_000 }).numberDark;
    const second = spo2Of({}, { monitoring: advisory, nowMs: 100_500 }).numberDark;
    const third = spo2Of({}, { monitoring: advisory, nowMs: 101_000 }).numberDark;
    expect(first).not.toBe(second);
    expect(third).toBe(first);
  });

  it("L15-SPO-007 colours the SpO2 area in the pleth colour while the pleth is shown in a channel", () => {
    const shown = { ...settings, channel3: "spo2" } as const;
    expect(spo2Of({}, { settings: shown }).coloured).toBe(true);
    expect(spo2Of({}).coloured).toBe(false);
  });
});

describe("CO2 area and HR area", () => {
  it("L15-CO2-001 shows dashes for EtCO2 and RR while the module initializes", () => {
    const area = co2Of({}, { monitoring: monitoringWith({ co2Phase: "initializing" }) });
    expect(area.value).toEqual(dashes());
    expect(area.rr).toBe("--");
  });

  it("L15-CO2-002 shows --RR while no breath has been detected", () => {
    const area = co2Of({}, { monitoring: monitoringWith({ breaths: [] }) });
    expect(area.rr).toBe("--");
  });

  it("L15-CO2-002 shows EtCO2 and RR from the detected breaths, not from the server values", () => {
    const breaths = [
      { startedAtMs: 90_000, peakMmHg: 41, detectedAtMs: 90_100 },
      { startedAtMs: 94_000, peakMmHg: 44, detectedAtMs: 94_100 },
    ];
    const area = co2Of(
      { vitals: { etco2: 20, rr: 8 } },
      { monitoring: monitoringWith({ breaths }), nowMs: 95_000 },
    );
    expect(area.value).toEqual(text("44"));
    expect(area.rr).toBe("15");
  });

  it("L15-CO2-006 shows the server values during CPR", () => {
    const area = co2Of(
      { flags: { cprInProgress: true, cprQuality: 0.7 }, vitals: { etco2: 22, rr: 10 } },
      { monitoring: monitoringWith({ breaths: [] }) },
    );
    expect(area.value).toEqual(text("22"));
    expect(area.rr).toBe("10");
  });

  it("L15-ECG-013 heads the HR area PR (SpO2) with the pulse rate of the probe when the ECG is lost", () => {
    const area = hrOf(
      { monitoring: monitoringWith({ hrSource: "prSpo2" }) },
      { vitals: { hr: 77 } },
    );
    expect(area.header).toEqual({ kind: "key", key: "device.monitorL15.screen.header.prSpo2" });
    expect(area.value).toEqual(text("77"));
  });

  it("L15-ECG-013 shows dashes when no source gives a rate", () => {
    expect(hrOf({ monitoring: monitoringWith({ hrSource: "none" }) }).value).toEqual(dashes());
  });
});
