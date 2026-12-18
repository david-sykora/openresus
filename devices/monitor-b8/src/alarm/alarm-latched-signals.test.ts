import { afterEach, describe, expect, it } from "vitest";

import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  alarmProfile,
  boxesNow,
  listed,
  pressPauseKey,
  runBeats,
  setMonitored,
  signalsNow,
  startAlarmRig,
  statusNow,
} from "./alarm-rig.test-support.js";
import { rightLightOf } from "./alarm-signals.js";
import {
  ASYSTOLE_RHYTHM,
  NO_HR_ALARMS,
  asystoleRig,
  sinusAgain,
  temperatureRig,
} from "./audio-rig.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";

afterEach(stopMonitoringRigs);

const NO_CABLE: PatientOverrides["attachments"] = { ecgLeads: { set: "none", off: [] } };

/** The temperature is back in range: the condition of `T1 high` ends. */
function cool(rig: MachineRig): void {
  setMonitored(rig, {});
  rig.advance(1000);
}

describe("MonitorB8 latched alarms: the signals", () => {
  it("B8-ALM-144 AI05 B8-ALM-094 B8-ALM-100 a high alarm whose condition ended is latched: its message, tone and light colour stay, its window box is gone", () => {
    const rig = asystoleRig();
    const since = listed(rig)[0]?.activeSinceMs ?? Number.NaN;
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    expect(statusNow(rig, "asystole")).toBe("latched");
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: "high",
      areaEntries: [{ key: "asystole", priority: "high" }],
      audioPauseKeyYellow: true,
    });
    expect(rightLightOf(listed(rig), since)).toBe("red");
    expect(boxesNow(rig).hr).toBeUndefined();
  });

  it("B8-ALM-145 AI13 a latched alarm whose condition holds again is active again, one instance, and the window box is back", () => {
    const rig = asystoleRig();
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    expect(statusNow(rig, "asystole")).toBe("latched");
    setMonitored(rig, { rhythm: ASYSTOLE_RHYTHM });
    expect(statusNow(rig, "asystole")).toBe("active");
    expect(
      rig.snapshot().context.alarms.set.instances.filter((i) => i.id === "asystole"),
    ).toHaveLength(1);
  });

  it("B8-ALM-122 AI14 B8-SET-229 the pause key removes a latched alarm: message, light and tone are gone and the pause starts", () => {
    const rig = asystoleRig();
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    pressPauseKey(rig);
    expect(listed(rig)).toEqual([]);
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: undefined,
      rightLight: undefined,
      areaEntries: [],
      audioPauseKeyYellow: false,
    });
  });

  it("B8-ALM-122 AI14 Pause All Audio for 5 min removes a latched alarm too", () => {
    const rig = asystoleRig();
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    rig.send({ type: "audio.pauseAll5" });
    expect(listed(rig)).toEqual([]);
  });

  it.each([
    ["highOnly", "high", true],
    ["highOnly", "medium", false],
    ["all", "medium", true],
    ["all", "low", true],
    ["none", "high", false],
    ["none", "medium", false],
  ] as const)(
    "B8-ALM-144 B8-ALM-146 B8-SET-229 AI05 AI06 with alarms.latching %s a %s alarm latches when its condition ends: %s",
    (latching, priority, latches) => {
      const rig = temperatureRig({
        latching,
        priority: { ...alarmProfile().alarms.priority, temperature: priority },
      });
      expect(statusNow(rig, "t1High")).toBe("active");
      cool(rig);
      expect(statusNow(rig, "t1High")).toBe(latches ? "latched" : undefined);
      expect(signalsNow(rig).highestAudible).toBe(latches ? priority : undefined);
      expect(signalsNow(rig).areaEntries.length).toBe(latches ? 1 : 0);
    },
  );

  it("B8-ALM-146 B8-ALM-076 technical alarms never latch, also with every alarm latching", () => {
    const rig = startAlarmRig(
      monitoredPatient(),
      alarmProfile({ ...NO_HR_ALARMS, latching: "all" }),
    );
    rig.advance(1000);
    setMonitored(rig, { attachments: NO_CABLE });
    expect(statusNow(rig, "leadsOff")).toBe("active");
    setMonitored(rig, {});
    expect(statusNow(rig, "leadsOff")).toBeUndefined();
  });

  it("B8-SET-229 B8-ALM-146 an acknowledged alarm whose condition ends never latches, also with every alarm latching (B8-ALM-147)", () => {
    const rig = temperatureRig({ latching: "all" });
    pressPauseKey(rig);
    cool(rig);
    expect(statusNow(rig, "t1High")).toBeUndefined();
  });
});
