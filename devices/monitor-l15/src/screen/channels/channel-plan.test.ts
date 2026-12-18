import { describe, expect, it } from "vitest";

import { settingsFromProfile } from "../../machine/context.js";
import { factoryProfile } from "../../setup-profile.js";
import { monitoringWith } from "../monitoring.test-support.js";
import { patientWith } from "../patient.test-support.js";
import { FULL_COLOUR_PALETTE, HIGH_CONTRAST_PALETTE } from "../theme.js";
import { co2ScaleMax, planChannels } from "./channel-plan.js";

import type { MonitoringView } from "../../machine/index.js";
import type { ChannelPlan, ChannelPlanInputs } from "./channel-plan.js";

const SETTINGS = settingsFromProfile(factoryProfile);

function inputsWith(
  channels: readonly [
    ChannelPlanInputs["settings"]["channel2"],
    ChannelPlanInputs["settings"]["channel3"],
  ],
  monitoring: Partial<MonitoringView> = {},
  patient: ChannelPlanInputs["patient"] = patientWith(),
): ChannelPlanInputs {
  return {
    settings: { ...SETTINGS, channel2: channels[0], channel3: channels[1] },
    monitoring: monitoringWith(monitoring),
    patient,
    palette: FULL_COLOUR_PALETTE,
  };
}

function planOf(inputs: ChannelPlanInputs, id: ChannelPlan["id"]): ChannelPlan | undefined {
  return planChannels(inputs).find((plan) => plan.id === id);
}

describe("channel plan", () => {
  it("L15-SCR-016 always draws channel 1 in its area, at 25 mm/s in the ECG colour", () => {
    const plan = planOf(inputsWith(["none", "none"]), "channel1");
    expect(plan).toMatchObject({
      kind: "ecg",
      rect: { x: 126, y: 17, width: 514, height: 143 },
      speedMmPerS: 25,
      colour: FULL_COLOUR_PALETTE.traces.ecg,
    });
  });

  it("L15-SCR-017 draws channel 2 in its area and nothing for the choice none", () => {
    expect(planOf(inputsWith(["none", "none"]), "channel2")).toBeUndefined();
    expect(planOf(inputsWith(["spo2", "none"]), "channel2")).toMatchObject({
      kind: "pleth",
      rect: { x: 126, y: 165, width: 514, height: 115 },
    });
  });

  it("L15-SCR-018 draws channel 3 in its area", () => {
    expect(planOf(inputsWith(["none", "co2"]), "channel3")).toMatchObject({
      kind: "capnogram",
      rect: { x: 126, y: 285, width: 514, height: 130 },
    });
  });

  it("L15-SCR-004 sweeps the CO2 at half the speed of the ECG and the pleth", () => {
    const inputs = inputsWith(["spo2", "co2"]);
    expect(planOf(inputs, "channel2")?.speedMmPerS).toBe(25);
    expect(planOf(inputs, "channel3")?.speedMmPerS).toBe(12.5);
  });

  it("L15-ECG-009 draws a cascade in channel 2 that follows channel 1", () => {
    const plan = planOf(inputsWith(["cascade", "none"], { ecgDisconnected: true }), "channel2");
    expect(plan).toMatchObject({ kind: "cascade", source: undefined, disconnected: true });
  });

  it("L15-SCR-037 draws the dashed baseline in channel 1 while the lead has no signal", () => {
    const plan = planOf(inputsWith(["none", "none"], { ecgDisconnected: true }), "channel1");
    expect(plan).toMatchObject({ disconnected: true, dash: { dashPx: 13, gapPx: 13 } });
  });

  it("L15-SCR-037 draws the baseline of a lead in channel 2 when an electrode of it is off", () => {
    const patient = patientWith({ attachments: { ecgLeads: { set: "limb5", off: ["LA"] } } });
    expect(planOf(inputsWith(["I", "none"], {}, patient), "channel2")?.disconnected).toBe(true);
    expect(planOf(inputsWith(["II", "none"], {}, patient), "channel2")?.disconnected).toBe(false);
  });

  it("L15-SCR-037 L15-ECG-005 draws the baseline of a chest lead in channel 2 when its electrode is off or the cable lacks it (OQ-367)", () => {
    const twelve = patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: ["V3"] } } });
    expect(planOf(inputsWith(["V3", "none"], {}, twelve), "channel2")?.disconnected).toBe(true);
    expect(planOf(inputsWith(["V4", "none"], {}, twelve), "channel2")?.disconnected).toBe(false);
    const fiveWire = patientWith({ attachments: { ecgLeads: { set: "limb5", off: [] } } });
    expect(planOf(inputsWith(["V1", "none"], {}, fiveWire), "channel2")?.disconnected).toBe(false);
    expect(planOf(inputsWith(["V3", "none"], {}, fiveWire), "channel2")?.disconnected).toBe(true);
  });

  it("L15-SCR-037 draws the baseline of the pleth while no probe is attached", () => {
    const patient = patientWith({ attachments: { spo2Probe: false } });
    expect(planOf(inputsWith(["spo2", "none"], {}, patient), "channel2")?.disconnected).toBe(true);
  });

  it("L15-SCR-090 draws the baseline in the grey of the high contrast palette", () => {
    const plan = planOf(
      { ...inputsWith(["none", "none"]), palette: HIGH_CONTRAST_PALETTE },
      "channel1",
    );
    expect(plan?.baselineColour).toBe("#B0B0B0");
  });

  it("L15-CO2-001 draws the 18 px / 18 px dashes with the sweep, not as a baseline, while the module initializes", () => {
    const plan = planOf(inputsWith(["none", "co2"], { co2Phase: "initializing" }), "channel3");
    expect(plan).toMatchObject({
      initializing: true,
      disconnected: false,
      dash: { dashPx: 18, gapPx: 18 },
      scaleMaxMmHg: 50,
    });
  });

  it("L15-CO2-001 keeps the zero of the scale at the bottom while the module initializes", () => {
    const plan = planOf(inputsWith(["none", "co2"], { co2Phase: "initializing" }), "channel3");
    expect(plan?.baselineY).toBe(128);
  });

  it("L15-SCR-092 draws the CO2 zero line thin, dim and solid before the first breath", () => {
    for (const co2Phase of ["zeroLine", "autozero"] as const) {
      const plan = planOf(inputsWith(["none", "co2"], { co2Phase }), "channel3");
      expect(plan).toMatchObject({
        initializing: false,
        disconnected: true,
        baselineColour: "#3A3A3A",
      });
      expect(plan?.dash.dashPx).toBeGreaterThan(514);
      expect(plan?.baselineY).toBe(128);
    }
  });

  it("L15-SCR-092 draws the CO2 zero line in grey in high contrast", () => {
    const plan = planOf(
      { ...inputsWith(["none", "co2"], { co2Phase: "zeroLine" }), palette: HIGH_CONTRAST_PALETTE },
      "channel3",
    );
    expect(plan?.baselineColour).toBe("#B0B0B0");
  });

  it("L15-SCR-090 draws the CO2 line without a sampling line as the 13 px / 13 px baseline", () => {
    const plan = planOf(inputsWith(["none", "co2"], { co2Phase: "lineOff" }), "channel3");
    expect(plan).toMatchObject({ disconnected: true, dash: { dashPx: 13, gapPx: 13 } });
  });

  it("L15-CO2-003 draws the trace once breaths are detected", () => {
    const plan = planOf(inputsWith(["none", "co2"], { co2Phase: "monitoring" }), "channel3");
    expect(plan?.disconnected).toBe(false);
  });

  it("L15-CO2-003 autoscale picks the smallest span that fits the EtCO2", () => {
    const monitoring = monitoringWith({ co2Scale: "autoscale" });
    expect(co2ScaleMax(monitoring, 15)).toBe(20);
    expect(co2ScaleMax(monitoring, 38)).toBe(50);
    expect(co2ScaleMax(monitoring, 46)).toBe(100);
    expect(co2ScaleMax(monitoring, null)).toBe(20);
  });

  it("L15-CO2-003 a chosen span is used as it is", () => {
    expect(co2ScaleMax(monitoringWith({ co2Scale: 100 }), 10)).toBe(100);
    expect(co2ScaleMax(monitoringWith({ co2Scale: 20 }), 40)).toBe(20);
  });

  it("L15-SPO-007 sizes the pleth for the perfusion index and keeps it for small changes", () => {
    const at = (perfusionIndex: number): number | undefined =>
      planOf(
        inputsWith(["spo2", "none"], {}, patientWith({ vitals: { perfusionIndex } })),
        "channel2",
      )?.gainPxPerUnit;
    expect(at(4.1)).toBe(at(4.5));
    expect(at(2)).toBeGreaterThan(at(4.5) ?? 0);
    expect(at(0.2)).toBe(at(1));
  });

  it("L15-SCR-063 gives equal plans for equal inputs", () => {
    const inputs = inputsWith(["spo2", "co2"]);
    expect(planChannels(inputs)).toEqual(planChannels(inputs));
  });
});
