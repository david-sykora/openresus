import { describe, expect, it } from "vitest";

import type { MonitorB8SetupProfile } from "@openresus/protocol";
import { monitorB8FactoryProfile } from "@openresus/protocol";

import { withLimitSetting, withPriority } from "./alarm-settings.js";
import {
  ARMED_AT,
  armedAlarms,
  evaluated,
  idsIn,
  instanceIn,
} from "./alarm-source.test-support.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { LimitField } from "./alarm-settings.js";
import type { SourceParts } from "./alarm-source.test-support.js";

/** One parameter with its limit alarms: how a value reaches the alarm system and its factory limits. */
interface LimitCase {
  readonly ids: string;
  readonly field: LimitField;
  readonly high: AlarmId;
  readonly low: AlarmId;
  readonly factoryHigh: number | "off";
  readonly factoryLow: number;
  /** A high and a low limit that differ from the factory ones. */
  readonly otherHigh: number;
  readonly otherLow: number;
  readonly with: (value: number) => SourceParts;
  /** The settings that turn the alarm on when the factory has it off. */
  readonly base: MonitorB8SetupProfile;
}

const factory = monitorB8FactoryProfile;
const nibpResult = (systolic: number, diastolic: number, mean: number): SourceParts => ({
  nibp: { lastResult: { systolic, diastolic, mean, atMs: 50_000, mode: "manual" } },
});

const CASES: readonly LimitCase[] = [
  {
    ids: "B8-ALM-020 B8-ALM-021 B8-SET-200",
    field: "hr",
    high: "tachy",
    low: "brady",
    factoryHigh: 150,
    factoryLow: 50,
    otherHigh: 120,
    otherLow: 60,
    with: (value) => ({ ecg: { hr: value } }),
    base: factory,
  },
  {
    ids: "B8-ALM-024 B8-SET-202",
    field: "spo2",
    high: "spo2High",
    low: "spo2Low",
    factoryHigh: "off",
    factoryLow: 90,
    otherHigh: 99,
    otherLow: 94,
    with: (value) => ({ spo2: { values: { spo2: value, pr: 80 } } }),
    base: factory,
  },
  {
    ids: "B8-ALM-027 B8-SET-204",
    field: "prSpo2",
    high: "prHigh",
    low: "prLow",
    factoryHigh: 150,
    factoryLow: 50,
    otherHigh: 100,
    otherLow: 70,
    with: (value) => ({ spo2: { values: { spo2: 97, pr: value } } }),
    base: withLimitSetting(factory, "prSpo2", { enabled: true }),
  },
  {
    ids: "B8-ALM-028 B8-SET-205",
    field: "nibpSys",
    high: "nibpSysHigh",
    low: "nibpSysLow",
    factoryHigh: 180,
    factoryLow: 80,
    otherHigh: 140,
    otherLow: 100,
    with: (value) => nibpResult(value, 80, 93),
    base: factory,
  },
  {
    ids: "B8-ALM-029 B8-SET-207",
    field: "nibpDia",
    high: "nibpDiaHigh",
    low: "nibpDiaLow",
    factoryHigh: 100,
    factoryLow: 40,
    otherHigh: 90,
    otherLow: 50,
    with: (value) => nibpResult(120, value, 93),
    base: factory,
  },
  {
    ids: "B8-ALM-030 B8-SET-206",
    field: "nibpMean",
    high: "nibpMeanHigh",
    low: "nibpMeanLow",
    factoryHigh: 140,
    factoryLow: 60,
    otherHigh: 110,
    otherLow: 70,
    with: (value) => nibpResult(120, 80, value),
    base: factory,
  },
  {
    ids: "B8-ALM-031 B8-SET-208",
    field: "etco2",
    high: "etco2High",
    low: "etco2Low",
    factoryHigh: 45,
    factoryLow: 30,
    otherHigh: 50,
    otherLow: 35,
    with: (value) => ({ co2: { values: { etco2: value, fi: 0, rr: 14 } } }),
    base: factory,
  },
  {
    ids: "B8-ALM-032 B8-SET-209",
    field: "rrCo2",
    high: "rrCo2High",
    low: "rrCo2Low",
    factoryHigh: 30,
    factoryLow: 8,
    otherHigh: 20,
    otherLow: 10,
    with: (value) => ({ co2: { values: { etco2: 38, fi: 0, rr: value } } }),
    base: factory,
  },
  {
    ids: "B8-ALM-034 B8-SET-210",
    field: "t1",
    high: "t1High",
    low: "t1Low",
    factoryHigh: 39,
    factoryLow: 36,
    otherHigh: 38.5,
    otherLow: 36.5,
    with: (value) => ({ temperature: { value } }),
    base: factory,
  },
];

/** The ids of the alarms that hold with a value and the settings. */
function raised(
  item: LimitCase,
  value: number,
  settings: MonitorB8SetupProfile,
): readonly string[] {
  return idsIn(evaluated({ ...item.with(value), settings }));
}

/** One step of a limit: 1 for whole numbers, 0.1 for the temperature (B8-SET-210). */
function stepOf(item: LimitCase): number {
  return item.field === "t1" ? 0.1 : 1;
}

/** `value` rounded to the step of the parameter, so that 36.1 - 0.1 does not drift. */
function near(item: LimitCase, limit: number, steps: number): number {
  return Number((limit + steps * stepOf(item)).toFixed(1));
}

describe("MonitorB8 limit alarms at the boundaries (TE-07)", () => {
  it.each(CASES)(
    "$ids the factory limits: high at the limit and above, low at the limit and below",
    (item) => {
      const { factoryHigh, factoryLow } = item;
      if (factoryHigh !== "off") {
        expect(raised(item, near(item, factoryHigh, -1), item.base)).toEqual([]);
        expect(raised(item, factoryHigh, item.base)).toEqual([item.high]);
        expect(raised(item, near(item, factoryHigh, 1), item.base)).toEqual([item.high]);
      }
      expect(raised(item, near(item, factoryLow, 1), item.base)).toEqual([]);
      expect(raised(item, factoryLow, item.base)).toEqual([item.low]);
      expect(raised(item, near(item, factoryLow, -1), item.base)).toEqual([item.low]);
    },
  );

  it.each(CASES)(
    "$ids a limit other than the factory one drives the alarm and the factory one no longer does",
    (item) => {
      const changed = withLimitSetting(
        withLimitSetting(item.base, item.field, { high: item.otherHigh }),
        item.field,
        { low: item.otherLow },
      );
      expect(raised(item, near(item, item.otherHigh, -1), changed)).toEqual([]);
      expect(raised(item, item.otherHigh, changed)).toEqual([item.high]);
      expect(raised(item, item.otherLow, changed)).toEqual([item.low]);
      expect(raised(item, near(item, item.otherLow, 1), changed)).toEqual([]);
    },
  );

  it.each(CASES)("$ids B8-ALM-004 a limit that is off never triggers", (item) => {
    const off = withLimitSetting(
      withLimitSetting(item.base, item.field, { high: "off" }),
      item.field,
      { low: "off" },
    );
    expect(raised(item, 1000, off)).toEqual([]);
    expect(raised(item, -1000, off)).toEqual([]);
  });

  it.each(CASES)(
    "$ids B8-ALM-004 an alarm that is switched off raises nothing at any value",
    (item) => {
      const switchedOff = withLimitSetting(item.base, item.field, { enabled: false });
      expect(raised(item, item.factoryLow, switchedOff)).toEqual([]);
      expect(
        raised(item, item.factoryHigh === "off" ? 1000 : item.factoryHigh, switchedOff),
      ).toEqual([]);
    },
  );

  it("B8-ALM-024 B8-SET-202 the factory SpO2 high limit is off: no alarm at 100 %", () => {
    expect(idsIn(evaluated({ spo2: { values: { spo2: 100, pr: 80 } } }))).toEqual([]);
  });

  it("B8-ALM-027 B8-SET-204 the PR alarm is off by default: no alarm at a PR of 200 or 20", () => {
    expect(idsIn(evaluated({ spo2: { values: { spo2: 97, pr: 200 } } }))).toEqual([]);
    expect(idsIn(evaluated({ spo2: { values: { spo2: 97, pr: 20 } } }))).toEqual([]);
  });

  it("B8-SET-210 a decimal limit is compared exactly: 39.0 triggers at 39.0 and not at 38.9", () => {
    expect(idsIn(evaluated({ temperature: { value: 39 } }))).toEqual(["t1High"]);
    expect(idsIn(evaluated({ temperature: { value: 38.9 } }))).toEqual([]);
    expect(idsIn(evaluated({ temperature: { value: 36 } }))).toEqual(["t1Low"]);
    expect(idsIn(evaluated({ temperature: { value: 36.1 } }))).toEqual([]);
    const lower = withLimitSetting(factory, "t1", { low: 36.1, high: 38.7 });
    expect(idsIn(evaluated({ temperature: { value: 36.1 }, settings: lower }))).toEqual(["t1Low"]);
    expect(idsIn(evaluated({ temperature: { value: 38.7 }, settings: lower }))).toEqual(["t1High"]);
  });

  it("B8-ALM-003 a value shown as `---` holds no limit alarm", () => {
    const parts: SourceParts = {
      ecg: { hr: undefined },
      spo2: { values: { spo2: undefined, pr: undefined } },
      co2: { values: { etco2: undefined, fi: undefined, rr: undefined } },
      temperature: { value: undefined },
    };
    expect(idsIn(evaluated(parts))).toEqual([]);
  });

  it("B8-ALM-020 B8-ALM-003 OQ-1464 the HR alarms compare the ECG HR, also while the HR window shows the pulse rate of the pleth", () => {
    const pleth = { ...factory, ecg: { ...factory.ecg, primaryHrSource: "pleth" } } as const;
    const ecgHigh = evaluated({
      ecg: { hr: 150 },
      spo2: { values: { spo2: 97, pr: 60 } },
      settings: pleth,
    });
    expect(idsIn(ecgHigh)).toEqual(["tachy"]);
    const prHigh = evaluated({
      ecg: { hr: 80 },
      spo2: { values: { spo2: 97, pr: 170 } },
      settings: pleth,
    });
    expect(idsIn(prHigh)).toEqual([]);
  });

  it("B8-ALM-008 a limit alarm starts with the first value that holds it and ends with the first value strictly inside, without delay or hysteresis", () => {
    const high = evaluated({ ecg: { hr: 150 } }, armedAlarms(), 100_000);
    expect(instanceIn(high, "tachy")).toMatchObject({ status: "active", activeSinceMs: 100_000 });
    const inside = evaluated({ ecg: { hr: 149 } }, high, 100_001);
    expect(idsIn(inside)).toEqual([]);
    const again = evaluated({ ecg: { hr: 150 } }, inside, 100_002);
    expect(instanceIn(again, "tachy")?.status).toBe("active");
  });
});

describe("MonitorB8 basic and critical limits (B8-ALM-038, B8-ALM-039)", () => {
  it("B8-ALM-022 B8-ALM-038 B8-SET-201 HR at or above the critical high limit is the same Tachy alarm at high priority, below it back at the basic priority", () => {
    const medium = evaluated({ ecg: { hr: 179 } });
    expect(instanceIn(medium, "tachy")).toMatchObject({ status: "active", priority: "medium" });
    const high = evaluated({ ecg: { hr: 180 } }, medium, ARMED_AT + 1);
    expect(high.set.instances).toHaveLength(1);
    expect(instanceIn(high, "tachy")).toMatchObject({ priority: "high", activeSinceMs: ARMED_AT });
    expect(high.escalated).toEqual(["tachy"]);
    const back = evaluated({ ecg: { hr: 160 } }, high, ARMED_AT + 2);
    expect(instanceIn(back, "tachy")).toMatchObject({ status: "active", priority: "medium" });
    expect(back.escalated).toEqual([]);
  });

  it("B8-ALM-023 B8-ALM-038 B8-SET-201 HR at or below the critical low limit is the same Brady alarm at high priority", () => {
    const medium = evaluated({ ecg: { hr: 41 } });
    expect(instanceIn(medium, "brady")?.priority).toBe("medium");
    const high = evaluated({ ecg: { hr: 40 } }, medium, ARMED_AT + 1);
    expect(instanceIn(high, "brady")?.priority).toBe("high");
    expect(high.escalated).toEqual(["brady"]);
  });

  it("B8-ALM-025 B8-ALM-038 B8-SET-203 SpO2 at or below the critical low limit is the same SpO2 low alarm at high priority", () => {
    const medium = evaluated({ spo2: { values: { spo2: 89, pr: 80 } } });
    expect(instanceIn(medium, "spo2Low")?.priority).toBe("medium");
    const high = evaluated({ spo2: { values: { spo2: 88, pr: 80 } } }, medium, ARMED_AT + 1);
    expect(instanceIn(high, "spo2Low")?.priority).toBe("high");
    expect(high.escalated).toEqual(["spo2Low"]);
  });

  it("B8-ALM-025 B8-SET-203 a critical SpO2 high limit raises SpO2 high to high priority", () => {
    const settings = withLimitSetting(
      withLimitSetting(factory, "spo2", { high: 98 }),
      "spo2Critical",
      { high: 100 },
    );
    const at = (spo2: number): ReturnType<typeof evaluated> =>
      evaluated({ settings, spo2: { values: { spo2, pr: 80 } } });
    expect(instanceIn(at(98), "spo2High")?.priority).toBe("medium");
    expect(instanceIn(at(100), "spo2High")?.priority).toBe("high");
  });

  it("B8-ALM-039 B8-SET-201 the critical alarms work only while their basic alarm is on", () => {
    const basicOff = withLimitSetting(factory, "hr", { enabled: false });
    expect(idsIn(evaluated({ ecg: { hr: 200 }, settings: basicOff }))).toEqual([]);
    expect(idsIn(evaluated({ ecg: { hr: 30 }, settings: basicOff }))).toEqual([]);
    const criticalOff = withLimitSetting(factory, "hrCritical", { enabled: false });
    const result = evaluated({ ecg: { hr: 200 }, settings: criticalOff });
    expect(instanceIn(result, "tachy")?.priority).toBe("medium");
  });

  it("B8-ALM-039 with the basic SpO2 alarm off the critical SpO2 limits never trigger", () => {
    const basicOff = withLimitSetting(factory, "spo2", { enabled: false });
    expect(
      idsIn(evaluated({ settings: basicOff, spo2: { values: { spo2: 50, pr: 80 } } })),
    ).toEqual([]);
  });

  it("B8-ALM-004 switching the alarm off ends an active alarm in the same frame, a latched one too", () => {
    const active = evaluated({ ecg: { hr: 180 } });
    expect(instanceIn(active, "tachy")?.status).toBe("active");
    const off = withLimitSetting(factory, "hr", { enabled: false });
    expect(idsIn(evaluated({ ecg: { hr: 180 }, settings: off }, active, ARMED_AT + 1))).toEqual([]);
    const latched = evaluated({ ecg: { hr: 80 } }, active, ARMED_AT + 1);
    expect(instanceIn(latched, "tachy")?.status).toBe("latched");
    expect(idsIn(evaluated({ ecg: { hr: 80 }, settings: off }, latched, ARMED_AT + 2))).toEqual([]);
  });
});

/** The priority fields: the alarms they drive, a value of the field other than the factory one, and the setting rows. */
const PRIORITY_CASES = [
  {
    id: "B8-SET-212",
    field: "tachy",
    alarms: ["tachy", "prHigh"],
    other: "low",
    factory: "medium",
  },
  {
    id: "B8-SET-213",
    field: "brady",
    alarms: ["brady", "prLow"],
    other: "high",
    factory: "medium",
  },
  { id: "B8-SET-216", field: "spo2High", alarms: ["spo2High"], other: "high", factory: "medium" },
  { id: "B8-SET-217", field: "spo2Low", alarms: ["spo2Low"], other: "high", factory: "medium" },
  {
    id: "B8-SET-219",
    field: "nibp",
    alarms: ["nibpSysHigh", "nibpDiaLow", "nibpMeanHigh"],
    other: "low",
    factory: "medium",
  },
  {
    id: "B8-SET-220",
    field: "co2",
    alarms: ["etco2High", "etco2Low"],
    other: "high",
    factory: "medium",
  },
  {
    id: "B8-SET-221",
    field: "rrCo2",
    alarms: ["rrCo2High", "rrCo2Low"],
    other: "high",
    factory: "medium",
  },
  {
    id: "B8-SET-223",
    field: "temperature",
    alarms: ["t1High", "t1Low"],
    other: "low",
    factory: "medium",
  },
] as const;

/** A source in which the alarm holds, with the limits widened so that the case needs no other setting. */
const VIOLATIONS: ReadonlyMap<string, SourceParts> = new Map(
  Object.entries({
    tachy: { ecg: { hr: 150 } },
    brady: { ecg: { hr: 50 } },
    prHigh: { spo2: { values: { spo2: 97, pr: 150 } } },
    prLow: { spo2: { values: { spo2: 97, pr: 50 } } },
    spo2High: { spo2: { values: { spo2: 99, pr: 80 } } },
    spo2Low: { spo2: { values: { spo2: 89, pr: 80 } } },
    nibpSysHigh: nibpResult(180, 80, 93),
    nibpDiaLow: nibpResult(120, 40, 93),
    nibpMeanHigh: nibpResult(120, 80, 140),
    etco2High: { co2: { values: { etco2: 45, fi: 0, rr: 14 } } },
    etco2Low: { co2: { values: { etco2: 30, fi: 0, rr: 14 } } },
    rrCo2High: { co2: { values: { etco2: 38, fi: 0, rr: 30 } } },
    rrCo2Low: { co2: { values: { etco2: 38, fi: 0, rr: 8 } } },
    t1High: { temperature: { value: 39 } },
    t1Low: { temperature: { value: 36 } },
  }),
);

describe("MonitorB8 priorities of the limit alarms", () => {
  it.each(PRIORITY_CASES)(
    "$id the priority field $field is the basic priority of its alarms (factory $factory, then $other)",
    ({ field, alarms, other, factory: factoryValue }) => {
      const base = withLimitSetting(
        withLimitSetting(factory, "prSpo2", { enabled: true }),
        "spo2",
        { high: 98 },
      );
      for (const id of alarms) {
        const parts = VIOLATIONS.get(id) ?? {};
        expect(instanceIn(evaluated({ ...parts, settings: base }), id)?.priority).toBe(
          factoryValue,
        );
        const settings = withPriority(base, field, other);
        expect(instanceIn(evaluated({ ...parts, settings }), id)?.priority).toBe(other);
      }
    },
  );

  it("B8-ALM-006 an active alarm takes a new priority at once and a raise to high counts as an escalation", () => {
    const active = evaluated({ ecg: { hr: 150 } });
    expect(instanceIn(active, "tachy")?.priority).toBe("medium");
    const raised = withPriority(factory, "tachy", "high");
    const next = evaluated({ ecg: { hr: 150 }, settings: raised }, active, ARMED_AT + 1);
    expect(instanceIn(next, "tachy")?.priority).toBe("high");
    expect(next.escalated).toEqual(["tachy"]);
    const lowered = evaluated(
      { ecg: { hr: 150 }, settings: withPriority(factory, "tachy", "low") },
      next,
      ARMED_AT + 2,
    );
    expect(instanceIn(lowered, "tachy")?.priority).toBe("low");
    expect(lowered.escalated).toEqual([]);
  });

  it("B8-ALM-006 a changed limit starts or ends an alarm in the frame of the change", () => {
    const quiet = evaluated({ ecg: { hr: 140 } });
    expect(idsIn(quiet)).toEqual([]);
    const tighter = withLimitSetting(factory, "hr", { high: 140 });
    const started = evaluated({ ecg: { hr: 140 }, settings: tighter }, quiet, ARMED_AT + 1);
    expect(idsIn(started)).toEqual(["tachy"]);
    const wider = evaluated({ ecg: { hr: 140 } }, started, ARMED_AT + 2);
    expect(idsIn(wider)).toEqual([]);
  });

  it("B8-ALM-006 a changed limit leaves a latched alarm latched", () => {
    const active = evaluated({ ecg: { hr: 180 } });
    const latched = evaluated({ ecg: { hr: 100 } }, active, ARMED_AT + 1);
    const changed = evaluated(
      { ecg: { hr: 100 }, settings: withLimitSetting(factory, "hr", { high: 200 }) },
      latched,
      ARMED_AT + 2,
    );
    expect(instanceIn(changed, "tachy")?.status).toBe("latched");
  });
});

describe("MonitorB8 NIBP limit alarms (B8-ALM-040, B8-ALM-204)", () => {
  it("B8-ALM-040 B8-ALM-052 the alarms read the displayed result and never the cuff pressure during a measurement", () => {
    const inflating = { phase: "inflating", dashes: false } as const;
    expect(idsIn(evaluated({ nibp: inflating }))).toEqual([]);
    expect(
      idsIn(
        evaluated({
          nibp: {
            ...inflating,
            lastResult: { systolic: 200, diastolic: 80, mean: 93, atMs: 1, mode: "manual" },
          },
        }),
      ),
    ).toEqual(["nibpSysHigh"]);
  });

  it("B8-ALM-052 without a measurement since switch-on the NIBP alarms are not armed", () => {
    const parts: SourceParts = { nibp: { started: false, ...nibpResult(200, 80, 93).nibp } };
    expect(idsIn(evaluated(parts))).toEqual([]);
  });

  it("B8-ALM-204 a new result replaces the evaluation of the previous one", () => {
    const high = evaluated(nibpResult(190, 80, 93));
    expect(idsIn(high)).toEqual(["nibpSysHigh"]);
    const low = evaluated(nibpResult(70, 80, 93), high, ARMED_AT + 1);
    expect(idsIn(low)).toEqual(["nibpSysLow"]);
    expect(idsIn(evaluated(nibpResult(120, 80, 93), low, ARMED_AT + 2))).toEqual([]);
  });

  it("B8-ALM-204 a result that 04 replaces by dashes ends the NIBP limit alarms", () => {
    const high = evaluated(nibpResult(190, 110, 150));
    expect(idsIn(high).toSorted()).toEqual(["nibpDiaHigh", "nibpMeanHigh", "nibpSysHigh"]);
    const dashes = evaluated({ nibp: { dashes: true } }, high, ARMED_AT + 1);
    expect(idsIn(dashes)).toEqual([]);
  });

  it("B8-ALM-028 B8-ALM-029 B8-ALM-030 the three NIBP values raise their alarms together", () => {
    const low = evaluated(nibpResult(70, 35, 50));
    expect(idsIn(low).toSorted()).toEqual(["nibpDiaLow", "nibpMeanLow", "nibpSysLow"]);
  });
});
