import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { RhythmIdSchema, SessionTimeMsSchema } from "@openresus/protocol";
import type { Attachments, PatientTrends, RhythmSummary, Vitals } from "@openresus/protocol";

import { testSnapshot } from "../../session/fixtures.test-support.js";
import { CHANNEL_KEYS, buildChannels } from "./channel-model.js";

import type { Units } from "../shell/units-store.js";
import type { ChannelInputs, ChannelModel } from "./channel-model.js";

const { t } = createTranslator({ locale: "en", catalogues });

const MMHG: Units = { etco2: "mmHg", temperature: "C", bloodPressure: "mmHg" };
const KPA: Units = { etco2: "kPa", temperature: "F", bloodPressure: "kPa" };

const RHYTHMS: readonly RhythmSummary[] = [
  {
    id: RhythmIdSchema.parse("sinus"),
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  },
  {
    id: RhythmIdSchema.parse("vf-coarse"),
    labelKey: "physiology.rhythm.vfCoarse",
    category: "nonPerfusing",
    defaultRateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 300 },
  },
  {
    id: RhythmIdSchema.parse("asystole"),
    labelKey: "physiology.rhythm.asystole",
    category: "nonPerfusing",
    defaultRateBpm: null,
    rateRange: null,
  },
];

/** The vitals of the fixture snapshot: 80/min, 98 %, 120/80 (mean 93), EtCO2 38, 16/min, 36.8 °C. */
const NORMAL: Vitals = testSnapshot(1).vitals;

/** Inputs of a joined panel with a sinus rhythm; a test changes what it checks. */
function inputs(over: Partial<ChannelInputs> = {}): ChannelInputs {
  return {
    t,
    vitals: NORMAL,
    targets: {},
    drafts: {},
    trends: undefined,
    nowMs: 0,
    changeTimeMs: 0,
    rhythms: RHYTHMS,
    rhythmId: "sinus",
    units: MMHG,
    force: "hidden",
    enabled: true,
    ...over,
  };
}

/** The attachments of the fixture, every sensor on, with the changes of a test. */
function attached(over: Partial<Attachments> = {}): Attachments {
  return {
    ...testSnapshot(1).attachments,
    spo2Probe: true,
    nibpCuff: true,
    co2Line: true,
    tempProbe: true,
    ecgLeads: { set: "limb3", off: [] },
    ...over,
  };
}

function channel(model: readonly ChannelModel[], key: ChannelModel["key"]): ChannelModel {
  const found = model.find((item) => item.key === key);
  if (found === undefined) {
    throw new Error(`no channel ${key}`);
  }
  return found;
}

function of(key: ChannelModel["key"], over: Partial<ChannelInputs> = {}): ChannelModel {
  return channel(buildChannels(inputs(over)), key);
}

function trendOf(
  vital: "hr" | "spo2" | "systolic" | "diastolic",
  to: number,
  endsAtMs: number,
): PatientTrends {
  return { trends: [{ vital, to, endsAtMs: SessionTimeMsSchema.parse(endsAtMs) }] };
}

describe("channel model", () => {
  it("MX-40 builds the six channels in the order HR, SpO2, NIBP, EtCO2, RR, T with their names", () => {
    const model = buildChannels(inputs());
    expect(CHANNEL_KEYS).toEqual(["hr", "spo2", "bp", "etco2", "rr", "temperature"]);
    expect(model.map((item) => item.name)).toEqual(["HR", "SpO2", "NIBP", "EtCO2", "RR", "Temp"]);
    expect(model.map((item) => item.faders.length)).toEqual([1, 1, 2, 1, 1, 1]);
  });

  it("MX-40 colours the name of HR, SpO2 and EtCO2 and leaves the other names in the text colour", () => {
    const model = buildChannels(inputs());
    expect(model.map((item) => item.nameTone)).toEqual([
      "hr",
      "spo2",
      "neutral",
      "co2",
      "neutral",
      "neutral",
    ]);
  });

  it("MX-40 writes the value on one line: the number, NIBP as 120/80, a dash without one", () => {
    const model = buildChannels(inputs());
    expect(model.map((item) => item.valueText)).toEqual(["80", "98", "120/80", "38", "16", "36.8"]);
    const pulseless = buildChannels(
      inputs({ vitals: { ...NORMAL, spo2: null, systolic: null, diastolic: null, mean: null } }),
    );
    expect(channel(pulseless, "spo2").valueText).toBe("–");
    expect(channel(pulseless, "bp").valueText).toBe("–");
  });

  it("MX-40 shows a held value instead of the snapshot until it is acknowledged", () => {
    const model = buildChannels(inputs({ targets: { spo2: 91, systolic: 100, diastolic: 60 } }));
    expect(channel(model, "spo2").valueText).toBe("91");
    expect(channel(model, "bp").valueText).toBe("100/60");
    expect(channel(model, "spo2").faders[0]?.value).toBe(91);
  });
});

describe("channel model drafts (MX-55)", () => {
  const draftInputs = (drafts: ChannelInputs["drafts"]): Partial<ChannelInputs> => ({
    drafts,
    targets: drafts,
  });

  it("MX-55 a channel without a draft has no frame, the unit as its note and no word 'unsent' on its slider", () => {
    const model = buildChannels(inputs());
    expect(model.map((item) => item.draft)).toEqual([false, false, false, false, false, false]);
    expect(channel(model, "hr").note).toEqual({ kind: "unit", text: "/min", tone: "muted" });
    expect(channel(model, "hr").faders[0]?.valueText).toBe("80 /min");
    expect(channel(model, "hr").faders[0]?.tone).toBe("sent");
  });

  it("MX-55 a channel with a draft says 'now <current>' in the warn tone and its fader is in the draft tone", () => {
    const hr = of("hr", draftInputs({ hr: 120 }));
    expect(hr.draft).toBe(true);
    expect(hr.valueText).toBe("120");
    expect(hr.note).toEqual({ kind: "draft", text: "now 80", tone: "warn" });
    expect(hr.faders[0]?.tone).toBe("draft");
    expect(hr.faders[0]?.value).toBe(120);
    expect(hr.faders[0]?.valueText).toBe("120 /min, unsent");
  });

  it("MX-55 NIBP says 'now 120/80' and only the drafted pressure is in the draft tone", () => {
    const bp = of("bp", draftInputs({ systolic: 110 }));
    expect(bp.draft).toBe(true);
    expect(bp.valueText).toBe("110/80");
    expect(bp.note).toEqual({ kind: "draft", text: "now 120/80", tone: "warn" });
    expect(bp.faders.map((fader) => fader.tone)).toEqual(["draft", "sent"]);
    expect(bp.faders.map((fader) => fader.valueText)).toEqual(["110 mmHg, unsent", "80 mmHg"]);
  });

  it("MX-55 writes 'now' in the units of the panel (kPa, °F)", () => {
    const bp = of("bp", { ...draftInputs({ diastolic: 70 }), units: KPA });
    expect(bp.note.text).toBe("now 16.0/10.7");
    const temperature = of("temperature", { ...draftInputs({ temperatureC: 37.5 }), units: KPA });
    expect(temperature.note.text).toBe("now 98.2");
    expect(temperature.faders[0]?.valueText).toBe("99.5 °F, unsent");
  });

  it("MX-55 MX-42 the draft note comes after 'by rhythm' and 'not measurable' and before 'forced', a trend and the range", () => {
    const forced = of("spo2", { ...draftInputs({ spo2: 90 }), force: "forced" });
    expect(forced.note.kind).toBe("draft");
    const trending = of("hr", {
      ...draftInputs({ hr: 90 }),
      trends: trendOf("hr", 120, 9_000),
    });
    expect(trending.note.kind).toBe("draft");
    const aboveRange = of("hr", draftInputs({ hr: 200 }));
    expect(aboveRange.note.kind).toBe("draft");
    const noValue = of("spo2", {
      vitals: { ...NORMAL, spo2: null },
      ...draftInputs({ spo2: 90 }),
    });
    expect(noValue.note.kind).toBe("draft");
    const byRhythm = of("hr", { rhythmId: "vf-coarse", ...draftInputs({}) });
    expect(byRhythm.note.kind).toBe("byRhythm");
  });

  it("MX-55 MX-42 the disabled tone wins over the draft tone while the panel is not joined", () => {
    const hr = of("hr", { ...draftInputs({ hr: 120 }), enabled: false });
    expect(hr.draft).toBe(true);
    expect(hr.faders[0]?.tone).toBe("disabled");
  });
});

describe("channel model ranges and steps", () => {
  it.each([
    ["hr", MMHG, 0, 300, 1, 5, 0],
    ["spo2", MMHG, 0, 100, 1, 1, 0],
    ["etco2", MMHG, 0, 100, 1, 1, 0],
    ["etco2", KPA, 0, 13.3, 0.1, 0.1, 1],
    ["rr", MMHG, 0, 60, 1, 1, 0],
    ["temperature", MMHG, 20, 45, 0.1, 0.1, 1],
    ["temperature", KPA, 68, 113, 0.2, 0.2, 1],
  ] as const)(
    "MX-41 gives the %s fader %s the range %d to %d, the step %d and the − and + step %d",
    (key, units, min, max, step, largeStep, decimals) => {
      const fader = of(key, { units }).faders[0];
      expect(fader?.scale).toEqual({ min, max, step, largeStep, decimals });
    },
  );

  it("MX-41 gives the pressure faders 0 to 250 and 0 to 150 mmHg, step 1, buttons 5, and 0 to 33.3 and 0 to 20.0 kPa, step 0.1, buttons 0.7", () => {
    const mmHg = of("bp").faders.map((fader) => fader.scale);
    expect(mmHg).toEqual([
      { min: 0, max: 250, step: 1, largeStep: 5, decimals: 0 },
      { min: 0, max: 150, step: 1, largeStep: 5, decimals: 0 },
    ]);
    const kPa = of("bp", { units: KPA }).faders.map((fader) => fader.scale);
    expect(kPa).toEqual([
      { min: 0, max: 33.3, step: 0.1, largeStep: 0.7, decimals: 1 },
      { min: 0, max: 20, step: 0.1, largeStep: 0.7, decimals: 1 },
    ]);
  });

  it.each([
    ["min", 0, 0],
    ["min - 1", -1, 0],
    ["max", 300, 300],
    ["max + 1", 301, 300],
  ])("MX-41 keeps the heart rate fader inside its range: %s", (_name, hr, shown) => {
    const model = of("hr", { vitals: { ...NORMAL, hr } });
    expect(model.faders[0]?.value).toBe(shown);
  });

  it.each([
    ["hr", "hr", MMHG, 301, 300, -1, 0],
    ["spo2", "spo2", MMHG, 101, 100, -1, 0],
    ["rr", "rr", MMHG, 61, 60, -1, 0],
    ["etco2", "etco2", MMHG, 101, 100, -1, 0],
    ["etco2", "etco2", KPA, 101, 13.3, -1, 0],
    ["temperature", "temperatureC", MMHG, 45.1, 45, 19.9, 20],
    ["temperature", "temperatureC", KPA, 45.1, 113, 19.9, 68],
  ] as const)(
    "MX-41 keeps the %s fader in %# inside its range: a snapshot above the maximum ends at it, one below the minimum at it",
    (key, vital, units, above, max, below, min) => {
      const high = of(key, { units, vitals: { ...NORMAL, [vital]: above } });
      expect(high.faders[0]?.value).toBe(max);
      const low = of(key, { units, vitals: { ...NORMAL, [vital]: below } });
      expect(low.faders[0]?.value).toBe(min);
    },
  );

  it.each([
    ["mmHg", MMHG, 251, 250, 151, 150, -1, 0],
    ["kPa", KPA, 251, 33.3, 151, 20, -1, 0],
  ] as const)(
    "MX-41 keeps the pressure faders in %s inside their ranges: max + 1 ends at the maximum, min - 1 at the minimum",
    (_unit, units, systolic, systolicMax, diastolic, diastolicMax, below, min) => {
      const high = of("bp", { units, vitals: { ...NORMAL, systolic, diastolic: 80 } });
      expect(high.faders[0]?.value).toBe(systolicMax);
      const highDia = of("bp", { units, vitals: { ...NORMAL, systolic: 250, diastolic } });
      expect(highDia.faders[1]?.value).toBe(diastolicMax);
      const low = of("bp", { units, vitals: { ...NORMAL, systolic: below, diastolic: below } });
      expect(low.faders.map((fader) => fader.value)).toEqual([min, min]);
    },
  );

  it("MX-41 stops + at the maximum and − at the minimum of each channel", () => {
    const top = of("hr", { vitals: { ...NORMAL, hr: 300 } });
    expect([top.stepper.canDecrease, top.stepper.canIncrease]).toEqual([true, false]);
    const bottom = of("hr", { vitals: { ...NORMAL, hr: 0 } });
    expect([bottom.stepper.canDecrease, bottom.stepper.canIncrease]).toEqual([false, true]);
    const spo2 = of("spo2", { vitals: { ...NORMAL, spo2: 100 } });
    expect(spo2.stepper.canIncrease).toBe(false);
    const cold = of("temperature", { vitals: { ...NORMAL, temperatureC: 20 } });
    expect([cold.stepper.canDecrease, cold.stepper.canIncrease]).toEqual([false, true]);
    const hot = of("temperature", { vitals: { ...NORMAL, temperatureC: 45 } });
    expect([hot.stepper.canDecrease, hot.stepper.canIncrease]).toEqual([true, false]);
  });

  it("MX-41 steps the pressures of NIBP together and stops when neither can move", () => {
    const top = of("bp", { vitals: { ...NORMAL, systolic: 250, diastolic: 150 } });
    expect([top.stepper.canDecrease, top.stepper.canIncrease]).toEqual([true, false]);
    const bottom = of("bp", { vitals: { ...NORMAL, systolic: 0, diastolic: 0 } });
    expect([bottom.stepper.canDecrease, bottom.stepper.canIncrease]).toEqual([false, true]);
  });

  it("MX-41 keeps the systolic fader from going below the diastolic one and the other way round", () => {
    const equal = of("bp", { vitals: { ...NORMAL, systolic: 80, diastolic: 80 } });
    expect(equal.faders.map((fader) => fader.stepper.canDecrease)).toEqual([false, true]);
    expect(equal.faders.map((fader) => fader.stepper.canIncrease)).toEqual([true, false]);
  });

  it("MX-41 shows the pressures in kPa with one decimal and the temperature in °F", () => {
    const model = buildChannels(inputs({ units: KPA }));
    expect(channel(model, "bp").valueText).toBe("16.0/10.7");
    expect(channel(model, "bp").unit).toBe("kPa");
    expect(channel(model, "temperature").valueText).toBe("98.2");
    expect(channel(model, "etco2").valueText).toBe("5.1");
    expect(channel(model, "etco2").unit).toBe("kPa");
  });
});

describe("channel model notes", () => {
  it("MX-42 says 'by rhythm' and disables HR, its steps and its entry for ventricular fibrillation and asystole", () => {
    for (const rhythmId of ["vf-coarse", "asystole"]) {
      const hr = of("hr", { rhythmId, vitals: { ...NORMAL, hr: 180 } });
      expect(hr.valueText).toBe("–");
      expect(hr.note).toEqual({ kind: "byRhythm", text: "by rhythm", tone: "muted" });
      expect(hr.entryEnabled).toBe(false);
      expect(hr.faders[0]?.tone).toBe("disabled");
      expect([hr.stepper.canDecrease, hr.stepper.canIncrease]).toEqual([false, false]);
    }
  });

  it("MX-42 says 'not measurable' in the danger tone and disables SpO2 and NIBP without a pulse", () => {
    const model = buildChannels(
      inputs({ vitals: { ...NORMAL, spo2: null, systolic: null, diastolic: null, mean: null } }),
    );
    for (const key of ["spo2", "bp"] as const) {
      const item = channel(model, key);
      expect(item.note).toEqual({
        kind: "notMeasurable",
        text: "not measurable",
        tone: "danger",
      });
      expect(item.entryEnabled).toBe(false);
      expect(item.faders.map((fader) => fader.tone)).toEqual(item.faders.map(() => "disabled"));
      expect(item.faders.map((fader) => fader.value)).toEqual(
        item.faders.map((fader) => fader.scale.min),
      );
    }
  });

  it("MX-42 offers 'Force value' in place of − and + on SpO2 and NIBP only while the offer is made", () => {
    const pulseless = { ...NORMAL, spo2: null, systolic: null, diastolic: null, mean: null };
    const offered = buildChannels(inputs({ vitals: pulseless, force: "offer" }));
    expect(offered.map((item) => item.offerForce)).toEqual([
      false,
      true,
      true,
      false,
      false,
      false,
    ]);
    const hidden = buildChannels(inputs({ vitals: pulseless, force: "hidden" }));
    expect(hidden.some((item) => item.offerForce)).toBe(false);
  });

  it("MX-42 says 'forced' on SpO2 and NIBP once the measurement is forced and offers no button", () => {
    const model = buildChannels(inputs({ force: "forced" }));
    for (const key of ["spo2", "bp"] as const) {
      expect(channel(model, key).note).toEqual({ kind: "forced", text: "forced", tone: "muted" });
      expect(channel(model, key).offerForce).toBe(false);
    }
    expect(channel(model, "hr").note.kind).toBe("unit");
  });

  it("MX-117 MX-42 says '→ target in m:ss' in the warn tone, keeps the fader at the value now, marks the target and fills in the warn colour", () => {
    const model = of("hr", { trends: trendOf("hr", 120, 60_000), nowMs: 18_000 });
    expect(model.note).toEqual({ kind: "trend", text: "→ 120 in 0:42", tone: "warn" });
    expect(model.valueText).toBe("80");
    expect(model.faders[0]?.value).toBe(80);
    expect(model.faders[0]?.target).toBe(120);
    expect(model.faders[0]?.tone).toBe("trend");
    expect(model.faders[0]?.smooth).toBe(true);
    expect(model.faders[0]?.valueText).toBe("80 /min, target 120");
  });

  it("MX-117 follows the snapshot: the fader stands at each new value of the patient and the target stays", () => {
    const trends = trendOf("hr", 120, 60_000);
    const values = [80, 81, 82, 119, 120].map(
      (hr) => of("hr", { vitals: { ...NORMAL, hr }, trends, nowMs: 18_000 }).faders[0],
    );
    expect(values.map((fader) => fader?.value)).toEqual([80, 81, 82, 119, 120]);
    expect(values.map((fader) => fader?.target)).toEqual([120, 120, 120, 120, 120]);
  });

  it("MX-117 draws no marker and the normal tone without a trend, and removes both when the trend has ended", () => {
    const calm = of("hr");
    expect(calm.faders[0]?.target).toBeUndefined();
    expect(calm.faders[0]?.tone).toBe("sent");
    expect(calm.faders[0]?.valueText).toBe("80 /min");
    const ended = of("hr", { trends: trendOf("hr", 120, 9_000), nowMs: 9_001 });
    expect(ended.faders[0]?.target).toBeUndefined();
    expect(ended.faders[0]?.tone).toBe("sent");
    const lastMoment = of("hr", { trends: trendOf("hr", 120, 9_000), nowMs: 9_000 });
    expect(lastMoment.faders[0]?.target).toBe(120);
  });

  it("MX-117 keeps the target within the scale: min, max, min-1 and max+1 of the heart rate", () => {
    const at = (to: number): number | undefined =>
      of("hr", { trends: trendOf("hr", to, 60_000) }).faders[0]?.target;
    expect([at(0), at(1), at(299), at(300), at(-1), at(301)]).toEqual([0, 1, 299, 300, 0, 300]);
  });

  it("MX-117 gives each channel its current value and its target, also in the units of the panel", () => {
    const trends: PatientTrends = {
      trends: [
        { vital: "spo2", to: 90, endsAtMs: SessionTimeMsSchema.parse(60_000) },
        { vital: "etco2", to: 45, endsAtMs: SessionTimeMsSchema.parse(60_000) },
        { vital: "rr", to: 24, endsAtMs: SessionTimeMsSchema.parse(60_000) },
        { vital: "temperatureC", to: 38, endsAtMs: SessionTimeMsSchema.parse(60_000) },
      ],
    };
    const model = buildChannels(inputs({ trends }));
    expect(channel(model, "spo2").faders[0]).toMatchObject({ value: 98, target: 90 });
    expect(channel(model, "etco2").faders[0]).toMatchObject({ value: 38, target: 45 });
    expect(channel(model, "rr").faders[0]).toMatchObject({ value: 16, target: 24 });
    expect(channel(model, "temperature").faders[0]).toMatchObject({ value: 36.8, target: 38 });
    const kpa = channel(buildChannels(inputs({ trends, units: KPA })), "etco2").faders[0];
    expect(kpa?.value).toBeCloseTo(5.07, 1);
    expect(kpa?.target).toBeCloseTo(6, 1);
    expect(kpa?.valueText).toBe("5.1 kPa, target 6.0");
  });

  it("MX-117 MX-42 words the trend of NIBP with both targets and the longer time left, the faders stand at the pressures now", () => {
    const trends: PatientTrends = {
      trends: [
        { vital: "systolic", to: 110, endsAtMs: SessionTimeMsSchema.parse(60_000) },
        { vital: "diastolic", to: 70, endsAtMs: SessionTimeMsSchema.parse(30_000) },
      ],
    };
    const bp = of("bp", { trends, nowMs: 18_000 });
    expect(bp.note).toEqual({ kind: "trend", text: "→ 110/70 in 0:42", tone: "warn" });
    expect(bp.faders.map((fader) => fader.value)).toEqual([120, 80]);
    expect(bp.faders.map((fader) => fader.target)).toEqual([110, 70]);
    expect(bp.faders.map((fader) => fader.tone)).toEqual(["trend", "trend"]);
    expect(bp.faders.map((fader) => fader.valueText)).toEqual([
      "120 mmHg, target 110",
      "80 mmHg, target 70",
    ]);
    const onlySystolic = of("bp", { trends: trendOf("systolic", 100, 60_000), nowMs: 0 });
    expect(onlySystolic.note.text).toBe("→ 100/80 in 1:00");
    expect(onlySystolic.faders.map((fader) => fader.target)).toEqual([100, undefined]);
  });

  it("MX-119 a value that was sent with a change time stands under the fader and the marker moves to it at once", () => {
    const held = of("hr", { targets: { hr: 125 }, changeTimeMs: 30_000 });
    expect(held.faders[0]).toMatchObject({ value: 125, target: 125, smooth: false });
    const running = of("hr", {
      targets: { hr: 125 },
      changeTimeMs: 30_000,
      trends: trendOf("hr", 120, 60_000),
    });
    expect(running.faders[0]).toMatchObject({ value: 125, target: 125, smooth: false });
  });

  it("MX-119 with the change time 'Immediate' a held value is the fader value with no marker", () => {
    const held = of("hr", { targets: { hr: 125 }, changeTimeMs: 0 });
    expect(held.faders[0]).toMatchObject({ value: 125, target: undefined, smooth: false });
    const withTrend = of("hr", {
      targets: { hr: 125 },
      changeTimeMs: 0,
      trends: trendOf("hr", 120, 60_000),
    });
    expect(withTrend.faders[0]?.target).toBe(120);
  });

  it("MX-119 once the hold is over the fader returns to the value of the snapshot and moves towards the marker", () => {
    const trends = trendOf("hr", 125, 60_000);
    const hold = of("hr", { targets: { hr: 125 }, changeTimeMs: 30_000, trends });
    const after = of("hr", { vitals: { ...NORMAL, hr: 83 }, changeTimeMs: 30_000, trends });
    expect(hold.faders[0]).toMatchObject({ value: 125, target: 125, smooth: false });
    expect(after.faders[0]).toMatchObject({ value: 83, target: 125, smooth: true });
  });

  it("MX-119 MX-55 a draft wins over the current value and the marker keeps the target of the running trend", () => {
    const drafted = of("hr", {
      targets: { hr: 100 },
      drafts: { hr: 100 },
      changeTimeMs: 30_000,
      trends: trendOf("hr", 120, 60_000),
    });
    expect(drafted.faders[0]).toMatchObject({
      value: 100,
      target: 120,
      tone: "draft",
      smooth: false,
    });
    expect(drafted.faders[0]?.valueText).toBe("100 /min, unsent, target 120");
    const noTrend = of("hr", { targets: { hr: 100 }, drafts: { hr: 100 }, changeTimeMs: 30_000 });
    expect(noTrend.faders[0]?.target).toBeUndefined();
  });

  it("MX-119 NIBP holds and drafts each pressure on its own", () => {
    const bp = of("bp", {
      targets: { systolic: 140 },
      drafts: { diastolic: 60 },
      changeTimeMs: 30_000,
    });
    expect(bp.faders.map((fader) => fader.value)).toEqual([140, 80]);
    expect(bp.faders.map((fader) => fader.smooth)).toEqual([false, true]);
    expect(bp.faders.map((fader) => fader.target)).toEqual([140, undefined]);
  });

  it("MX-119 MX-42 a channel that cannot be operated keeps the muted fader and has no marker", () => {
    const trends = trendOf("hr", 120, 60_000);
    const byRhythm = of("hr", { rhythmId: "asystole", trends, vitals: { ...NORMAL, hr: null } });
    expect(byRhythm.faders[0]).toMatchObject({ tone: "disabled", target: undefined });
    const noPulse = of("spo2", {
      vitals: { ...NORMAL, spo2: null },
      trends: trendOf("spo2", 90, 60_000),
    });
    expect(noPulse.faders[0]).toMatchObject({ tone: "disabled", target: undefined });
    const offline = of("hr", { enabled: false, trends });
    expect(offline.faders[0]).toMatchObject({ tone: "disabled", target: undefined });
  });

  it("MX-42 RP-06 warns above and below the range of the rhythm in the warn tone and does not limit the value", () => {
    const above = of("hr", { vitals: { ...NORMAL, hr: 124 } });
    expect(above.note).toEqual({
      kind: "range",
      text: "above the rhythm range (max 100)",
      tone: "warn",
    });
    expect(above.valueText).toBe("124");
    const below = of("hr", { vitals: { ...NORMAL, hr: 45 } });
    expect(below.note.text).toBe("below the rhythm range (min 60)");
    expect(of("hr", { vitals: { ...NORMAL, hr: 100 } }).note.kind).toBe("unit");
    expect(of("hr", { vitals: { ...NORMAL, hr: 60 } }).note.kind).toBe("unit");
    expect(of("hr", { targets: { hr: 101 } }).note.kind).toBe("range");
  });

  it("MX-42 gives the range no note for a rhythm without perfusion and no other channel a range", () => {
    expect(of("hr", { rhythmId: "vf-coarse" }).note.kind).toBe("byRhythm");
    expect(of("spo2", { vitals: { ...NORMAL, spo2: 130 } }).note.kind).toBe("unit");
    expect(of("hr", { rhythmId: undefined, vitals: { ...NORMAL, hr: 250 } }).note.kind).toBe(
      "unit",
    );
  });

  it("MX-42 puts a running trend ahead of the range, the forced word ahead of the trend and no pulse ahead of both", () => {
    const trends = trendOf("hr", 150, 60_000);
    expect(of("hr", { vitals: { ...NORMAL, hr: 124 }, trends, nowMs: 0 }).note.kind).toBe("trend");
    const spo2Trend = trendOf("spo2", 90, 60_000);
    expect(of("spo2", { force: "forced", trends: spo2Trend }).note.kind).toBe("forced");
    expect(
      of("spo2", { force: "forced", trends: spo2Trend, vitals: { ...NORMAL, spo2: null } }).note
        .kind,
    ).toBe("notMeasurable");
    expect(
      of("hr", { rhythmId: "asystole", trends, vitals: { ...NORMAL, hr: null } }).note.kind,
    ).toBe("byRhythm");
  });

  it("MX-42 shows the unit when nothing else applies, NIBP as 'mmHg · MAP 93'", () => {
    const model = buildChannels(inputs());
    expect(model.map((item) => item.note.text)).toEqual([
      "/min",
      "%",
      "mmHg · MAP 93",
      "mmHg",
      "/min",
      "°C",
    ]);
    expect(of("bp", { vitals: { ...NORMAL, mean: null } }).note.text).toBe("mmHg");
    expect(of("bp", { units: KPA }).note.text).toBe("kPa · MAP 12.4");
  });

  it("MX-42 shows 'not measurable' for another channel that has no value, EtCO2 included", () => {
    const etco2 = of("etco2", { vitals: { ...NORMAL, etco2: null } });
    expect(etco2.note.kind).toBe("notMeasurable");
    expect(etco2.entryEnabled).toBe(false);
  });
});

describe("channel model sensors (MX-62)", () => {
  it("MX-62 turns the value grey and says 'monitor shows nothing' for every channel whose sensor is off, and keeps its controls", () => {
    const off: readonly (readonly [ChannelModel["key"], Partial<Attachments>])[] = [
      ["hr", { ecgLeads: { set: "none", off: [] } }],
      ["spo2", { spo2Probe: false }],
      ["bp", { nibpCuff: false }],
      ["etco2", { co2Line: false }],
      ["temperature", { tempProbe: false }],
    ];
    for (const [key, change] of off) {
      const model = of(key, { attachments: attached(change) });
      expect(model.sensorOff).toBe(true);
      expect(model.note).toEqual({
        kind: "sensorOff",
        text: "monitor shows nothing",
        tone: "muted",
      });
      expect(model.entryEnabled).toBe(true);
      expect(model.stepper.canDecrease).toBe(true);
      expect(model.stepper.canIncrease).toBe(true);
      expect(model.faders.every((fader) => fader.tone === "sent")).toBe(true);
    }
  });

  it("MX-62 leaves a channel whose sensor is on, and every channel without attachments, as it was", () => {
    for (const key of CHANNEL_KEYS) {
      expect(of(key, { attachments: attached() }).sensorOff).toBe(false);
      expect(of(key).sensorOff).toBe(false);
      expect(of(key, { attachments: attached() }).note.kind).toBe("unit");
    }
  });

  it("MX-62 makes RR follow Capnography: off with the capnography line off, on with it on, whatever else is off", () => {
    expect(of("rr", { attachments: attached({ co2Line: false }) }).sensorOff).toBe(true);
    expect(of("rr", { attachments: attached({ co2Line: false }) }).note.text).toBe(
      "monitor shows nothing",
    );
    expect(of("etco2", { attachments: attached({ co2Line: false }) }).sensorOff).toBe(true);
    expect(
      of("rr", {
        attachments: attached({
          spo2Probe: false,
          nibpCuff: false,
          tempProbe: false,
          ecgLeads: { set: "none", off: [] },
        }),
      }).sensorOff,
    ).toBe(false);
    expect(of("rr", { attachments: attached({ co2Line: false }) }).valueText).toBe("16");
  });

  it("MX-62 counts any cable as an attached ECG: three, five and twelve leads", () => {
    for (const set of ["limb3", "limb5", "twelveLead"] as const) {
      expect(of("hr", { attachments: attached({ ecgLeads: { set, off: [] } }) }).sensorOff).toBe(
        false,
      );
    }
  });

  it("MX-62 MX-42 the note comes after 'by rhythm' and 'not measurable' and before a draft, 'forced', a trend and the range", () => {
    const ecgOff = attached({ ecgLeads: { set: "none", off: [] } });
    expect(of("hr", { rhythmId: "vf-coarse", attachments: ecgOff }).note.kind).toBe("byRhythm");
    const noPulse = { ...NORMAL, spo2: null };
    expect(
      of("spo2", { vitals: noPulse, attachments: attached({ spo2Probe: false }) }).note.kind,
    ).toBe("notMeasurable");
    const drafted = of("hr", { drafts: { hr: 100 }, targets: { hr: 100 }, attachments: ecgOff });
    expect(drafted.note.kind).toBe("sensorOff");
    expect(drafted.draft).toBe(true);
    expect(
      of("spo2", { force: "forced", attachments: attached({ spo2Probe: false }) }).note.kind,
    ).toBe("sensorOff");
    expect(of("hr", { trends: trendOf("hr", 120, 60_000), attachments: ecgOff }).note.kind).toBe(
      "sensorOff",
    );
    expect(of("hr", { vitals: { ...NORMAL, hr: 120 }, attachments: ecgOff }).note.kind).toBe(
      "sensorOff",
    );
  });

  it("MX-62 writes the note in the three catalogues", () => {
    for (const locale of ["cs", "en", "uk"] as const) {
      const translate = createTranslator({ locale, catalogues }).t;
      const model = of("temperature", {
        t: translate,
        attachments: attached({ tempProbe: false }),
      });
      expect(model.note.text).toBe(translate("controlPanel.patient.sensorOff"));
    }
    expect(createTranslator({ locale: "cs", catalogues }).t("controlPanel.patient.sensorOff")).toBe(
      "monitor neukazuje",
    );
  });
});

describe("channel model names and states", () => {
  it("MX-47 names the slider '<name> <unit>', the value button 'Enter <name>, <value> <unit>' and the steps 'Decrease <name>'", () => {
    const hr = of("hr");
    expect(hr.faders[0]?.label).toBe("HR /min");
    expect(hr.valueLabel).toBe("Enter HR, 80 /min");
    expect(hr.stepper.decreaseLabel).toBe("Decrease HR");
    expect(hr.stepper.increaseLabel).toBe("Increase HR");
    const bp = of("bp");
    expect(bp.faders.map((fader) => fader.label)).toEqual(["Systolic mmHg", "Diastolic mmHg"]);
    expect(bp.valueLabel).toBe("Enter NIBP, 120/80 mmHg");
    expect(bp.stepper.decreaseLabel).toBe("Decrease NIBP");
    expect(bp.faders.map((fader) => fader.stepper.increaseLabel)).toEqual([
      "Increase Systolic",
      "Increase Diastolic",
    ]);
    expect(bp.faders.map((fader) => fader.endLabel)).toEqual(["S", "D"]);
  });

  it("MX-47 includes the unit in the value text of the slider", () => {
    expect(of("spo2").faders[0]?.valueText).toBe("98 %");
    expect(of("bp").faders.map((fader) => fader.valueText)).toEqual(["120 mmHg", "80 mmHg"]);
    expect(of("temperature", { units: KPA }).faders[0]?.valueText).toBe("98.2 °F");
  });

  it("MX-49 disables every control of every channel while the panel is not joined", () => {
    const model = buildChannels(inputs({ enabled: false }));
    for (const item of model) {
      expect(item.entryEnabled).toBe(false);
      expect([item.stepper.canDecrease, item.stepper.canIncrease]).toEqual([false, false]);
      for (const fader of item.faders) {
        expect(fader.tone).toBe("disabled");
        expect([fader.stepper.canDecrease, fader.stepper.canIncrease]).toEqual([false, false]);
      }
    }
  });

  it("MX-40 fills a sent value in ink and steps from the held value", () => {
    const model = of("spo2", { targets: { spo2: 100 } });
    expect(model.faders[0]?.tone).toBe("sent");
    expect([model.stepper.canDecrease, model.stepper.canIncrease]).toEqual([true, false]);
  });
});
