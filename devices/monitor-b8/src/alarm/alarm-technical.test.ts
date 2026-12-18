import { describe, expect, it } from "vitest";

import { NibpFailureKindSchema } from "@openresus/protocol";
import type { EcgLeads, NibpFailureKind } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { armFailure, pressStart } from "../nibp/nibp-commands.js";
import { advanceNibp } from "../nibp/nibp-step.js";
import { freshStep, inputWith } from "../nibp/nibp.test-support.js";
import { evaluateDeviceAlarms, IDLE_ALARMS } from "./alarm-model.js";
import { withPriority } from "./alarm-settings.js";
import {
  ARMED_AT,
  alarmSettings,
  evaluated,
  idsIn,
  instanceIn,
  sourceOf,
} from "./alarm-source.test-support.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { SourceParts } from "./alarm-source.test-support.js";

function leadsOf(set: EcgLeads["set"], off: EcgLeads["off"] = []): SourceParts {
  return { patient: { attachments: { ecgLeads: { set, off } } } };
}

const PROBE_OFF: SourceParts = {
  spo2: { probeOnAt: undefined, values: { spo2: undefined, pr: undefined } },
};

describe("MonitorB8 Leads off", () => {
  it("B8-ALM-070 B8-SET-215 once the ECG was valid the cable removed gives `Leads off` at once with the priority of its setting", () => {
    const off = evaluated(leadsOf("none"));
    expect(instanceIn(off, "leadsOff")).toMatchObject({
      status: "active",
      priority: "medium",
      activeSinceMs: ARMED_AT,
    });
    const high = withPriority(alarmSettings(), "leadsOff", "high");
    expect(
      instanceIn(evaluated({ ...leadsOf("none"), settings: high }), "leadsOff")?.priority,
    ).toBe("high");
    const low = withPriority(alarmSettings(), "leadsOff", "low");
    expect(instanceIn(evaluated({ ...leadsOf("none"), settings: low }), "leadsOff")?.priority).toBe(
      "low",
    );
  });

  it.each([
    ["RA", leadsOf("limb3", ["RA"])],
    ["LA", leadsOf("limb3", ["LA"])],
    ["LL", leadsOf("limb3", ["LL"])],
    ["RL of the 5-wire cable", leadsOf("limb5", ["RL"])],
    ["RL of the 12-lead cable", leadsOf("twelveLead", ["RL"])],
  ])("B8-ALM-070 OQ-1243 a limb electrode off (%s) gives `Leads off`", (_name, parts) => {
    expect(idsIn(evaluated(parts))).toEqual(["leadsOff"]);
  });

  it("B8-ALM-070 OQ-1243 a chest electrode alone gives no `Leads off`", () => {
    expect(idsIn(evaluated(leadsOf("limb5", ["V"])))).toEqual([]);
    expect(idsIn(evaluated(leadsOf("twelveLead", ["V1", "V4"])))).toEqual([]);
  });

  it("B8-ALM-070 `Leads off` ends when the cable and every limb electrode are on", () => {
    const off = evaluated(leadsOf("limb5", ["RA"]));
    expect(idsIn(off)).toEqual(["leadsOff"]);
    expect(idsIn(evaluated({}, off, ARMED_AT + 1))).toEqual([]);
  });

  it("B8-ALM-070 OQ-1262 a sensor-off alarm is armed only after its measurement was valid once since switch-on", () => {
    const fresh = { ...IDLE_ALARMS, running: true };
    const never = evaluateDeviceAlarms(fresh, sourceOf(leadsOf("limb3", ["RA"])), 0);
    expect(idsIn(never)).toEqual([]);
    const later = evaluateDeviceAlarms(never, sourceOf(leadsOf("limb3", ["RA"])), 120_000);
    expect(idsIn(later)).toEqual([]);
    const valid = evaluateDeviceAlarms(later, sourceOf(), 121_000);
    const lost = evaluateDeviceAlarms(valid, sourceOf(leadsOf("limb3", ["RA"])), 122_000);
    expect(idsIn(lost)).toEqual(["leadsOff"]);
  });

  it("B8-ALM-077 B8-ALM-050 while `Leads off` holds the HR alarms are disarmed", () => {
    const parts: SourceParts = { ...leadsOf("limb3", ["RA"]), ecg: { hr: 190 } };
    expect(idsIn(evaluated(parts))).toEqual(["leadsOff"]);
  });

  it("B8-ALM-076 `Leads off` never latches, also with every alarm latching and at high priority", () => {
    const settings = withPriority(alarmSettings({ latching: "all" }), "leadsOff", "high");
    const active = evaluated({ ...leadsOf("none"), settings });
    expect(instanceIn(active, "leadsOff")).toMatchObject({ status: "active", priority: "high" });
    expect(idsIn(evaluated({ settings }, active, ARMED_AT + 1))).toEqual([]);
  });
});

describe("MonitorB8 SpO2 probe off and No SpO2 pulse", () => {
  it("B8-ALM-071 `SpO2 probe off` starts 5 s after the probe came off once values were displayed (boundary 4.999 s / 5 s)", () => {
    const pending = evaluated(PROBE_OFF);
    expect(instanceIn(pending, "spo2ProbeOff")).toMatchObject({
      status: "pending",
      conditionSinceMs: ARMED_AT,
    });
    const before = evaluated(PROBE_OFF, pending, ARMED_AT + 4999);
    expect(instanceIn(before, "spo2ProbeOff")?.status).toBe("pending");
    const active = evaluated(PROBE_OFF, before, ARMED_AT + 5000);
    expect(instanceIn(active, "spo2ProbeOff")).toMatchObject({
      status: "active",
      priority: "medium",
    });
  });

  it("B8-ALM-071 a probe that is put on within the 5 s raises no alarm, and one that is put on ends the alarm", () => {
    const pending = evaluated(PROBE_OFF);
    expect(idsIn(evaluated({}, pending, ARMED_AT + 4000))).toEqual([]);
    const active = evaluated(PROBE_OFF, evaluated(PROBE_OFF), ARMED_AT + 5000);
    expect(idsIn(evaluated({}, active, ARMED_AT + 6000))).toEqual([]);
  });

  it("B8-ALM-071 OQ-1262 without values displayed since switch-on a probe that is off raises no alarm", () => {
    const parts: SourceParts = { spo2: { ...PROBE_OFF.spo2, seen: false } };
    const first = evaluated(parts);
    expect(idsIn(evaluated(parts, first, ARMED_AT + 10_000))).toEqual([]);
  });

  it.each([
    ["B8-SET-218 medium", "medium"],
    ["B8-SET-218 low", "low"],
  ] as const)("%s: the priority of `SpO2 probe off` is its setting", (_name, priority) => {
    const settings = withPriority(alarmSettings(), "spo2ProbeOff", priority);
    const first = evaluated({ ...PROBE_OFF, settings });
    const active = evaluated({ ...PROBE_OFF, settings }, first, ARMED_AT + 5000);
    expect(instanceIn(active, "spo2ProbeOff")?.priority).toBe(priority);
  });

  it("B8-ALM-077 B8-ALM-051 while the probe is off the SpO2 and PR alarms are disarmed", () => {
    const parts: SourceParts = { ...PROBE_OFF };
    expect(idsIn(evaluated(parts))).toEqual(["spo2ProbeOff"]);
  });

  it("B8-ALM-078 OQ-1264 OQ-1463 `No SpO2 pulse` holds when the probe is on, the patient has no pulse and the values are gone, at fixed medium", () => {
    const parts: SourceParts = {
      spo2: {
        values: { spo2: undefined, pr: undefined },
        signal: { perfusionIndex: 0, motion: false, pulsePresent: false },
      },
    };
    const state = evaluated(parts);
    expect(instanceIn(state, "noSpo2Pulse")).toMatchObject({
      status: "active",
      priority: "medium",
    });
    expect(instanceIn(evaluated({}, state, ARMED_AT + 1), "noSpo2Pulse")).toBeUndefined();
  });

  it("B8-ALM-078 it does not hold while the values are shown, with the probe off or before values were displayed", () => {
    const noPulse = { perfusionIndex: 0, motion: false, pulsePresent: false };
    expect(idsIn(evaluated({ spo2: { signal: noPulse } }))).toEqual([]);
    expect(
      idsIn(
        evaluated({
          spo2: {
            probeOnAt: undefined,
            values: { spo2: undefined, pr: undefined },
            signal: noPulse,
          },
        }),
      ),
    ).not.toContain("noSpo2Pulse");
    expect(
      idsIn(
        evaluated({
          spo2: { seen: false, values: { spo2: undefined, pr: undefined }, signal: noPulse },
        }),
      ),
    ).toEqual([]);
  });
});

describe("MonitorB8 Check sample line", () => {
  const LINE_OFF: SourceParts = {
    co2: { lineOnAt: undefined, values: { etco2: undefined, fi: undefined, rr: undefined } },
  };

  it("B8-ALM-072 `Check sample line` holds once CO2 was measured and the line is off, at fixed medium, and ends when the line is on", () => {
    const state = evaluated(LINE_OFF);
    expect(instanceIn(state, "checkSampleLine")).toMatchObject({
      status: "active",
      priority: "medium",
    });
    expect(idsIn(evaluated({}, state, ARMED_AT + 1))).toEqual([]);
  });

  it("B8-ALM-072 without CO2 measured since switch-on a line that is off raises no alarm", () => {
    expect(idsIn(evaluated({ co2: { ...LINE_OFF.co2, seen: false } }))).toEqual([]);
  });

  it("B8-ALM-054 B8-ALM-055 while the line is off the CO2 alarms are disarmed", () => {
    const parts: SourceParts = {
      co2: { lineOnAt: undefined, values: { etco2: 60, fi: 0, rr: 40 } },
    };
    expect(idsIn(evaluated(parts))).toEqual(["checkSampleLine"]);
  });
});

describe("MonitorB8 technical NIBP alarms", () => {
  const ALARM_OF_KIND: Readonly<Record<NibpFailureKind, AlarmId>> = {
    weakPulse: "checkNibp",
    motion: "checkNibp",
    timeOut: "checkNibp",
    overpressure: "nibpCuffOcclusion",
    airLeak: "nibpAirLeakageAlarm",
  };

  it.each(NibpFailureKindSchema.options)(
    "B8-ALM-073 B8-ALM-203 an NIBP failure of kind %s raises the alarm of its kind at fixed low priority",
    (kind) => {
      const input = inputWith();
      const nibp = advanceNibp(
        pressStart(armFailure(freshStep(), kind), input, 0),
        input,
        20_400,
      ).state;
      const state = evaluated({ nibp });
      const id = entryOf(ALARM_OF_KIND, kind);
      expect(idsIn(state)).toEqual([id]);
      expect(instanceIn(state, id)).toMatchObject({ status: "active", priority: "low" });
    },
  );

  it("B8-ALM-073 B8-ALM-203 the alarm lasts to the next NIBP start: a start that runs ends it", () => {
    const input = inputWith();
    const failed = advanceNibp(
      pressStart(armFailure(freshStep(), "airLeak"), input, 0),
      input,
      20_400,
    );
    const state = evaluated({ nibp: failed.state });
    expect(idsIn(state)).toEqual(["nibpAirLeakageAlarm"]);
    const waiting = pressStart(failed, input, 20_500);
    expect(idsIn(evaluated({ nibp: waiting.state }, state, ARMED_AT + 1))).toEqual([]);
    const running = advanceNibp(waiting, input, 40_000);
    expect(idsIn(evaluated({ nibp: running.state }, state, ARMED_AT + 2))).toEqual([]);
  });

  it("B8-ALM-073 B8-NBP-063 a measurement without a cuff ends with `NIBP cuff loose`", () => {
    const input = inputWith({ cuffOn: false });
    const ended = advanceNibp(pressStart(freshStep(), input, 0), input, 10_000);
    expect(idsIn(evaluated({ nibp: ended.state }))).toEqual(["nibpCuffLooseAlarm"]);
  });

  it("B8-ALM-073 B8-NBP-030 a pulseless result gives `Check NIBP`", () => {
    const input = inputWith();
    const step = advanceNibp(pressStart(freshStep(), input, 0), input, 20_399);
    const ended = advanceNibp(step, inputWith({ systolic: undefined }), 20_400);
    expect(idsIn(evaluated({ nibp: ended.state }))).toEqual(["checkNibp"]);
  });

  it("B8-ALM-076 a technical NIBP alarm ends with its condition and never latches", () => {
    const input = inputWith();
    const failed = advanceNibp(
      pressStart(armFailure(freshStep(), "motion"), input, 0),
      input,
      20_400,
    );
    const settings = alarmSettings({ latching: "all" });
    const state = evaluated({ nibp: failed.state, settings });
    expect(idsIn(state)).toEqual(["checkNibp"]);
    expect(idsIn(evaluated({ settings }, state, ARMED_AT + 1))).toEqual([]);
  });

  it("B8-ALM-077 B8-ALM-052 a technical NIBP alarm needs no arming", () => {
    const input = inputWith();
    const failed = advanceNibp(
      pressStart(armFailure(freshStep(), "timeOut"), input, 0),
      input,
      20_400,
    );
    const fresh = { ...IDLE_ALARMS, running: true };
    const state = evaluateDeviceAlarms(fresh, sourceOf({ nibp: failed.state }), 0);
    expect(idsIn(state)).toEqual(["checkNibp"]);
  });
});
