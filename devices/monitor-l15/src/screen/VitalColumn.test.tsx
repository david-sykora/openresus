import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { powerOn, send } from "../machine/harness.test-support.js";
import { patientWith } from "./patient.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import { FULL_COLOUR_PALETTE } from "./theme.js";

import type { PatientOverrides } from "./patient.test-support.js";
import type { ScreenOptions } from "./screen.test-support.js";

afterEach(cleanup);

const SPO2_READY_MS = 30_000;
const HR_VALUE = FULL_COLOUR_PALETTE.areas.hr.value;
const HR_HEADER = FULL_COLOUR_PALETTE.areas.hr.header;
const SPO2_VALUE = FULL_COLOUR_PALETTE.areas.spo2.value;
const GREY_VALUE = FULL_COLOUR_PALETTE.grey.value;

function poweredScreen(
  patient: PatientOverrides | undefined,
  options: ScreenOptions = {},
): ReturnType<typeof renderScreen> {
  const fixture = renderScreen({
    ...(patient === undefined ? {} : { patient: patientWith(patient) }),
    ...options,
  });
  if (patient !== undefined) {
    send(fixture.harness, { type: "patient.updated", snapshot: patientWith(patient) });
  }
  powerOn(fixture.harness);
  fixture.harness.clock.advanceBy(SPO2_READY_MS);
  fixture.refresh();
  return fixture;
}

/** The machine detects QRS complexes at 80 per minute for 5 beats; the HR shows after 3 s (OQ-177). */
function beat(fixture: ReturnType<typeof renderScreen>): void {
  for (let count = 0; count < 6; count += 1) {
    fixture.harness.clock.advanceBy(750);
    send(fixture.harness, { type: "qrs.detected", at: fixture.harness.clock.now(), qrsMs: 90 });
  }
  fixture.refresh();
}

/** Two breaths of 38 mmHg, 3.75 s apart: RR 16. */
function breathe(fixture: ReturnType<typeof renderScreen>): void {
  const { harness } = fixture;
  send(harness, { type: "co2.breath", startedAtMs: harness.clock.now(), peakMmHg: 38 });
  harness.clock.advanceBy(3750);
  send(harness, { type: "co2.breath", startedAtMs: harness.clock.now(), peakMmHg: 38 });
  fixture.refresh();
}

function areaText(fixture: ReturnType<typeof renderScreen>, id: string): string {
  return fixture.byId(`area-${id}`).textContent;
}

describe("vital column", () => {
  it("L15-SCR-030 draws only the HR area, with dashes, before a patient exists", () => {
    const fixture = poweredScreen(undefined);
    expect(fixture.view.queryByTestId("area-hr")).not.toBeNull();
    for (const id of ["spo2", "nibp", "co2", "p1", "p2", "temp"]) {
      expect(fixture.view.queryByTestId(`area-${id}`)).toBeNull();
    }
    expect(fixture.view.getAllByTestId("value-dashes")).toHaveLength(1);
  });

  it("L15-SCR-030 draws the SpO2 and NIBP areas only while the probe and the cuff are attached", () => {
    const bare = poweredScreen({ attachments: { spo2Probe: false } });
    expect(bare.view.queryByTestId("area-spo2")).toBeNull();
    expect(bare.view.queryByTestId("area-nibp")).toBeNull();
    const fitted = poweredScreen({ attachments: { nibpCuff: true } });
    expect(fitted.view.queryByTestId("area-spo2")).not.toBeNull();
    expect(fitted.view.queryByTestId("area-nibp")).not.toBeNull();
  });

  it("L15-SCR-031 draws the HR header and dashes in green without an ECG source", () => {
    const fixture = poweredScreen({
      attachments: { ecgLeads: { set: "none", off: [] }, pads: false, spo2Probe: false },
    });
    const area = fixture.byId("area-hr");
    expect(area.querySelector(`text[fill="${HR_HEADER}"]`)).not.toBeNull();
    expect(area.querySelector(`[fill="${HR_VALUE}"]`)).not.toBeNull();
    expect(area.querySelector(`[fill="${GREY_VALUE}"]`)).toBeNull();
  });

  it("L15-SCR-031 draws the SpO2 area grey until the pleth is shown in a channel", () => {
    const fixture = poweredScreen({});
    expect(fixture.byId("area-spo2").querySelector(`[fill="${GREY_VALUE}"]`)).not.toBeNull();
    expect(fixture.byId("area-spo2").querySelector(`[fill="${SPO2_VALUE}"]`)).toBeNull();
  });

  it("L15-SCR-032 shows the heart rate from the ECG", () => {
    const fixture = poweredScreen({});
    beat(fixture);
    expect(areaText(fixture, "hr")).toContain("80");
  });

  it("L15-SCR-034 shows SpO2 with its unit and the pulse bar", () => {
    const fixture = poweredScreen({});
    expect(areaText(fixture, "spo2")).toContain("98");
    expect(areaText(fixture, "spo2")).toContain("%");
    expect(fixture.view.queryByTestId("pulse-fill")).not.toBeNull();
  });

  it("L15-SCR-035 draws the CO2 area with the EtCO2 and the respiratory rate", () => {
    const fixture = poweredScreen({ attachments: { co2Line: true } });
    breathe(fixture);
    expect(areaText(fixture, "co2")).toContain("38");
    expect(areaText(fixture, "co2")).toContain("16");
    expect(areaText(fixture, "co2")).toContain("mmHg");
  });

  it("L15-SCR-087 draws no P1 or P2 area with every sensor attached: 1.0 has no pressure channel (OQ-240)", () => {
    const fixture = poweredScreen({
      attachments: { co2Line: true, tempProbe: true, nibpCuff: true },
    });
    expect(fixture.view.queryByTestId("area-temp")).not.toBeNull();
    expect(fixture.view.queryByTestId("area-p1")).toBeNull();
    expect(fixture.view.queryByTestId("area-p2")).toBeNull();
  });

  it("L15-SCR-086 draws the temperature with one decimal in the place of P2", () => {
    const fixture = poweredScreen({ attachments: { tempProbe: true } });
    expect(areaText(fixture, "temp")).toContain("36.8");
    expect(areaText(fixture, "temp")).toContain("TEMP");
  });

  it("L15-SCR-087 stacks the areas again when an attachment appears", () => {
    const fixture = poweredScreen({});
    expect(fixture.view.queryByTestId("area-co2")).toBeNull();
    fixture.setPatient(patientWith({ attachments: { co2Line: true } }));
    expect(fixture.view.queryByTestId("area-co2")).not.toBeNull();
  });

  it("L15-SCR-021 draws the alarm bell of every drawn area", () => {
    const fixture = poweredScreen({ attachments: { nibpCuff: true } });
    expect(fixture.view.getAllByTestId("bell")).toHaveLength(3);
  });
});
