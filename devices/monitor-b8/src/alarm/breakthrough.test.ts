import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { alarmsDeadline } from "./alarm-model.js";
import {
  alarmProfile,
  audioNow,
  boxesNow,
  instanceNow,
  pressPauseKey,
  runBeats,
  setMonitored,
  signalsNow,
  slotNow,
  startAlarmRig,
  statusNow,
} from "./alarm-rig.test-support.js";
import {
  ARMED_AT,
  alarmSettings,
  armedAlarms,
  evaluated,
  instanceIn,
} from "./alarm-source.test-support.js";
import { firstPause, noPause } from "./audio-pause.js";
import { ASYSTOLE_RHYTHM, asystoleRig, tachyRig, VTACH_RHYTHM } from "./audio-rig.test-support.js";
import { isBreakthrough } from "./breakthrough.js";
import { VTACH_FORCE_AFTER_MS, VTACH_FORCE_HR_PER_MIN, vtachForceDueMs } from "./vtach-force.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmsState } from "./alarm-model.js";

afterEach(stopMonitoringRigs);

/** An alarm, its priority, the alarms at their critical limit and whether it breaks through. */
type BreakthroughRow = readonly [AlarmId, "high" | "medium" | "low", readonly AlarmId[], boolean];

const BREAKTHROUGH_ROWS: readonly BreakthroughRow[] = [
  ["asystole", "high", [], true],
  ["vfibVtach", "high", [], true],
  ["vtach", "high", [], true],
  ["vtach", "medium", [], false],
  ["tachy", "high", ["tachy"], true],
  ["brady", "high", ["brady"], true],
  ["spo2Low", "high", ["spo2Low"], true],
  ["spo2High", "high", ["spo2High"], true],
  ["tachy", "high", [], false],
  ["tachy", "medium", ["tachy"], false],
  ["leadsOff", "high", [], false],
  ["apneaCo2", "high", [], false],
  ["etco2High", "high", [], false],
];

describe("MonitorB8 breakthrough alarms", () => {
  it.each(BREAKTHROUGH_ROWS)(
    "B8-ALM-140 %s at %s priority with the critical alarms %j is a breakthrough alarm: %s",
    (id, priority, critical, expected) => {
      expect(isBreakthrough(id, priority, critical)).toBe(expected);
    },
  );

  it("B8-ALM-141 AI01 a breakthrough alarm that becomes active during the first pause is shown, sounds with the high tone and lights the red light while the pause and its countdown go on for the others", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    setMonitored(rig, { rhythm: ASYSTOLE_RHYTHM });
    rig.advance(5000);
    expect(statusNow(rig, "asystole")).toBe("active");
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: "high",
      audioPaused: false,
      leftLight: true,
      areaEntries: [{ key: "asystole", priority: "high" }],
    });
    expect(slotNow(rig)).toEqual({ icon: "paused", countdown: "1:55", group: undefined });
    expect(boxesNow(rig).hr).toBeDefined();
  });

  it("B8-ALM-141 B8-ALM-126 a breakthrough alarm also breaks through the pause of a press in advance", () => {
    const rig = startAlarmRig();
    runBeats(rig, 75, 80);
    pressPauseKey(rig);
    expect(audioNow(rig).pause).toMatchObject({ kind: "extended" });
    setMonitored(rig, { rhythm: ASYSTOLE_RHYTHM });
    rig.advance(5000);
    expect(signalsNow(rig).highestAudible).toBe("high");
  });

  it("B8-ALM-141 a medium alarm that becomes active during the pause is silent: no breakthrough without the set of B8-ALM-140", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    setMonitored(rig, { vitals: { temperatureC: 41 } });
    rig.advance(1000);
    expect(statusNow(rig, "t1High")).toBe("active");
    expect(signalsNow(rig)).toMatchObject({ highestAudible: undefined, audioPaused: true });
  });

  it("B8-ALM-142 OQ-1239 a breakthrough alarm that is active when the pause key is pressed is acknowledged like every other alarm", () => {
    const rig = asystoleRig();
    expect(signalsNow(rig).highestAudible).toBe("high");
    pressPauseKey(rig);
    expect(statusNow(rig, "asystole")).toBe("acknowledged");
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: undefined,
      audioPaused: true,
      areaEntries: [],
    });
  });

  it("B8-ALM-141 B8-ALM-007 B8-ALM-022 AI12 an acknowledged Tachy that reaches the critical limit escalates to high during the pause: active again, high tone, red light, message", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    expect(statusNow(rig, "tachy")).toBe("acknowledged");
    runBeats(rig, 12, 180);
    expect(instanceNow(rig, "tachy")).toMatchObject({ status: "active", priority: "high" });
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: "high",
      audioPaused: false,
      areaEntries: [{ key: "tachy", priority: "high" }],
    });
    expect(slotNow(rig).icon).toBe("paused");
  });

  it("B8-ALM-141 B8-ALM-007 OQ-1467 an acknowledged alarm whose priority is only set to high is not critical and stays acknowledged and silent", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    const settings = rig.snapshot().context.settings;
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...settings,
        alarms: { ...settings.alarms, priority: { ...settings.alarms.priority, tachy: "high" } },
      },
    });
    expect(instanceNow(rig, "tachy")).toMatchObject({ status: "acknowledged", priority: "high" });
    expect(signalsNow(rig).highestAudible).toBeUndefined();
  });

  it("B8-ALM-143 B8-ALM-132 AP07 nothing breaks through Pause All Audio for 5 min: Asystole stays silent and a breakthrough alarm that is active is acknowledged", () => {
    const rig = asystoleRig();
    rig.send({ type: "audio.pauseAll5" });
    expect(statusNow(rig, "asystole")).toBe("acknowledged");
    expect(signalsNow(rig).highestAudible).toBeUndefined();
    setMonitored(rig, { rhythm: VTACH_RHYTHM });
    runBeats(rig, 40, 180);
    expect(statusNow(rig, "vtach")).toBe("active");
    expect(signalsNow(rig)).toMatchObject({ highestAudible: undefined, audioPaused: true });
  });

  it("B8-ALM-143 B8-ALM-141 AI12 an acknowledged alarm that escalates to high during Pause All Audio for 5 min stays acknowledged", () => {
    const rig = tachyRig();
    rig.send({ type: "audio.pauseAll5" });
    runBeats(rig, 12, 180);
    expect(instanceNow(rig, "tachy")).toMatchObject({ status: "acknowledged", priority: "high" });
    expect(signalsNow(rig).highestAudible).toBeUndefined();
  });
});

describe("MonitorB8 V Tach below high becomes high", () => {
  const MEDIUM_VTACH = alarmSettings({
    priority: { ...monitorB8FactoryProfile.alarms.priority, vTach: "medium" },
  });

  /** `V Tach` (medium) active since `ARMED_AT + 5000`, with the HR and the limit of the test. */
  function runningAt(
    hr: number,
    afterMs: number,
    settings = MEDIUM_VTACH,
    from: AlarmsState = armedAlarms(),
  ): AlarmsState {
    return evaluated({ ecg: { hr }, patient: { rhythm: VTACH_RHYTHM }, settings }, from, afterMs);
  }

  function started(hr: number, settings = MEDIUM_VTACH): AlarmsState {
    const pending = runningAt(hr, ARMED_AT, settings);
    return runningAt(hr, ARMED_AT + 5000, settings, pending);
  }

  it("B8-SET-214 B8-ALM-148 V Tach with the set priority medium is raised at medium until 30 s have passed, and at exactly 30 s it is still medium", () => {
    const state = started(180);
    expect(instanceIn(state, "vtach")).toMatchObject({ status: "active", priority: "medium" });
    const at30 = runningAt(180, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS, MEDIUM_VTACH, state);
    expect(instanceIn(at30, "vtach")?.priority).toBe("medium");
    expect(at30.escalated).toEqual([]);
  });

  it("B8-ALM-148 B8-ALM-007 V Tach becomes high after more than 30 s with HR 180 above the limit 150 and counts as an escalation", () => {
    const state = started(180);
    const forced = runningAt(180, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 1, MEDIUM_VTACH, state);
    expect(instanceIn(forced, "vtach")).toMatchObject({ status: "active", priority: "high" });
    expect(forced.escalated).toEqual(["vtach"]);
    expect(forced.set.instances.filter((instance) => instance.id === "vtach")).toHaveLength(1);
  });

  it.each([
    [VTACH_FORCE_HR_PER_MIN, "medium"],
    [VTACH_FORCE_HR_PER_MIN + 1, "high"],
  ] as const)(
    "B8-ALM-148 with the HR limit 100 an HR of %i /min gives V Tach the priority %s: the boundary is above 150 /min",
    (hr, priority) => {
      const settings = alarmSettings({
        priority: { ...monitorB8FactoryProfile.alarms.priority, vTach: "medium" },
        hr: { enabled: true, high: 100, low: 50 },
      });
      const state = started(hr, settings);
      const later = runningAt(hr, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 1, settings, state);
      expect(instanceIn(later, "vtach")?.priority).toBe(priority);
    },
  );

  it.each([
    [160, 160, "medium"],
    [160, 161, "high"],
    [200, 199, "medium"],
  ] as const)(
    "B8-ALM-148 with the HR high limit %i and an HR of %i the priority is %s: the HR must be above the limit",
    (limit, hr, priority) => {
      const settings = alarmSettings({
        priority: { ...monitorB8FactoryProfile.alarms.priority, vTach: "medium" },
        hr: { enabled: true, high: limit, low: 50 },
      });
      const state = started(hr, settings);
      const later = runningAt(hr, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 1, settings, state);
      expect(instanceIn(later, "vtach")?.priority).toBe(priority);
    },
  );

  it("B8-ALM-148 OQ-1468 an HR limit that is OFF is never exceeded, so V Tach stays at its set priority", () => {
    const settings = alarmSettings({
      priority: { ...monitorB8FactoryProfile.alarms.priority, vTach: "medium" },
      hr: { enabled: true, high: "off", low: 50 },
    });
    const state = started(190, settings);
    const later = runningAt(190, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 1, settings, state);
    expect(instanceIn(later, "vtach")?.priority).toBe("medium");
  });

  it("B8-ALM-148 V Tach returns to its set priority as soon as the HR is no longer above 150 /min, and becomes high again when it is", () => {
    const state = started(180);
    const forced = runningAt(180, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 1, MEDIUM_VTACH, state);
    const lower = runningAt(150, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 2, MEDIUM_VTACH, forced);
    expect(instanceIn(lower, "vtach")?.priority).toBe("medium");
    const again = runningAt(152, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 3, MEDIUM_VTACH, lower);
    expect(instanceIn(again, "vtach")?.priority).toBe("high");
  });

  it("B8-ALM-148 B8-ALM-141 AI12 an acknowledged V Tach that is forced to high during a key pause is active and audible again", () => {
    const state = started(180);
    const paused: AlarmsState = {
      ...state,
      set: {
        instances: state.set.instances.map((instance) => ({ ...instance, status: "acknowledged" })),
      },
      audio: { ...state.audio, pause: firstPause(ARMED_AT + 5000) },
    };
    const forced = runningAt(180, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 1, MEDIUM_VTACH, paused);
    expect(instanceIn(forced, "vtach")).toMatchObject({ status: "active", priority: "high" });
    const unpaused = runningAt(180, ARMED_AT + 5000 + VTACH_FORCE_AFTER_MS + 1, MEDIUM_VTACH, {
      ...paused,
      audio: { ...paused.audio, pause: noPause() },
    });
    expect(instanceIn(unpaused, "vtach")?.status).toBe("acknowledged");
  });

  it("B8-ALM-148 OQ-1468 the machine wakes up one millisecond after the 30 s, and not at all for a V Tach that is high already", () => {
    const state = started(180);
    expect(vtachForceDueMs(state.set)).toBe(ARMED_AT + 5000 + 30_001);
    expect(alarmsDeadline(state, ARMED_AT + 5000)).toBe(ARMED_AT + 5000 + 30_001);
    const forced = runningAt(180, ARMED_AT + 5000 + 30_001, MEDIUM_VTACH, state);
    expect(vtachForceDueMs(forced.set)).toBeUndefined();
    expect(vtachForceDueMs(armedAlarms().set)).toBeUndefined();
    const high = started(180, alarmSettings());
    expect(instanceIn(high, "vtach")?.priority).toBe("high");
    expect(vtachForceDueMs(high.set)).toBeUndefined();
  });

  it("B8-ALM-148 B8-SET-214 on the machine V Tach of the set priority medium is raised high 30 s after it became active while the HR is 180", () => {
    const rig = startAlarmRig(
      monitoredPatient({ rhythm: VTACH_RHYTHM }),
      alarmProfile({ priority: { ...monitorB8FactoryProfile.alarms.priority, vTach: "medium" } }),
    );
    runBeats(rig, 200, 180);
    const since = instanceNow(rig, "vtach")?.activeSinceMs ?? Number.NaN;
    expect(since).toBe(35_000);
    expect(instanceNow(rig, "vtach")?.priority).toBe("high");
    expect(rig.clock.now()).toBeGreaterThan(since + 30_000);
    expect(signalsNow(rig).highestAudible).toBe("high");
  });
});
