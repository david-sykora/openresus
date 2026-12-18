import { describe, expect, expectTypeOf, it } from "vitest";

import {
  ALLOWED_DEVICE_ACTIONS,
  CheckedCprMetronomePayloadSchema,
  CompressionRatioSchema,
  DEVICE_ACTION_TYPES,
  DeviceActionSchema,
  EventKeySchema,
  MAX_EVENT_KEY_LENGTH,
  MAX_PACING_RATE_PPM,
  MAX_SHOCK_ENERGY_J,
  MAX_SHOCK_NUMBER,
  MIN_PACING_RATE_PPM,
  MIN_SHOCK_ENERGY_J,
  hasMetronomePattern,
} from "./device-action.js";
import { deviceActionInputs } from "./fixtures.test-support.js";
import { DeviceIdSchema } from "./identifiers.js";
import { NIBP_FAILURE_KINDS, NibpFailureKindSchema } from "./nibp-failure.js";

import type { DeviceAction, DeviceActionType } from "./device-action.js";

const ACTION_TYPES = [
  "defibrillate",
  "pacingChanged",
  "syncChanged",
  "analysisStarted",
  "analysisDecided",
  "nibpMeasured",
  "nibpFailed",
  "twelveLeadAcquired",
  "reportTransmitted",
  "eventMarked",
  "cprMetronome",
  "powerChanged",
] as const;

function fixture(type: DeviceActionType): Record<string, unknown> {
  const found = deviceActionInputs().find((action) => action.type === type);
  if (found === undefined) {
    throw new Error(`missing fixture for ${type}`);
  }
  return { ...found };
}

function energyOf(action: DeviceAction): number | undefined {
  return action.type === "defibrillate" ? action.energyJ : undefined;
}

describe("DeviceActionSchema", () => {
  it("has one fixture for each of the v1 action types", () => {
    expect(deviceActionInputs().map((action) => action.type)).toEqual(
      expect.arrayContaining([...ACTION_TYPES]),
    );
    expect(deviceActionInputs()).toHaveLength(ACTION_TYPES.length);
  });

  it.each(ACTION_TYPES)("round-trips the %s action", (type) => {
    const input = fixture(type);
    const parsed = DeviceActionSchema.parse(input);

    expect(parsed).toEqual(input);
    expect(DeviceActionSchema.parse(JSON.parse(JSON.stringify(parsed)) as unknown)).toEqual(parsed);
  });

  it.each(ACTION_TYPES)("rejects the %s action with an extra key", (type) => {
    expect(DeviceActionSchema.safeParse({ ...fixture(type), extra: 1 }).success).toBe(false);
  });

  it.each(ACTION_TYPES)("rejects the %s action without at, and with a negative at", (type) => {
    const withoutAt = Object.fromEntries(
      Object.entries(fixture(type)).filter(([key]) => key !== "at"),
    );

    expect(DeviceActionSchema.safeParse(withoutAt).success).toBe(false);
    expect(DeviceActionSchema.safeParse({ ...fixture(type), at: -1 }).success).toBe(false);
    expect(DeviceActionSchema.safeParse({ ...fixture(type), at: 1.5 }).success).toBe(false);
  });

  it.each([
    ["an unknown type", { ...fixture("powerChanged"), type: "powerToggled" }],
    ["a missing type", { on: true, at: 1 }],
    ["an instructor command type", { type: "setRhythm", rhythmId: "sinus" }],
    ["a type of the wrong case", { ...fixture("powerChanged"), type: "PowerChanged" }],
    ["fields of another action", { type: "powerChanged", energyJ: 200, at: 1 }],
    ["a non-object", "defibrillate"],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(DeviceActionSchema.safeParse(value).success).toBe(false);
  });

  it("narrows on type", () => {
    const energies = deviceActionInputs().map((action) =>
      energyOf(DeviceActionSchema.parse(action)),
    );

    expect(energies).toEqual([200, ...Array<undefined>(ACTION_TYPES.length - 1).fill(undefined)]);
  });

  it("DeviceActionType is the union of the v1 action types", () => {
    expectTypeOf<DeviceActionType>().toEqualTypeOf<(typeof ACTION_TYPES)[number]>();
  });
});

describe("defibrillate", () => {
  it("PR-04 accepts the energy boundaries 1 and 360 J and rejects 0, 361 and 1.5", () => {
    expect(MIN_SHOCK_ENERGY_J).toBe(1);
    for (const energyJ of [1, 360]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("defibrillate"), energyJ }).success).toBe(
        true,
      );
    }
    for (const energyJ of [0, 361, 1.5]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("defibrillate"), energyJ }).success).toBe(
        false,
      );
    }
  });

  it("accepts the energy boundaries of the protocol and rejects values outside them", () => {
    for (const energyJ of [MIN_SHOCK_ENERGY_J, MAX_SHOCK_ENERGY_J]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("defibrillate"), energyJ }).success).toBe(
        true,
      );
    }
    for (const energyJ of [MIN_SHOCK_ENERGY_J - 1, MAX_SHOCK_ENERGY_J + 1, 0, -200, 150.5]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("defibrillate"), energyJ }).success).toBe(
        false,
      );
    }
  });

  it("accepts shock numbers 1 and the maximum and rejects 0, the maximum + 1 and fractions", () => {
    for (const shockNumber of [1, MAX_SHOCK_NUMBER]) {
      expect(
        DeviceActionSchema.safeParse({ ...fixture("defibrillate"), shockNumber }).success,
      ).toBe(true);
    }
    for (const shockNumber of [0, MAX_SHOCK_NUMBER + 1, 1.5, -1]) {
      expect(
        DeviceActionSchema.safeParse({ ...fixture("defibrillate"), shockNumber }).success,
      ).toBe(false);
    }
  });

  it("requires a boolean synchronized flag", () => {
    expect(
      DeviceActionSchema.safeParse({ ...fixture("defibrillate"), synchronized: "yes" }).success,
    ).toBe(false);
  });
});

describe("pacingChanged", () => {
  it("accepts the shared rate boundaries 30 and 300 (CP-06) and rejects 29 and 301", () => {
    for (const rateBpm of [MIN_PACING_RATE_PPM, MAX_PACING_RATE_PPM]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("pacingChanged"), rateBpm }).success).toBe(
        true,
      );
    }
    for (const rateBpm of [MIN_PACING_RATE_PPM - 1, MAX_PACING_RATE_PPM + 1, 60.5]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("pacingChanged"), rateBpm }).success).toBe(
        false,
      );
    }
  });

  it("accepts the current boundaries 0 and 200 mA and rejects -1 and 201", () => {
    for (const currentMa of [0, 200]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("pacingChanged"), currentMa }).success).toBe(
        true,
      );
    }
    for (const currentMa of [-1, 201, 10.5]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("pacingChanged"), currentMa }).success).toBe(
        false,
      );
    }
  });

  it("accepts both modes and rejects others", () => {
    for (const mode of ["demand", "nonDemand"]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("pacingChanged"), mode }).success).toBe(
        true,
      );
    }
    for (const mode of ["non-demand", "fixed", ""]) {
      expect(DeviceActionSchema.safeParse({ ...fixture("pacingChanged"), mode }).success).toBe(
        false,
      );
    }
  });
});

describe("syncChanged", () => {
  it.each([true, false])("accepts on = %s", (on) => {
    expect(DeviceActionSchema.parse({ type: "syncChanged", on, at: 5 })).toEqual({
      type: "syncChanged",
      on,
      at: 5,
    });
  });

  it.each([undefined, null, 1, "true"])("rejects on = %j", (on) => {
    expect(DeviceActionSchema.safeParse({ ...fixture("syncChanged"), on }).success).toBe(false);
  });
});

describe("analysisStarted", () => {
  it("carries only the time", () => {
    expect(DeviceActionSchema.parse({ type: "analysisStarted", at: 0 })).toEqual({
      type: "analysisStarted",
      at: 0,
    });
    expect(
      DeviceActionSchema.safeParse({ ...fixture("analysisStarted"), decision: "shock" }).success,
    ).toBe(false);
  });
});

describe("nibpFailed and the NIBP failure kinds", () => {
  it("NibpFailureKindSchema is the five kinds of L15-NBP-006, in order", () => {
    expect(NibpFailureKindSchema.options).toEqual([
      "weakPulse",
      "motion",
      "timeOut",
      "overpressure",
      "airLeak",
    ]);
    expect(NIBP_FAILURE_KINDS).toEqual(NibpFailureKindSchema.options);
  });

  it.each(NIBP_FAILURE_KINDS)("nibpFailed accepts the kind %s", (kind) => {
    expect(DeviceActionSchema.parse({ type: "nibpFailed", kind, at: 9 })).toEqual({
      type: "nibpFailed",
      kind,
      at: 9,
    });
  });

  it.each([undefined, null, "", "automatic", "WeakPulse", "weak_pulse", 0])(
    "nibpFailed rejects the kind %j (null and a missing kind are not a failure)",
    (kind) => {
      expect(DeviceActionSchema.safeParse({ ...fixture("nibpFailed"), kind }).success).toBe(false);
    },
  );
});

describe("pacingChanged semantics and the server-written entries", () => {
  it("pacingChanged keeps the set rate while paused (the schema is unchanged)", () => {
    const paused = { ...fixture("pacingChanged"), rateBpm: MIN_PACING_RATE_PPM, paused: true };

    expect(DeviceActionSchema.parse(paused)).toEqual(paused);
    expect(
      DeviceActionSchema.safeParse({ ...paused, rateBpm: MIN_PACING_RATE_PPM / 4 }).success,
    ).toBe(false);
  });

  it("PR-04 a device cannot send pacingCaptureChanged", () => {
    const action = {
      type: "pacingCaptureChanged",
      deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      captured: true,
      mechanical: true,
      at: 1,
    };

    expect(DeviceActionSchema.safeParse(action).success).toBe(false);
    expect(DEVICE_ACTION_TYPES).not.toContain("pacingCaptureChanged");
    expect(ALLOWED_DEVICE_ACTIONS["monitor-l15"]).not.toContain("pacingCaptureChanged");
  });

  it("allows the MonitorL15 the three new actions", () => {
    for (const type of ["syncChanged", "analysisStarted", "nibpFailed"] as const) {
      expect(ALLOWED_DEVICE_ACTIONS["monitor-l15"]).toContain(type);
    }
  });
});

describe("analysisDecided", () => {
  it("accepts shock and noShock and rejects others", () => {
    for (const decision of ["shock", "noShock"]) {
      expect(
        DeviceActionSchema.safeParse({ ...fixture("analysisDecided"), decision }).success,
      ).toBe(true);
    }
    for (const decision of ["auto", "no-shock", "", null]) {
      expect(
        DeviceActionSchema.safeParse({ ...fixture("analysisDecided"), decision }).success,
      ).toBe(false);
    }
  });
});

describe("nibpMeasured", () => {
  it("accepts the boundaries of the displayed pressures", () => {
    const low = { ...fixture("nibpMeasured"), systolic: 0, diastolic: 0, mean: 0 };
    const high = { ...fixture("nibpMeasured"), systolic: 250, diastolic: 150, mean: 250 };

    expect(DeviceActionSchema.safeParse(low).success).toBe(true);
    expect(DeviceActionSchema.safeParse(high).success).toBe(true);
  });

  it.each([
    ["systolic", 251],
    ["diastolic", 151],
    ["mean", 251],
    ["systolic", -1],
    ["diastolic", -1],
    ["mean", -1],
  ])("rejects %s = %d", (key, value) => {
    expect(DeviceActionSchema.safeParse({ ...fixture("nibpMeasured"), [key]: value }).success).toBe(
      false,
    );
  });

  it("rejects a missing or null pressure", () => {
    expect(
      DeviceActionSchema.safeParse({ ...fixture("nibpMeasured"), mean: undefined }).success,
    ).toBe(false);
    expect(DeviceActionSchema.safeParse({ ...fixture("nibpMeasured"), mean: null }).success).toBe(
      false,
    );
  });
});

describe("twelveLeadAcquired", () => {
  const REQUIRED = [
    "reportId",
    "at",
    "windowStartMs",
    "ageYears",
    "ageDefaulted",
    "sex",
    "sexDefaulted",
  ];

  it("accepts the action with all seven fields", () => {
    const input = fixture("twelveLeadAcquired");

    expect(Object.keys(input).filter((key) => key !== "type")).toEqual(REQUIRED);
    expect(DeviceActionSchema.parse(input)).toEqual(input);
  });

  it.each(REQUIRED)("rejects the action without %s", (field) => {
    expect(
      accepts(
        Object.fromEntries(
          Object.entries(fixture("twelveLeadAcquired")).filter(([key]) => key !== field),
        ),
      ),
    ).toBe(false);
  });

  it("rejects a reportId that is not a UUID", () => {
    expect(accepts({ ...fixture("twelveLeadAcquired"), reportId: "r1" })).toBe(false);
  });

  it.each([
    [0, true],
    [120, true],
    [-1, false],
    [121, false],
    [54.5, false],
    ["54", false],
    [Number.NaN, false],
  ])("ageYears %s is accepted: %s", (ageYears, expected) => {
    expect(accepts({ ...fixture("twelveLeadAcquired"), ageYears })).toBe(expected);
  });

  it.each(["male", "female"])("accepts the sex %s", (sex) => {
    expect(accepts({ ...fixture("twelveLeadAcquired"), sex })).toBe(true);
  });

  it.each(["", "other", "Male", 1, null])("rejects the sex %s", (sex) => {
    expect(accepts({ ...fixture("twelveLeadAcquired"), sex })).toBe(false);
  });

  it.each([-1, 1.5, "5", null])("rejects windowStartMs %s", (windowStartMs) => {
    expect(accepts({ ...fixture("twelveLeadAcquired"), windowStartMs })).toBe(false);
  });

  it("rejects a flag that is not a boolean", () => {
    expect(accepts({ ...fixture("twelveLeadAcquired"), ageDefaulted: "yes" })).toBe(false);
    expect(accepts({ ...fixture("twelveLeadAcquired"), sexDefaulted: 1 })).toBe(false);
  });
});

describe("reportTransmitted", () => {
  it("rejects an unknown report kind and an empty or too long site", () => {
    const base = fixture("reportTransmitted");

    expect(DeviceActionSchema.safeParse({ ...base, reportKind: "print" }).success).toBe(false);
    expect(DeviceActionSchema.safeParse({ ...base, site: "" }).success).toBe(false);
    expect(DeviceActionSchema.safeParse({ ...base, site: "s".repeat(41) }).success).toBe(false);
  });
});

describe("EventKeySchema", () => {
  it.each(["oxygen", "ivAccess", "cancel-last", "event.generic", "a", "Epinephrine_2"])(
    "accepts %s",
    (key) => {
      expect(EventKeySchema.parse(key)).toBe(key);
    },
  );

  it("accepts a key of the maximum length and rejects one more", () => {
    expect(EventKeySchema.safeParse("k".repeat(MAX_EVENT_KEY_LENGTH)).success).toBe(true);
    expect(EventKeySchema.safeParse("k".repeat(MAX_EVENT_KEY_LENGTH + 1)).success).toBe(false);
  });

  it.each(["", "1key", "key with space", "key<script>", ".key", "-key", "kéy", 5])(
    "rejects %j",
    (key) => {
      expect(EventKeySchema.safeParse(key).success).toBe(false);
    },
  );
});

describe("CompressionRatioSchema", () => {
  it.each(["30:2", "15:2", "10:1", "5:1", "15:15"])("accepts %s", (ratio) => {
    expect(CompressionRatioSchema.parse(ratio)).toBe(ratio);
  });

  it.each(["", "30", "30:", ":2", "30/2", "300:2", "30:200", "a:b", "30:2 ", "-30:2"])(
    "rejects %j",
    (ratio) => {
      expect(CompressionRatioSchema.safeParse(ratio).success).toBe(false);
    },
  );
});

describe("cprMetronome and powerChanged", () => {
  it("require boolean on flags", () => {
    expect(DeviceActionSchema.safeParse({ ...fixture("cprMetronome"), on: 1 }).success).toBe(false);
    expect(DeviceActionSchema.safeParse({ ...fixture("powerChanged"), on: "on" }).success).toBe(
      false,
    );
  });
});

describe("DEVICE_ACTION_TYPES and ALLOWED_DEVICE_ACTIONS", () => {
  it("lists every v1 action type once, in schema order", () => {
    expect(DEVICE_ACTION_TYPES).toEqual(ACTION_TYPES);
    expect(new Set(DEVICE_ACTION_TYPES).size).toBe(DEVICE_ACTION_TYPES.length);
  });

  it("allows the MonitorL15 every v1 action type", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-l15"]).toEqual(DEVICE_ACTION_TYPES);
  });

  it("has an entry for every device id", () => {
    expect(Object.keys(ALLOWED_DEVICE_ACTIONS).sort()).toEqual([...DeviceIdSchema.options].sort());
  });

  it("CP-01 FD-10 allows MonitorC3 every action type except event marking", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-c3"]).toEqual(
      DEVICE_ACTION_TYPES.filter((type) => type !== "eventMarked"),
    );
    expect(ALLOWED_DEVICE_ACTIONS["monitor-c3"]).toHaveLength(DEVICE_ACTION_TYPES.length - 1);
    expect(ALLOWED_DEVICE_ACTIONS["monitor-c3"]).not.toContain("eventMarked");
  });

  it("FD-10 allows both models the reportTransmitted action", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-c3"]).toContain("reportTransmitted");
    expect(ALLOWED_DEVICE_ACTIONS["monitor-l15"]).toContain("reportTransmitted");
  });

  it("allows MonitorC3 the twelveLeadAcquired action", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-c3"]).toContain("twelveLeadAcquired");
  });
});

describe("the actions of MonitorB8", () => {
  it("PR-02 allows exactly nibpMeasured, nibpFailed, twelveLeadAcquired and powerChanged, in schema order", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-b8"]).toEqual([
      "nibpMeasured",
      "nibpFailed",
      "twelveLeadAcquired",
      "powerChanged",
    ]);
  });

  it.each([
    "defibrillate",
    "pacingChanged",
    "syncChanged",
    "analysisStarted",
    "analysisDecided",
    "cprMetronome",
    "eventMarked",
    "reportTransmitted",
  ] as const)("PR-02 does not allow MonitorB8 the action %s", (type) => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-b8"]).not.toContain(type);
  });
});

describe("the actions of MonitorD3", () => {
  it("PR-02 allows exactly the ten actions of the model, in schema order", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-d3"]).toEqual([
      "defibrillate",
      "pacingChanged",
      "syncChanged",
      "analysisStarted",
      "analysisDecided",
      "nibpMeasured",
      "nibpFailed",
      "eventMarked",
      "cprMetronome",
      "powerChanged",
    ]);
  });

  it.each(["twelveLeadAcquired", "reportTransmitted"] as const)(
    "PR-02 does not allow MonitorD3 the action %s",
    (type) => {
      expect(ALLOWED_DEVICE_ACTIONS["monitor-d3"]).not.toContain(type);
    },
  );
});

describe("the actions of MonitorG1", () => {
  it("G1-PLT-010 allows exactly the six actions of the model, in schema order", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-g1"]).toEqual([
      "defibrillate",
      "pacingChanged",
      "syncChanged",
      "nibpMeasured",
      "nibpFailed",
      "powerChanged",
    ]);
  });

  it.each([
    "analysisStarted",
    "analysisDecided",
    "twelveLeadAcquired",
    "reportTransmitted",
    "eventMarked",
    "cprMetronome",
  ] as const)("G1-PLT-010 does not allow MonitorG1 the action %s", (type) => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-g1"]).not.toContain(type);
  });
});

function accepts(input: Record<string, unknown>): boolean {
  return DeviceActionSchema.safeParse(input).success;
}

describe("the pacingChanged action of MonitorC3", () => {
  const pacing = fixture("pacingChanged");

  it("CP-06 keeps a MonitorL15 payload without overdrive and pauseKind valid", () => {
    expect(accepts(pacing)).toBe(true);
    expect(Object.keys(DeviceActionSchema.parse(pacing))).not.toContain("overdrive");
    expect(Object.keys(DeviceActionSchema.parse(pacing))).not.toContain("pauseKind");
  });

  it.each([30, 100, 300])("CP-06 accepts a rate of %s with OVERDRIVE", (rateBpm) => {
    const payload = { ...pacing, rateBpm, mode: "demand", overdrive: true };
    expect(DeviceActionSchema.parse(payload)).toEqual(payload);
  });

  it.each([29, 301, 0, 1000])("CP-06 rejects a rate of %s", (rateBpm) => {
    expect(accepts({ ...pacing, rateBpm })).toBe(false);
  });

  it.each(["quarterRate", "stopped"])("CP-06 accepts the pause kind %s", (pauseKind) => {
    const payload = { ...pacing, paused: true, pauseKind };
    expect(DeviceActionSchema.parse(payload)).toEqual(payload);
  });

  it.each(["halved", "", "Stopped", 1, null])("CP-06 rejects the pause kind %j", (pauseKind) => {
    expect(accepts({ ...pacing, paused: true, pauseKind })).toBe(false);
  });

  it.each(["yes", 1, null])("CP-06 rejects %j as overdrive", (overdrive) => {
    expect(accepts({ ...pacing, overdrive })).toBe(false);
  });

  it("CP-06 keeps the current limit of the union at 200 mA (MonitorC3 150 is the server check)", () => {
    expect(accepts({ ...pacing, currentMa: 150 })).toBe(true);
    expect(accepts({ ...pacing, currentMa: 200 })).toBe(true);
    expect(accepts({ ...pacing, currentMa: 201 })).toBe(false);
  });
});

describe("the protocol shape the MonitorC3 spec asks for", () => {
  it("C3-PAC-100 accepts rates of 30 to 300, the overdrive flag and the stopped pause, and the current of 150 mA", () => {
    const action = {
      type: "pacingChanged",
      on: true,
      rateBpm: 300,
      currentMa: 150,
      mode: "demand",
      overdrive: true,
      paused: true,
      pauseKind: "stopped",
      at: 1000,
    };

    expect(DeviceActionSchema.parse(action)).toEqual(action);
    expect(accepts({ ...action, rateBpm: 30 })).toBe(true);
  });

  it("C3-SYN-017 reports Async, Sync and Auto Sync as on false, on with mode sync and on with mode autoSync", () => {
    for (const payload of [
      { on: false },
      { on: true, mode: "sync" },
      { on: true, mode: "autoSync" },
    ]) {
      const action = { type: "syncChanged", ...payload, at: 1000 };
      expect(DeviceActionSchema.parse(action)).toEqual(action);
    }
  });

  it("C3-CPR-020 reports the five metronome modes and the stop", () => {
    for (const payload of [
      { on: true, ratio: "30:2", patient: "adult" },
      { on: true, ratio: "30:2", patient: "child" },
      { on: true, ratio: "15:2", patient: "child" },
      { on: true, continuous: true, patient: "adult" },
      { on: true, continuous: true, patient: "child" },
      { on: false },
    ]) {
      const action = { type: "cprMetronome", ...payload, at: 1000 };
      expect(DeviceActionSchema.parse(action)).toEqual(action);
    }
  });
});

describe("the syncChanged action of MonitorC3", () => {
  const sync = fixture("syncChanged");

  it("CP-06 keeps a MonitorL15 payload without a mode valid", () => {
    expect(accepts(sync)).toBe(true);
    expect(accepts({ ...sync, on: false })).toBe(true);
  });

  it.each(["sync", "autoSync"])("CP-06 accepts the mode %s", (mode) => {
    expect(DeviceActionSchema.parse({ ...sync, mode })).toEqual({ ...sync, mode });
  });

  it.each(["async", "auto", "Sync", "", 1, null])("CP-06 rejects the mode %j", (mode) => {
    expect(accepts({ ...sync, mode })).toBe(false);
  });
});

describe("the cprMetronome action of MonitorC3", () => {
  const metronome = fixture("cprMetronome");
  const withoutRatio = { type: "cprMetronome", on: true, at: 68_000 };

  it("CP-06 keeps a MonitorL15 payload with a ratio valid", () => {
    expect(accepts(metronome)).toBe(true);
    expect(accepts({ ...metronome, on: false })).toBe(true);
  });

  it.each([
    ["adult 30:2", { ratio: "30:2", patient: "adult" }],
    ["child 30:2", { ratio: "30:2", patient: "child" }],
    ["child 15:2", { ratio: "15:2", patient: "child" }],
    ["adult continuous", { continuous: true, patient: "adult" }],
    ["child continuous", { continuous: true, patient: "child" }],
  ])("CP-06 accepts the MonitorC3 pattern %s", (_label, pattern) => {
    const payload = { ...withoutRatio, ...pattern };
    expect(DeviceActionSchema.parse(payload)).toEqual(payload);
  });

  it("CP-06 accepts a metronome that stops without a pattern (C3-CPR-020)", () => {
    expect(accepts({ type: "cprMetronome", on: false, at: 70_000 })).toBe(true);
  });

  it("CP-06 keeps ratio xor continuous for a running metronome", () => {
    expect(accepts({ ...withoutRatio, ratio: "30:2", continuous: true })).toBe(false);
    expect(accepts(withoutRatio)).toBe(false);
    expect(accepts({ ...withoutRatio, patient: "adult" })).toBe(false);
  });

  it("CP-06 refuses continuous compressions together with a ratio also when it stops", () => {
    expect(
      accepts({ type: "cprMetronome", on: false, ratio: "30:2", continuous: true, at: 1 }),
    ).toBe(false);
  });

  it.each([false, 1, "yes", null])(
    "CP-06 accepts continuous only as true, not %j",
    (continuous) => {
      expect(accepts({ ...withoutRatio, continuous })).toBe(false);
    },
  );

  it.each(["teen", "Adult", "", 1, null])("CP-06 rejects the patient %j", (patient) => {
    expect(accepts({ ...metronome, patient })).toBe(false);
  });

  it("CP-06 states the rule as a function and as the schema of the event log entry", () => {
    expect(hasMetronomePattern({ on: true, ratio: "30:2" })).toBe(true);
    expect(hasMetronomePattern({ on: true, continuous: true })).toBe(true);
    expect(hasMetronomePattern({ on: true })).toBe(false);
    expect(hasMetronomePattern({ on: false })).toBe(true);
    expect(hasMetronomePattern({ on: false, ratio: "30:2", continuous: true })).toBe(false);
    expect(
      CheckedCprMetronomePayloadSchema.safeParse({ on: true, continuous: true, at: 1 }).success,
    ).toBe(true);
    expect(CheckedCprMetronomePayloadSchema.safeParse({ on: true, at: 1 }).success).toBe(false);
  });
});

describe("the defibrillate action of MonitorC3", () => {
  it("CP-06 accepts the energies of both models within the shared limits", () => {
    for (const energyJ of [2, 5, 200, 360]) {
      expect(accepts({ ...fixture("defibrillate"), energyJ })).toBe(true);
    }
  });
});
