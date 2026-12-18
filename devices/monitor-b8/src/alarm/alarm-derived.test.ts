import { describe, expect, it } from "vitest";

import { monitorB8FactoryProfile, PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import { ASYSTOLE, SINUS_60 } from "../monitoring/patient.test-support.js";
import { evaluateDeviceAlarms, IDLE_ALARMS } from "./alarm-model.js";
import { withLimitSetting, withPriority } from "./alarm-settings.js";
import {
  ARMED_AT,
  alarmSettings,
  armedAlarms,
  evaluated,
  idsIn,
  instanceIn,
  sourceOf,
} from "./alarm-source.test-support.js";

import type { AlarmsState } from "./alarm-model.js";
import type { SourceParts } from "./alarm-source.test-support.js";

const factory = monitorB8FactoryProfile;

function rhythmOf(generatorId: string, rateBpm: number | null): PatientRhythm {
  return PatientRhythmSchema.parse({
    ...SINUS_60,
    id: generatorId,
    generator: { id: generatorId, params: {} },
    rateBpm,
  });
}

const VFIB = rhythmOf("fibrillation", 300);
const VTACH = rhythmOf("ventricular", 180);

function withRhythm(rhythm: PatientRhythm, more: SourceParts = {}): SourceParts {
  return { ...more, patient: { rhythm, ...more.patient } };
}

/** The alarms after the rhythm has been seen from a time, one evaluation per given time. */
function after(
  rhythm: PatientRhythm,
  times: readonly number[],
  from: AlarmsState = armedAlarms(),
  more: SourceParts = {},
): AlarmsState {
  return times.reduce((state, nowMs) => evaluated(withRhythm(rhythm, more), state, nowMs), from);
}

describe("MonitorB8 derived arrhythmia alarms", () => {
  it.each([
    ["B8-ALM-035 B8-ALM-062 Asystole", ASYSTOLE, "asystole"],
    ["B8-ALM-036 B8-ALM-062 V Fib/V Tach", VFIB, "vfibVtach"],
    ["B8-ALM-037 B8-ALM-062 V Tach", VTACH, "vtach"],
  ] as const)(
    "%s starts 5 s after its class is first seen with the alarms armed (boundary 4.999 s / 5 s) with its priority",
    (_name, rhythm, id) => {
      const first = after(rhythm, [ARMED_AT]);
      expect(instanceIn(first, id)).toMatchObject({
        status: "pending",
        conditionSinceMs: ARMED_AT,
      });
      const before = after(rhythm, [ARMED_AT + 4999], first);
      expect(instanceIn(before, id)?.status).toBe("pending");
      const started = after(rhythm, [ARMED_AT + 5000], before);
      expect(instanceIn(started, id)).toMatchObject({
        status: "active",
        priority: "high",
        activeSinceMs: ARMED_AT + 5000,
      });
    },
  );

  it("B8-ALM-062 a change of class restarts the 5 s", () => {
    const pending = after(VFIB, [ARMED_AT, ARMED_AT + 3000]);
    const changed = after(ASYSTOLE, [ARMED_AT + 4000], pending);
    expect(idsIn(changed)).toEqual(["asystole"]);
    expect(instanceIn(changed, "asystole")?.conditionSinceMs).toBe(ARMED_AT + 4000);
    const notYet = after(ASYSTOLE, [ARMED_AT + 8999], changed);
    expect(instanceIn(notYet, "asystole")?.status).toBe("pending");
    const active = after(ASYSTOLE, [ARMED_AT + 9000], notYet);
    expect(instanceIn(active, "asystole")?.status).toBe("active");
  });

  it("B8-ALM-062 a rhythm that leaves its class before the 5 s are over raises no alarm", () => {
    const pending = after(ASYSTOLE, [ARMED_AT]);
    const gone = evaluated({}, pending, ARMED_AT + 4000);
    expect(idsIn(gone)).toEqual([]);
  });

  it("B8-ALM-062 B8-ALM-146 it ends in the frame the rhythm leaves its class when no alarm latches", () => {
    const none = alarmSettings({ latching: "none" });
    const active = after(ASYSTOLE, [ARMED_AT, ARMED_AT + 5000], armedAlarms(), { settings: none });
    expect(instanceIn(active, "asystole")?.status).toBe("active");
    const ended = evaluated({ settings: none }, active, ARMED_AT + 5001);
    expect(idsIn(ended)).toEqual([]);
  });

  it("B8-ALM-062 B8-ALM-144 with the factory latching a high priority alarm stays latched when its rhythm ends", () => {
    const active = after(ASYSTOLE, [ARMED_AT, ARMED_AT + 5000]);
    const ended = evaluated({}, active, ARMED_AT + 5001);
    expect(instanceIn(ended, "asystole")?.status).toBe("latched");
  });

  it("B8-ALM-063 only one derived alarm is active at a time", () => {
    const first = after(ASYSTOLE, [ARMED_AT, ARMED_AT + 5000]);
    const second = after(VFIB, [ARMED_AT + 5001], first);
    const active = second.set.instances.filter((instance) => instance.status === "active");
    expect(active.map((instance) => instance.id)).toEqual([]);
    expect(second.set.instances.map((instance) => instance.id).toSorted()).toEqual([
      "asystole",
      "vfibVtach",
    ]);
    expect(instanceIn(second, "asystole")?.status).toBe("latched");
    expect(instanceIn(second, "vfibVtach")?.status).toBe("pending");
  });

  it("B8-ALM-063 B8-SET-214 `V Tach` has the priority of its setting; `Asystole` and `V Fib/V Tach` are fixed high", () => {
    const medium = withPriority(alarmSettings(), "vTach", "medium");
    const vtach = after(VTACH, [ARMED_AT, ARMED_AT + 5000], armedAlarms(), { settings: medium });
    expect(instanceIn(vtach, "vtach")?.priority).toBe("medium");
    const asystole = after(ASYSTOLE, [ARMED_AT, ARMED_AT + 5000], armedAlarms(), {
      settings: withPriority(alarmSettings(), "tachy", "low"),
    });
    expect(instanceIn(asystole, "asystole")?.priority).toBe("high");
    const factoryVtach = after(VTACH, [ARMED_AT, ARMED_AT + 5000]);
    expect(instanceIn(factoryVtach, "vtach")?.priority).toBe("high");
  });

  it("B8-ALM-050 the derived alarms are armed with the HR alarms: not before 30 s of valid ECG, and not while the ECG is invalid", () => {
    const fresh: AlarmsState = { ...IDLE_ALARMS, running: true };
    const t0 = evaluateDeviceAlarms(fresh, sourceOf(withRhythm(ASYSTOLE)), 0);
    expect(idsIn(t0)).toEqual([]);
    const armed = evaluateDeviceAlarms(t0, sourceOf(withRhythm(ASYSTOLE)), 30_000);
    expect(instanceIn(armed, "asystole")?.status).toBe("pending");
    const invalid = evaluateDeviceAlarms(
      armed,
      sourceOf(
        withRhythm(ASYSTOLE, {
          patient: { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } },
        }),
      ),
      32_000,
    );
    expect(instanceIn(invalid, "asystole")).toBeUndefined();
  });

  it("B8-ALM-064 while a derived alarm is active Tachy and Brady are not raised and an active one ends in that frame", () => {
    const hr: SourceParts = { ecg: { hr: 40 } };
    const brady = evaluated(hr);
    expect(instanceIn(brady, "brady")?.status).toBe("active");
    const pending = after(ASYSTOLE, [ARMED_AT + 1], brady, hr);
    expect(instanceIn(pending, "brady")?.status).toBe("active");
    const derived = after(ASYSTOLE, [ARMED_AT + 5001], pending, hr);
    expect(instanceIn(derived, "asystole")?.status).toBe("active");
    expect(instanceIn(derived, "brady")).toBeUndefined();
    const tachy = after(VTACH, [ARMED_AT + 10_001, ARMED_AT + 15_001], derived, {
      ecg: { hr: 190 },
    });
    expect(idsIn(tachy)).not.toContain("tachy");
  });

  it("B8-ALM-064 the critical Tachy and Brady are not raised either while a derived alarm is active", () => {
    const active = after(VTACH, [ARMED_AT, ARMED_AT + 5000], armedAlarms(), { ecg: { hr: 190 } });
    expect(idsIn(active)).toEqual(["vtach"]);
  });

  it("B8-ALM-064 Tachy and Brady are raised again once the derived alarm has ended", () => {
    const active = after(ASYSTOLE, [ARMED_AT, ARMED_AT + 5000], armedAlarms(), {
      settings: alarmSettings({ latching: "none" }),
    });
    const over = evaluated(
      { ecg: { hr: 40 }, settings: alarmSettings({ latching: "none" }) },
      active,
      ARMED_AT + 6000,
    );
    expect(idsIn(over)).toEqual(["brady"]);
  });

  it("B8-ALM-065 noise and motion flags of the snapshot raise no arrhythmia alarm and no technical alarm of their own", () => {
    const noisy: SourceParts = { patient: { flags: { ecgNoise: true, motion: true } } };
    const state = after(SINUS_60, [ARMED_AT, ARMED_AT + 60_000], armedAlarms(), noisy);
    expect(idsIn(state)).toEqual([]);
  });

  it("B8-ALM-061 B8-ALM-060 a ventricular rhythm at 100 /min raises no alarm and at 101 /min `V Tach`", () => {
    const at100 = after(rhythmOf("ventricular", 100), [ARMED_AT, ARMED_AT + 10_000]);
    expect(idsIn(at100)).toEqual([]);
    const at101 = after(rhythmOf("ventricular", 101), [ARMED_AT, ARMED_AT + 5000]);
    expect(instanceIn(at101, "vtach")?.status).toBe("active");
  });

  it("B8-ALM-066 a fine VF is `V Fib/V Tach`, never `Asystole`", () => {
    const fine = PatientRhythmSchema.parse({
      ...VFIB,
      shockAdvisory: { peakToPeakMv: 0.05, rateBpm: 300, qrsMs: 0, pulseless: true },
    });
    const state = after(fine, [ARMED_AT, ARMED_AT + 5000]);
    expect(idsIn(state)).toEqual(["vfibVtach"]);
  });

  it("B8-ALM-064 the limits of Tachy stay the limits of the profile while no derived alarm holds", () => {
    const settings = withLimitSetting(factory, "hr", { high: 100 });
    expect(idsIn(evaluated({ ecg: { hr: 110 }, settings }))).toEqual(["tachy"]);
  });
});
