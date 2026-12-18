import { describe, expect, it } from "vitest";

import { SessionTimeMsSchema } from "@openresus/protocol";
import type { PatientTrends, Vitals } from "@openresus/protocol";

import { testSnapshot } from "../../session/fixtures.test-support.js";
import { entryRequestOf } from "./channel-entry.js";
import { faderPatch, stepPatch } from "./channel-patch.js";
import { channelScale, toDisplayValue, toStoredValue } from "./channel-units.js";

import type { Units } from "../shell/units-store.js";
import type { PatchInputs } from "./channel-patch.js";

const MMHG: Units = { etco2: "mmHg", temperature: "C", bloodPressure: "mmHg" };
const KPA: Units = { etco2: "kPa", temperature: "F", bloodPressure: "kPa" };

const NORMAL: Vitals = testSnapshot(1).vitals;

function inputs(over: Partial<PatchInputs> = {}, vitals: Partial<Vitals> = {}): PatchInputs {
  return {
    vitals: { ...NORMAL, ...vitals },
    targets: {},
    trends: undefined,
    nowMs: 0,
    units: MMHG,
    ...over,
  };
}

describe("channel patches: − and +", () => {
  it("MX-41 steps HR by 5, SpO2 by 1, RR by 1 and the temperature by 0.1 °C", () => {
    expect(stepPatch("hr", "channel", 1, inputs())).toEqual({ hr: 85 });
    expect(stepPatch("hr", "channel", -1, inputs())).toEqual({ hr: 75 });
    expect(stepPatch("spo2", "channel", -1, inputs())).toEqual({ spo2: 97 });
    expect(stepPatch("rr", "channel", 1, inputs())).toEqual({ rr: 17 });
    expect(stepPatch("temperature", "channel", 1, inputs())).toEqual({ temperatureC: 36.9 });
  });

  it("MX-41 steps the stored °C also while the panel shows °F (PV-10)", () => {
    expect(stepPatch("temperature", "channel", 1, inputs({ units: KPA }))).toEqual({
      temperatureC: 36.9,
    });
  });

  it("MX-41 steps EtCO2 by 1 mmHg or 0.1 kPa and sends mmHg", () => {
    expect(stepPatch("etco2", "channel", 1, inputs())).toEqual({ etco2: 39 });
    expect(stepPatch("etco2", "channel", 1, inputs({ units: KPA }))).toEqual({ etco2: 39 });
  });

  it("MX-41 changes the stored EtCO2 with every step of 0.1 kPa, from 1 to 100 mmHg down and from 0 to 99 mmHg up", () => {
    const stuck: string[] = [];
    for (let mmHg = 0; mmHg <= 100; mmHg += 1) {
      const kPa = inputs({ units: KPA }, { etco2: mmHg });
      const down = stepPatch("etco2", "channel", -1, kPa)?.etco2;
      const up = stepPatch("etco2", "channel", 1, kPa)?.etco2;
      if (mmHg > 0 && (down === undefined || down >= mmHg)) {
        stuck.push(`${String(mmHg)} down`);
      }
      if (mmHg < 100 && (up === undefined || up <= mmHg)) {
        stuck.push(`${String(mmHg)} up`);
      }
    }
    expect(stuck).toEqual([]);
  });

  it("MX-40 moves both pressures of NIBP one step of 5 mmHg", () => {
    expect(stepPatch("bp", "channel", 1, inputs())).toEqual({ systolic: 125, diastolic: 85 });
    expect(stepPatch("bp", "channel", -1, inputs())).toEqual({ systolic: 115, diastolic: 75 });
    expect(stepPatch("bp", "channel", 1, inputs({ units: KPA }))).toEqual({
      systolic: 125,
      diastolic: 85,
    });
  });

  it("MX-40 moves only the pressure that can move and nothing at both limits", () => {
    expect(stepPatch("bp", "channel", 1, inputs({}, { systolic: 250, diastolic: 120 }))).toEqual({
      diastolic: 125,
    });
    expect(stepPatch("bp", "channel", 1, inputs({}, { systolic: 250, diastolic: 150 }))).toBe(
      undefined,
    );
    expect(stepPatch("bp", "channel", -1, inputs({}, { systolic: 0, diastolic: 0 }))).toBe(
      undefined,
    );
  });

  it("MX-40 never lets a step of NIBP put the diastolic above the systolic", () => {
    expect(stepPatch("bp", "channel", 1, inputs({}, { systolic: 150, diastolic: 150 }))).toEqual({
      systolic: 155,
    });
    expect(stepPatch("bp", "channel", 1, inputs({}, { systolic: 10, diastolic: 150 }))).toBe(
      undefined,
    );
  });

  it("MX-46 steps one pressure on the phone: the systolic never below and the diastolic never above the other", () => {
    expect(stepPatch("bp", "systolic", 1, inputs())).toEqual({ systolic: 125 });
    expect(stepPatch("bp", "diastolic", -1, inputs())).toEqual({ diastolic: 75 });
    expect(stepPatch("bp", "systolic", -1, inputs({}, { systolic: 80, diastolic: 80 }))).toBe(
      undefined,
    );
    expect(stepPatch("bp", "diastolic", 1, inputs({}, { systolic: 80, diastolic: 80 }))).toBe(
      undefined,
    );
  });

  it("MX-43 steps from the held value, else from the end of a running trend, else from the snapshot", () => {
    expect(stepPatch("spo2", "channel", -1, inputs({ targets: { spo2: 90 } }))).toEqual({
      spo2: 89,
    });
    const trends: PatientTrends = {
      trends: [{ vital: "spo2", to: 80, endsAtMs: SessionTimeMsSchema.parse(60_000) }],
    };
    expect(stepPatch("spo2", "channel", -1, inputs({ trends }))).toEqual({ spo2: 79 });
    expect(
      stepPatch(
        "etco2",
        "channel",
        1,
        inputs({
          trends: {
            trends: [{ vital: "etco2", to: 20, endsAtMs: SessionTimeMsSchema.parse(60_000) }],
          },
        }),
      ),
    ).toEqual({ etco2: 21 });
    expect(stepPatch("spo2", "channel", 1, inputs({}, { spo2: null }))).toBe(undefined);
  });

  it.each([
    ["hr", { hr: 300 }, 1],
    ["hr", { hr: 0 }, -1],
    ["spo2", { spo2: 100 }, 1],
    ["spo2", { spo2: 0 }, -1],
    ["rr", { rr: 60 }, 1],
    ["rr", { rr: 0 }, -1],
    ["etco2", { etco2: 100 }, 1],
    ["etco2", { etco2: 0 }, -1],
    ["temperature", { temperatureC: 45 }, 1],
    ["temperature", { temperatureC: 20 }, -1],
  ] as const)("MX-41 gives no patch at the limit of %s", (key, vitals, delta) => {
    expect(stepPatch(key, "channel", delta, inputs({}, vitals))).toBe(undefined);
  });
});

describe("channel patches: faders", () => {
  it("MX-41 converts a fader value to the stored unit: whole numbers, mmHg, °C with one decimal", () => {
    expect(faderPatch("hr", "value", 120, inputs())).toEqual({ hr: 120 });
    expect(faderPatch("spo2", "value", 91, inputs())).toEqual({ spo2: 91 });
    expect(faderPatch("rr", "value", 18, inputs())).toEqual({ rr: 18 });
    expect(faderPatch("temperature", "value", 37.2, inputs())).toEqual({ temperatureC: 37.2 });
    expect(faderPatch("temperature", "value", 98.6, inputs({ units: KPA }))).toEqual({
      temperatureC: 37,
    });
    expect(faderPatch("etco2", "value", 5.3, inputs({ units: KPA }))).toEqual({ etco2: 40 });
    expect(faderPatch("bp", "systolic", 16.5, inputs({ units: KPA }))).toEqual({ systolic: 124 });
  });

  it("MX-41 raises a systolic value below the diastolic one to it and lowers a diastolic value above the systolic one to it", () => {
    expect(faderPatch("bp", "systolic", 30, inputs())).toEqual({ systolic: 80 });
    expect(faderPatch("bp", "systolic", 80, inputs())).toEqual({ systolic: 80 });
    expect(faderPatch("bp", "systolic", 79, inputs())).toEqual({ systolic: 80 });
    expect(faderPatch("bp", "diastolic", 140, inputs())).toEqual({ diastolic: 120 });
    expect(faderPatch("bp", "diastolic", 121, inputs())).toEqual({ diastolic: 120 });
    expect(faderPatch("bp", "diastolic", 120, inputs())).toEqual({ diastolic: 120 });
    expect(faderPatch("bp", "systolic", 81, inputs())).toEqual({ systolic: 81 });
  });

  it.each([
    ["etco2", "value", 100, (stored: number): Partial<Vitals> => ({ etco2: stored })],
    [
      "bp",
      "systolic",
      250,
      (stored: number): Partial<Vitals> => ({ systolic: stored, diastolic: 0 }),
    ],
    [
      "bp",
      "diastolic",
      150,
      (stored: number): Partial<Vitals> => ({ systolic: 250, diastolic: stored }),
    ],
  ] as const)(
    "MX-41 changes the stored %s %s with every fine step of 0.1 kPa of its fader in both directions",
    (key, id, max, vitalsOf) => {
      const stuck: string[] = [];
      for (let stored = 0; stored <= max; stored += 1) {
        const kPa = inputs({ units: KPA }, vitalsOf(stored));
        const shown = toDisplayValue(key, stored, KPA);
        const scale = channelScale(key, id, KPA);
        const valueOf = (next: number): number | undefined =>
          Object.values(faderPatch(key, id, Math.round(next * 10) / 10, kPa))[0];
        const down = stored > 0 ? valueOf(shown - scale.step) : undefined;
        const up = shown < scale.max ? valueOf(shown + scale.step) : undefined;
        if (down !== undefined && down >= stored) {
          stuck.push(`${String(stored)} down`);
        }
        if (up !== undefined && up <= stored) {
          stuck.push(`${String(stored)} up`);
        }
      }
      expect(stuck).toEqual([]);
    },
  );

  it("MX-41 compares with the held pressure, not the snapshot", () => {
    expect(faderPatch("bp", "systolic", 50, inputs({ targets: { diastolic: 90 } }))).toEqual({
      systolic: 90,
    });
    expect(faderPatch("bp", "diastolic", 200, inputs({ targets: { systolic: 100 } }))).toEqual({
      diastolic: 100,
    });
  });

  it("MX-41 sends the typed pressure of a missing counterpart unchanged", () => {
    expect(faderPatch("bp", "systolic", 50, inputs({}, { diastolic: null }))).toEqual({
      systolic: 50,
    });
    expect(faderPatch("bp", "diastolic", 50, inputs({}, { systolic: null }))).toEqual({
      diastolic: 50,
    });
  });
});

describe("channel units", () => {
  it.each([
    ["bp", 120, MMHG, 120],
    ["bp", 120, KPA, 16],
    ["bp", 250, KPA, 33.3],
    ["bp", 150, KPA, 20],
    ["etco2", 38, KPA, 5.1],
    ["etco2", 100, KPA, 13.3],
    ["temperature", 36.8, KPA, 98.2],
    ["temperature", 20, KPA, 68],
    ["temperature", 45, KPA, 113],
    ["hr", 80.4, MMHG, 80],
  ] as const)(
    "MX-41 PV-10 shows the stored %s %d as the panel does",
    (key, stored, units, shown) => {
      expect(toDisplayValue(key, stored, units)).toBe(shown);
    },
  );

  it.each([
    ["bp", 33.3, KPA, 250],
    ["bp", 20, KPA, 150],
    ["bp", 0, KPA, 0],
    ["etco2", 13.3, KPA, 100],
    ["etco2", 0, KPA, 0],
    ["temperature", 113, KPA, 45],
    ["temperature", 68, KPA, 20],
    ["temperature", 45, MMHG, 45],
    ["temperature", 20.04, MMHG, 20],
  ] as const)(
    "MX-41 PV-10 stores the shown %s %d as the session does",
    (key, shown, units, stored) => {
      expect(toStoredValue(key, shown, units)).toBe(stored);
    },
  );

  it("MX-41 has the range of the panel in every unit at its limits: the first and the last value fit", () => {
    for (const units of [MMHG, KPA]) {
      for (const key of ["bp", "etco2", "temperature"] as const) {
        const scale = channelScale(key, "systolic", units);
        expect(scale.max).toBeGreaterThan(scale.min);
        expect(toDisplayValue(key, toStoredValue(key, scale.max, units), units)).toBeCloseTo(
          scale.max,
          0,
        );
      }
    }
  });
});

describe("channel entry", () => {
  it("MX-44 opens the exact entry of a scalar channel with its value and range and sends the patch of the applied value", () => {
    const sent: unknown[] = [];
    const request = entryRequestOf("spo2", "SpO2", inputs(), (patch) => {
      sent.push(patch);
    });
    expect(request?.kind).toBe("single");
    if (request?.kind !== "single") {
      throw new Error("expected a single entry");
    }
    expect([request.name, request.value, request.bounds.min, request.bounds.max]).toEqual([
      "SpO2",
      98,
      0,
      100,
    ]);
    request.onApply(91);
    expect(sent).toEqual([{ spo2: 91 }]);
  });

  it("MX-44 PV-10 opens the temperature in °F with the bounds 68 to 113 and sends °C", () => {
    const sent: unknown[] = [];
    const request = entryRequestOf("temperature", "Temp", inputs({ units: KPA }), (patch) => {
      sent.push(patch);
    });
    if (request?.kind !== "single") {
      throw new Error("expected a single entry");
    }
    expect(request.value).toBe(98.2);
    expect(request.bounds).toEqual({ min: 68, max: 113, step: 0.1 });
    request.onApply(98.6);
    expect(sent).toEqual([{ temperatureC: 37 }]);
  });

  it("MX-44 PV-10 sends a typed EtCO2 in kPa as the nearest whole mmHg, without the push of a fine fader step", () => {
    const sent: unknown[] = [];
    const request = entryRequestOf("etco2", "EtCO2", inputs({ units: KPA }), (patch) => {
      sent.push(patch);
    });
    if (request?.kind !== "single") {
      throw new Error("expected a single entry");
    }
    expect(request.value).toBe(5.1);
    request.onApply(5);
    expect(sent).toEqual([{ etco2: 38 }]);
  });

  it("MX-44 PV-10 opens NIBP with two fields in kPa and sends whole mmHg for both", () => {
    const sent: unknown[] = [];
    const request = entryRequestOf("bp", "NIBP", inputs({ units: KPA }), (patch) => {
      sent.push(patch);
    });
    if (request?.kind !== "bloodPressure") {
      throw new Error("expected a blood pressure entry");
    }
    expect([request.unit, request.systolic, request.diastolic]).toEqual(["kPa", 16, 10.7]);
    request.onApply(16.5, 11);
    expect(sent).toEqual([{ systolic: 124, diastolic: 83 }]);
  });

  it("MX-44 MX-42 opens no entry for a channel without a value", () => {
    expect(entryRequestOf("spo2", "SpO2", inputs({}, { spo2: null }), () => undefined)).toBe(
      undefined,
    );
    expect(entryRequestOf("bp", "NIBP", inputs({}, { systolic: null }), () => undefined)).toBe(
      undefined,
    );
  });

  it("MX-44 starts the entry from the held value", () => {
    const request = entryRequestOf("hr", "HR", inputs({ targets: { hr: 111 } }), () => undefined);
    expect(request?.kind === "single" ? request.value : undefined).toBe(111);
  });
});
