import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { monitoringAt, viewOf as monitorView } from "../monitoring/monitoring.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { areaWithPanel } from "./field-layout.js";
import { SCREEN_THEME } from "./theme.js";
import { fieldsOf } from "./waveform-fields.js";
import { WaveformLabels } from "./WaveformLabels.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { FieldView } from "./waveform-fields.js";

afterEach(cleanup);

const i18n = createTranslator({ locale: "en", catalogues });

function fieldsFor(
  patient: PatientSnapshot,
  untilMs: number,
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
  patientAt: (atMs: number) => PatientSnapshot = () => patient,
): readonly FieldView[] {
  const state = monitoringAt(patientAt, untilMs, settings);
  return fieldsOf(settings, areaWithPanel(false), i18n, monitorView(state, patient, settings));
}

function renderFields(fields: readonly FieldView[]): HTMLElement {
  return render(() => (
    <svg>
      <WaveformLabels fields={fields} />
    </svg>
  )).container;
}

function fieldOf(root: Element, id: string): Element {
  const found = root.querySelector(`[data-testid='field-${id}']`);
  if (found === null) {
    throw new Error(`No field ${id}`);
  }
  return found;
}

function text(parent: Element, id: string): string | undefined {
  return parent.querySelector(`[data-testid='${id}']`)?.textContent ?? undefined;
}

function withEcg(changes: Partial<MonitorB8SetupProfile["ecg"]>): MonitorB8SetupProfile {
  return { ...monitorB8FactoryProfile, ecg: { ...monitorB8FactoryProfile.ecg, ...changes } };
}

describe("MonitorB8 ECG rows", () => {
  it("B8-ECG-011 B8-SCR-028 the row label is the lead shown, in waveLabel, and the ECG 1 row adds Monit. filter as the second line (B8-ECG-016)", () => {
    const root = renderFields(fieldsFor(monitoredPatient(), 3000));
    expect(["ecg1", "ecg2"].map((id) => text(fieldOf(root, id), "field-label"))).toEqual([
      "II",
      "V1",
    ]);
    expect(text(fieldOf(root, "ecg1"), "field-sub")).toBe("Monit. filter");
    expect(text(fieldOf(root, "ecg2"), "field-sub")).toBeUndefined();
    expect(
      fieldOf(root, "ecg1").querySelector("[data-testid='field-label']")?.getAttribute("fill"),
    ).toBe(SCREEN_THEME.waveLabel);
    expect(
      fieldOf(root, "ecg1").querySelector("[data-testid='field-sub']")?.getAttribute("fill"),
    ).toBe(SCREEN_THEME.waveLabel);
  });

  it("B8-ECG-010 ECG 3 has no row: the factory page has two ECG rows and the setting is kept", () => {
    const fields = fieldsFor(monitoredPatient(), 3000);
    expect(fields.map((field) => field.id)).toEqual(["ecg1", "ecg2", "pleth", "co2"]);
  });

  it.each([
    ["0.5x", 17],
    ["1x", 34],
    ["2x", 68],
    ["4x", 136],
  ] as const)(
    "B8-ECG-012 B8-ECG-013 at size %s every ECG row draws the 1 mV bar %i px high with the text 1 mV and the trace is %i px per mV",
    (size, px) => {
      const settings = withEcg({ size });
      const fields = fieldsFor(monitoredPatient(), 3000, settings);
      const root = renderFields(fields);
      for (const id of ["ecg1", "ecg2"]) {
        const bar = fieldOf(root, id).querySelector("[data-testid='calibration-bar']");
        expect(bar?.getAttribute("data-height")).toBe(String(px));
        expect(text(fieldOf(root, id), "calibration-text")).toBe("1 mV");
      }
      expect(
        fields
          .filter((field) => field.trace.kind === "ecg")
          .map((field) => (field.trace.kind === "ecg" ? field.trace.pxPerMv : 0)),
      ).toEqual([px, px]);
    },
  );

  it("B8-ECG-003 with the 3-wire cable the ECG 2 row has no label, no bar and no trace", () => {
    const patient = monitoredPatient({ attachments: { ecgLeads: { set: "limb3", off: [] } } });
    const fields = fieldsFor(patient, 3000);
    const root = renderFields(fields);
    expect(fieldOf(root, "ecg2").getAttribute("data-empty")).toBe("true");
    expect(fieldOf(root, "ecg2").querySelector("[data-testid='field-label']")).toBeNull();
    expect(fieldOf(root, "ecg2").querySelector("[data-testid='calibration-bar']")).toBeNull();
    expect(text(fieldOf(root, "ecg1"), "field-label")).toBe("II");
    expect(fields.find((field) => field.id === "ecg2")?.empty).toBe(true);
  });

  it.each<readonly [string, PatientOverrides, readonly (string | undefined)[]]>([
    [
      "RA off",
      { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } },
      ["RA lead off", undefined],
    ],
    [
      "V off",
      { attachments: { ecgLeads: { set: "limb5", off: ["V"] } } },
      ["V lead off", undefined],
    ],
    [
      "V3 off",
      { attachments: { ecgLeads: { set: "twelveLead", off: ["V3"] } } },
      ["V3 lead off", undefined],
    ],
    [
      "RA and LA off",
      { attachments: { ecgLeads: { set: "limb5", off: ["RA", "LA"] } } },
      ["Leads off", "Leads off"],
    ],
  ])(
    "B8-ECG-041 B8-ECG-042 B8-SCR-034 %s: the text %j is centred in the rows in infoText and waveLabel",
    (_name, overrides, texts) => {
      const patient = monitoredPatient(overrides);
      const fields = fieldsFor(patient, 6000, monitorB8FactoryProfile, (at) =>
        at < 3000 ? monitoredPatient() : patient,
      );
      const root = renderFields(fields);
      expect(["ecg1", "ecg2"].map((id) => text(fieldOf(root, id), "field-message"))).toEqual(texts);
      const message = fieldOf(root, "ecg1").querySelector("[data-testid='field-message']");
      if (message !== null) {
        expect(message.getAttribute("text-anchor")).toBe("middle");
        expect(message.getAttribute("fill")).toBe(SCREEN_THEME.waveLabel);
      }
    },
  );

  it("B8-ECG-005 Lead changed shows on the ECG 1 row with the label of the fallback lead", () => {
    const first = monitoredPatient({ attachments: { ecgLeads: { set: "limb5", off: [] } } });
    const settings = withEcg({ ecg1Lead: "aVL" });
    const second = monitoredPatient({ attachments: { ecgLeads: { set: "limb3", off: [] } } });
    const fields = fieldsFor(second, 5000, settings, (at) => (at < 3000 ? first : second));
    const root = renderFields(fields);
    expect(text(fieldOf(root, "ecg1"), "field-label")).toBe("II");
    expect(text(fieldOf(root, "ecg1"), "field-message")).toBe("Lead changed");
  });

  it("B8-ECG-018 before the first valid lead the rows are flat and show no text", () => {
    const fields = fieldsFor(
      monitoredPatient({ attachments: { ecgLeads: { set: "none", off: [] } } }),
      5000,
    );
    expect(fields.slice(0, 2).map((field) => [field.trace.kind, field.message])).toEqual([
      ["flat", undefined],
      ["flat", undefined],
    ]);
  });

  it("B8-ECG-014 the ECG rows and the pleth sweep at the Hemo Sweep Speed and CO2 at its own speed", () => {
    const settings = withEcg({ hemoSweepSpeedMmPerS: 50 });
    const fields = fieldsFor(monitoredPatient(), 3000, settings);
    expect(fields.map((field) => field.speedMmPerS)).toEqual([50, 50, 50, 6.25]);
  });
});

describe("MonitorB8 pleth row", () => {
  it("B8-SPO-006 the label is Pleth in waveLabel and the bracket stands on the baseline at the size", () => {
    const root = renderFields(fieldsFor(monitoredPatient(), 5000));
    expect(text(fieldOf(root, "pleth"), "field-label")).toBe("Pleth");
    expect(
      fieldOf(root, "pleth").querySelector("[data-testid='field-label']")?.getAttribute("fill"),
    ).toBe(SCREEN_THEME.waveLabel);
  });

  it.each([
    ["1x", 1, 104, 104],
    ["2x", 2, 208, 137],
    ["4x", 4, 416, 137],
    ["8x", 8, 832, 137],
  ] as const)(
    "B8-SPO-006 at size %s a pulse of a perfusion index of 1 %% or more is %i x 49 %% of the row height: %i px of trace, and the bracket is %i px, not above +18",
    (size, factor, px, bracket) => {
      const settings = {
        ...monitorB8FactoryProfile,
        spo2: { ...monitorB8FactoryProfile.spo2, size },
      };
      const field = fieldsFor(monitoredPatient(), 5000, settings).find(
        (entry) => entry.id === "pleth",
      );
      expect(field?.marker).toMatchObject({
        kind: "bracket",
        heightPx: bracket,
        number: String(factor),
      });
      expect(field?.trace).toEqual({ kind: "pleth", pulsePx: px });
    },
  );

  it("B8-SPO-006 the pleth is flat for 2 s after the probe is on, without a pulse and without the probe", () => {
    const kinds = (untilMs: number, overrides: PatientOverrides = {}): string | undefined =>
      fieldsFor(monitoredPatient(overrides), untilMs).find((field) => field.id === "pleth")?.trace
        .kind;
    expect(kinds(1000)).toBe("flat");
    expect(kinds(2000)).toBe("pleth");
    expect(kinds(5000, { flags: { pulsePresent: false } })).toBe("flat");
    expect(kinds(5000, { attachments: { spo2Probe: false } })).toBe("flat");
  });
});

describe("MonitorB8 capnogram row", () => {
  it.each([50, 75, 100] as const)(
    "B8-CO2-005 B8-CO2-006 OQ-1440 the scale %i is written at the top of the row and 0 at the bottom, in waveLabel",
    (scaleMaxMmHg) => {
      const settings = {
        ...monitorB8FactoryProfile,
        co2: { ...monitorB8FactoryProfile.co2, scaleMaxMmHg },
      };
      const root = renderFields(fieldsFor(monitoredPatient(), 30_000, settings));
      const scale = fieldOf(root, "co2");
      expect(text(scale, "co2-scale-top")).toBe(String(scaleMaxMmHg));
      expect(text(scale, "co2-scale-zero")).toBe("0");
      expect(scale.querySelector("[data-testid='co2-scale-top']")?.getAttribute("fill")).toBe(
        SCREEN_THEME.waveLabel,
      );
      expect(text(scale, "field-label")).toBe("CO2");
    },
  );

  it("B8-CO2-006 Over scale shows in the capnogram row while the plateau is above the scale", () => {
    const root = renderFields(fieldsFor(monitoredPatient({ vitals: { etco2: 60 } }), 30_000));
    expect(text(fieldOf(root, "co2"), "field-message")).toBe("Over scale");
    expect(
      text(fieldOf(renderFields(fieldsFor(monitoredPatient(), 30_000)), "co2"), "field-message"),
    ).toBeUndefined();
  });

  it("B8-CO2-005 B8-CO2-001 the capnogram is flat for the 20 s of the calibration and with rr 0 or without a line", () => {
    const kind = (untilMs: number, overrides: PatientOverrides = {}): string | undefined =>
      fieldsFor(monitoredPatient(overrides), untilMs).find((field) => field.id === "co2")?.trace
        .kind;
    expect(kind(19_000)).toBe("flat");
    expect(kind(21_000)).toBe("capnogram");
    expect(kind(30_000, { attachments: { co2Line: false } })).toBe("flat");
  });

  it("B8-CO2-006 values above the scale are clipped at the top: the px per mmHg are those of the scale and the mapping stops at the row edge", () => {
    const field = fieldsFor(monitoredPatient(), 30_000).find((entry) => entry.id === "co2");
    expect(field?.trace).toEqual({ kind: "capnogram", pxPerMmHg: (213 - 1 - 2) / 50 });
  });
});
