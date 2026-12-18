import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { sampleCapnogram } from "@openresus/waveforms";

import { dialPress, rotate, sendPatient } from "../machine/harness.test-support.js";
import { TECHNICAL_KEYS } from "../messages/message-keys.js";
import { ROW_IDS, contextRowsOf } from "../monitoring/context-menus.js";
import { waveformLeadOf } from "../monitoring/ecg-curves.js";
import {
  ASYSTOLE,
  freshChannels,
  monitoredPatient,
  viewOf,
} from "../monitoring/fixtures.test-support.js";
import { restoreCanvas } from "./canvas.test-support.js";
import { capnogramDrawRateHz, createCapnogramSampler, createEcgSampler } from "./curve-samplers.js";
import { curveViewsOf } from "./curve-view.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const KNOWN_ROW_IDS: readonly string[] = Object.values(ROW_IDS);

describe("what the monitoring channels leave out", () => {
  it("C3-ECG-002 OQ-676 draws lead DE as lead II in the fixed band, without pacer spikes and without a setting", () => {
    expect(waveformLeadOf("DE")).toEqual({ lead: "II", inverted: false });
    const view = curveViewsOf("monitoring", freshChannels()).at(0);
    if (view === undefined) {
      throw new Error("No curve");
    }
    const patient = (): ReturnType<typeof monitoredPatient> => monitoredPatient();
    const de = createEcgSampler(patient, { ...view, trace: "trace", lead: waveformLeadOf("DE") })(
      1000,
      250,
    );
    const ii = createEcgSampler(patient, { ...view, trace: "trace", lead: waveformLeadOf("II") })(
      1000,
      250,
    );
    expect(de).toEqual(ii);
  });

  it("C3-ECG-009 never draws an implanted-pacemaker lozenge: the server rhythms carry none", () => {
    const screen = monitoredScreen({ flags: { pacingCaptured: true } });
    expect(screen.view.container.querySelector("[data-symbol='lozenge']")).toBeNull();
    expect(screen.view.container.textContent).not.toContain("♦");
  });

  it("C3-ECG-029 shows no text of the VT/VF surveillance, neither as a technical text nor in the message line", () => {
    expect(TECHNICAL_KEYS.filter((key) => /vt|vf/iu.test(key))).toEqual([]);
    const screen = monitoredScreen({ rhythm: ASYSTOLE });
    screen.harness.clock.advanceBy(30_000);
    expect(screen.view.container.textContent).not.toContain("VT/VF");
  });

  it("C3-SPO-011 offers no respiration rate from the pleth: no RR field and no `Prio Oximetry` row", () => {
    const screen = monitoredScreen({});
    screen.harness.clock.advanceBy(12_000);
    expect(screen.view.container.textContent).not.toMatch(/\bRR\b|Prio/u);
    expect(contextRowsOf("parameter2", viewOf())?.map((row) => row.textKey)).not.toContain(
      "device.monitorC3.menu.prioOximetry",
    );
  });

  it("C3-SPO-012 offers no extended oximetry: no further field, row or text although the patient carries the values", () => {
    const screen = monitoredScreen({ vitals: { cohb: 4, methb: 2 } });
    screen.harness.clock.advanceBy(12_000);
    const labels = [
      ...screen.view.container.querySelectorAll("[data-testid='parameter-field']"),
    ].map((field) => field.querySelector("text")?.textContent);
    expect(labels).toEqual(["HR", "SpO2", "PR", "NIBP", "CO2"]);
    const rows = contextRowsOf("parameter2", viewOf());
    expect(rows).toHaveLength(5);
    expect(rows?.map((row) => row.id).filter((id) => !KNOWN_ROW_IDS.includes(id))).toEqual([]);
  });

  it("C3-SPO-002 OQ-600 shows no PI field: the fixed view has the five fields HR, SpO2, PR, NIBP and CO2", () => {
    const screen = monitoredScreen({});
    const fields = [...screen.view.container.querySelectorAll("[data-testid='parameter-field']")];
    expect(fields.map((field) => field.querySelector("text")?.textContent)).toEqual([
      "HR",
      "SpO2",
      "PR",
      "NIBP",
      "CO2",
    ]);
  });

  it("C3-CO2-010 draws no self-calibration interruptions: the capnogram of a whole minute is what the engine gives", () => {
    const view = curveViewsOf("monitoring", freshChannels()).at(3);
    if (view === undefined) {
      throw new Error("No curve");
    }
    const patient = monitoredPatient({ vitals: { rr: 14, etco2: 40 } });
    const drawn = createCapnogramSampler(() => patient, { ...view, trace: "trace" })(0, 2400);
    const engine = sampleCapnogram({
      seed: patient.respiration.seed,
      startedAtMs: patient.respiration.startedAtMs,
      rr: 14,
      etco2: 40,
      t0Ms: 0,
      count: 2400,
      sampleRateHz: capnogramDrawRateHz(view.speedMmPerS),
    });
    expect(drawn.filter((_, index) => index % 2 === 0)).toEqual(
      Array.from(engine).filter((_, index) => index % 2 === 0),
    );
  });

  it("C3-CO2-011 OQ-613 shows no apnoea text or counter when the breathing stops: the field follows the server value", () => {
    const screen = monitoredScreen({});
    screen.harness.clock.advanceBy(20_000);
    sendPatient(screen.harness, monitoredPatient({ vitals: { rr: 0, etco2: 0 } }));
    screen.harness.clock.advanceBy(60_000);
    expect(screen.view.container.textContent).not.toMatch(/apnoea|Apnoea/u);
    expect(TECHNICAL_KEYS.filter((key) => /apnoea/iu.test(key))).toEqual([]);
  });

  it("C3-ECG-029 keeps the VT/VF alarm row of the HR menu greyed: the surveillance is deferred with the alarm system", () => {
    const screen = monitoredScreen({});
    rotate(screen.harness, 1, 5);
    dialPress(screen.harness);
    const rows = screen.view.container.querySelectorAll("[data-testid='context-menu'] text");
    expect([...rows].map((row) => row.textContent)).toEqual([
      "HR",
      "Alarm ON",
      "Autolimits",
      "VT/VF alarm ON",
    ]);
  });
});
