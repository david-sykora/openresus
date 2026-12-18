import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { noMonitorViewOf } from "../monitoring/monitor-view.js";
import {
  CO2_ZERO_INSET_PX,
  ECG_PX_PER_MV,
  areaWithPanel,
  centreLineY,
  zeroLineY,
} from "./field-layout.js";
import { fieldsOf } from "./waveform-fields.js";

import type { FieldView } from "./waveform-fields.js";

const i18n = createTranslator({ locale: "en", catalogues });

function fieldList(
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
  locale = "en",
): readonly FieldView[] {
  return fieldsOf(settings, areaWithPanel(false), createTranslator({ locale, catalogues }));
}

function fieldOf(id: string, settings?: MonitorB8SetupProfile): FieldView {
  const found = fieldList(settings).find((field) => field.id === id);
  if (found === undefined) {
    throw new Error(`No field ${id}`);
  }
  return found;
}

describe("MonitorB8 waveform fields", () => {
  it("B8-SCR-011 B8-SCR-028 the factory page has ECG 1, ECG 2, pleth and CO2 with the labels II, V1, Pleth and CO2, and the second line Monit. filter on ECG 1 only", () => {
    expect(fieldList().map((field) => [field.id, field.label, field.sub])).toEqual([
      ["ecg1", "II", "Monit. filter"],
      ["ecg2", "V1", undefined],
      ["pleth", "Pleth", undefined],
      ["co2", "CO2", undefined],
    ]);
  });

  it("B8-ECG-011 B8-SCR-028 the label of an ECG field is the lead of the settings in force", () => {
    const settings = {
      ...monitorB8FactoryProfile,
      ecg: { ...monitorB8FactoryProfile.ecg, ecg1Lead: "aVR", ecg2Lead: "V4" },
    } as const;
    expect(fieldOf("ecg1", settings).label).toBe("aVR");
    expect(fieldOf("ecg2", settings).label).toBe("V4");
  });

  it("B8-SCR-028 the second line is translated: Monit. filtr in Czech and Моніт. фільтр in Ukrainian, as the neighbouring texts of the device", () => {
    expect(fieldList(monitorB8FactoryProfile, "cs").map((field) => field.sub)).toEqual([
      "Monit. filtr",
      undefined,
      undefined,
      undefined,
    ]);
    expect(fieldList(monitorB8FactoryProfile, "uk")[0]?.sub).toBe("Моніт. фільтр");
  });

  it.each([
    ["0.5x", 17],
    ["1x", 34],
    ["2x", 68],
    ["4x", 136],
  ] as const)(
    "B8-SCR-029 B8-ECG-012 B8-ECG-013 the 1 mV bar at ECG size %s is %i px high, with the text 1 mV",
    (size, pxPerMv) => {
      const settings = {
        ...monitorB8FactoryProfile,
        ecg: { ...monitorB8FactoryProfile.ecg, size },
      };
      expect(fieldOf("ecg1", settings).marker).toEqual({
        kind: "calibration",
        heightPx: pxPerMv,
        text: "1 mV",
      });
    },
  );

  it("B8-ECG-012 the sizes 0.5x, 1x, 2x and 4x are 17, 34, 68 and 136 px per mV, 10 mm/mV at 3.4 px per mm for 1x", () => {
    expect(ECG_PX_PER_MV).toEqual({ "0.5x": 17, "1x": 34, "2x": 68, "4x": 136 });
  });

  it("B8-SCR-029 every ECG field has the bar, the pleth the bracket and the CO2 field its scale", () => {
    expect(fieldList().map((field) => field.marker?.kind)).toEqual([
      "calibration",
      "calibration",
      "bracket",
      "scale",
    ]);
  });

  it("OQ-1425 the flat line of the ECG fields is the vertical centre of the field, the pleth flat line is the foot of the bracket and the CO2 flat line is zero, 2 px above the bottom (B8-CO2-005)", () => {
    expect(centreLineY(106)).toBe(53);
    expect(centreLineY(107)).toBe(53);
    expect(CO2_ZERO_INSET_PX).toBe(2);
    expect(zeroLineY(213)).toBe(210);
    expect(fieldList().map((field) => field.baselineY)).toEqual([53, 53, 155, 210]);
  });

  it("B8-SCR-030 B8-SPO-006 OQ-1426 the pleth field at 1x has a pulse of 104 px, a bracket of 104 px and the foot and baseline at +155; 2x gives 208 and a bracket cut at +18; the number is the factor of spo2.size", () => {
    const sizes = ["1x", "2x", "4x", "8x"] as const;
    const fields = sizes.map((size) =>
      fieldOf("pleth", {
        ...monitorB8FactoryProfile,
        spo2: { ...monitorB8FactoryProfile.spo2, size },
      }),
    );
    expect(fields.map((field) => field.marker)).toEqual([
      { kind: "bracket", heightPx: 104, number: "1" },
      { kind: "bracket", heightPx: 137, number: "2" },
      { kind: "bracket", heightPx: 137, number: "4" },
      { kind: "bracket", heightPx: 137, number: "8" },
    ]);
    expect(fields.map((field) => field.trace)).toEqual([
      { kind: "flat" },
      { kind: "flat" },
      { kind: "flat" },
      { kind: "flat" },
    ]);
    expect(fields.map((field) => field.baselineY)).toEqual([155, 155, 155, 155]);
  });

  it("B8-SCR-030 B8-SPO-006 a pleth with a pulse has pulsePx 104 at 1x and 208, 416, 832 at 2x, 4x and 8x, its foot on +155", () => {
    const sizes = ["1x", "2x", "4x", "8x"] as const;
    const pulses = sizes.map((size) => {
      const settings = {
        ...monitorB8FactoryProfile,
        spo2: { ...monitorB8FactoryProfile.spo2, size },
      };
      const view = noMonitorViewOf(settings);
      const fields = fieldsOf(settings, areaWithPanel(false), i18n, {
        ...view,
        pleth: { ...view.pleth, flat: false },
      });
      return fields.find((field) => field.id === "pleth")?.trace;
    });
    expect(pulses).toEqual([
      { kind: "pleth", pulsePx: 104 },
      { kind: "pleth", pulsePx: 208 },
      { kind: "pleth", pulsePx: 416 },
      { kind: "pleth", pulsePx: 832 },
    ]);
  });

  it("B8-SCR-034 a field message of 04 is absent while no channel gives one", () => {
    expect(fieldList().every((field) => field.message === undefined)).toBe(true);
  });

  it("B8-SCR-033 B8-SCR-027 the boxes of the fields follow the area: x 642..958 while a panel is open", () => {
    const open = fieldsOf(monitorB8FactoryProfile, areaWithPanel(true), i18n);
    expect(open.map((field) => [field.box.left, field.box.width])).toEqual([
      [642, 317],
      [642, 317],
      [642, 317],
      [642, 317],
    ]);
    expect(areaWithPanel(false)).toEqual({ left: 0, width: 959 });
    expect(areaWithPanel(true)).toEqual({ left: 642, width: 317 });
  });
});
