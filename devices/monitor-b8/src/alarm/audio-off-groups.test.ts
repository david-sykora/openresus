import { afterEach, describe, expect, it } from "vitest";

import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { ALARM_IDS } from "./alarm-catalogue.js";
import {
  SECOND,
  alarmProfile,
  audioNow,
  boxesNow,
  instanceNow,
  pressPauseKey,
  setMonitored,
  signalsNow,
  slotNow,
  startAlarmRig,
} from "./alarm-rig.test-support.js";
import { inAudioOffGroup } from "./audio-off-groups.js";
import {
  ASYSTOLE_RHYTHM,
  asystoleRig,
  tachyRig,
  temperatureRig,
} from "./audio-rig.test-support.js";
import { REMINDER_PERIOD_MS } from "./audio-state.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { AudioOffGroup } from "./audio-off-groups.js";

afterEach(stopMonitoringRigs);

const APNEA_MEMBERS: readonly AlarmId[] = [
  "apneaCo2",
  "etco2High",
  "etco2Low",
  "rrCo2High",
  "rrCo2Low",
];

const ECG_MEMBERS: readonly AlarmId[] = [
  "tachy",
  "brady",
  "prHigh",
  "prLow",
  "asystole",
  "vfibVtach",
  "vtach",
];

/** A group and the alarms it silences. */
type GroupRow = readonly [AudioOffGroup, readonly AlarmId[]];

const GROUP_ROWS: readonly GroupRow[] = [
  ["none", []],
  ["apnea", APNEA_MEMBERS],
  ["ecg", ECG_MEMBERS],
  ["apneaEcg", [...APNEA_MEMBERS, ...ECG_MEMBERS]],
  ["all", ALARM_IDS],
];

describe("MonitorB8 audio-off groups: the selection and its members", () => {
  it("B8-SET-227 B8-ALM-150 OQ-1475 the group is none at the factory and a group of the profile applies at the switch-on", () => {
    expect(startAlarmRig().snapshot().context.settings.alarms.audioOffGroup).toBe("none");
    expect(slotNow(startAlarmRig())).toEqual({
      icon: undefined,
      countdown: undefined,
      group: undefined,
    });
    const rig = startAlarmRig(monitoredPatient(), alarmProfile({ audioOffGroup: "apneaEcg" }));
    expect(slotNow(rig)).toEqual({ icon: "off", countdown: undefined, group: "apneaEcg" });
  });

  it.each(["none", "apnea", "ecg", "apneaEcg", "all"] as const)(
    "B8-ALM-150 OQ-1475 the event audio.groupSelect makes %s the one selected group, whichever group was selected before",
    (group) => {
      const rig = startAlarmRig(monitoredPatient(), alarmProfile({ audioOffGroup: "ecg" }));
      rig.send({ type: "audio.groupSelect", group });
      expect(rig.snapshot().context.settings.alarms.audioOffGroup).toBe(group);
    },
  );

  it.each(GROUP_ROWS)(
    "B8-ALM-151 the group %s silences exactly its members among the 30 alarms",
    (group, members) => {
      const silenced = ALARM_IDS.filter((id) => inAudioOffGroup(group, id));
      expect(silenced).toEqual(ALARM_IDS.filter((id) => members.includes(id)));
    },
  );
});

describe("MonitorB8 audio-off groups: what they change", () => {
  it("B8-ALM-152 B8-ALM-110 an alarm of the selected group never sounds, while its message, window box and light are unchanged", () => {
    const rig = tachyRig(alarmProfile({ audioOffGroup: "ecg" }));
    expect(instanceNow(rig, "tachy")?.status).toBe("active");
    const startedAt = instanceNow(rig, "tachy")?.activeSinceMs ?? Number.NaN;
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: undefined,
      areaEntries: [{ key: "tachy", priority: "medium" }],
      audioPauseKeyYellow: true,
    });
    expect(boxesNow(rig).hr === undefined).toBe(false);
    expect(startedAt).toBe(30_000);
  });

  it("B8-ALM-152 B8-ALM-110 an alarm of another group sounds: the ECG group does not silence Leads off or the temperature alarm", () => {
    const rig = temperatureRig({ audioOffGroup: "ecg" });
    expect(signalsNow(rig).highestAudible).toBe("medium");
    const apnea = temperatureRig({ audioOffGroup: "apnea" });
    expect(signalsNow(apnea).highestAudible).toBe("medium");
    const all = temperatureRig({ audioOffGroup: "all" });
    expect(signalsNow(all).highestAudible).toBeUndefined();
    expect(signalsNow(all).areaEntries).toEqual([{ key: "t1High", priority: "medium" }]);
  });

  it("B8-ALM-152 B8-ALM-143 All Alarms Audio Off and the ECG group silence Asystole too, and nothing breaks through a selected group", () => {
    for (const group of ["ecg", "apneaEcg", "all"] as const) {
      const rig = asystoleRig(alarmProfile({ audioOffGroup: group }));
      expect(instanceNow(rig, "asystole")?.status).toBe("active");
      expect(signalsNow(rig).highestAudible).toBeUndefined();
      pressPauseKey(rig);
      setMonitored(rig, { rhythm: ASYSTOLE_RHYTHM });
      expect(signalsNow(rig).highestAudible).toBeUndefined();
    }
  });

  it("B8-ALM-153 a selected group shows the audio-off indicator with its text and turns the left part of the light blue, and selecting None removes both", () => {
    const rig = startAlarmRig();
    for (const group of ["apnea", "ecg", "apneaEcg", "all"] as const) {
      rig.send({ type: "audio.groupSelect", group });
      expect(slotNow(rig)).toEqual({ icon: "off", countdown: undefined, group });
      expect(signalsNow(rig).leftLight).toBe(true);
    }
    rig.send({ type: "audio.groupSelect", group: "none" });
    expect(slotNow(rig)).toEqual({ icon: undefined, countdown: undefined, group: undefined });
    expect(signalsNow(rig).leftLight).toBe(false);
  });

  it("B8-ALM-153 OQ-1253 B8-ALM-089 the pause indicator wins over the audio-off indicator, and None keeps the left light blue while a pause runs", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile({ audioOffGroup: "all" }));
    pressPauseKey(rig);
    expect(slotNow(rig)).toEqual({ icon: "paused", countdown: "2:00", group: undefined });
    rig.send({ type: "audio.groupSelect", group: "none" });
    expect(signalsNow(rig).leftLight).toBe(true);
    pressPauseKey(rig);
    expect(slotNow(rig).icon).toBeUndefined();
    expect(signalsNow(rig).leftLight).toBe(false);
  });

  it("B8-ALM-154 selecting a group neither starts nor ends a pause", () => {
    const rig = startAlarmRig();
    rig.send({ type: "audio.groupSelect", group: "ecg" });
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    pressPauseKey(rig);
    const pause = audioNow(rig).pause;
    rig.advance(10 * SECOND);
    rig.send({ type: "audio.groupSelect", group: "all" });
    rig.send({ type: "audio.groupSelect", group: "none" });
    expect(audioNow(rig).pause).toEqual(pause);
    expect(slotNow(rig).countdown).toBe("1:50");
  });

  it("B8-ALM-153 B8-ALM-201 B8-SET-227 B8-PWR-005 the selected group is kept over a mains loss within 15 min, and after standby the switch-on takes the group of the profile", () => {
    const rig = startAlarmRig();
    rig.send({ type: "audio.groupSelect", group: "ecg" });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.advance(60 * SECOND);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(slotNow(rig).group).toBe("ecg");
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
    expect(slotNow(rig).group).toBeUndefined();
  });
});

describe("MonitorB8 audio-off groups: the reminder", () => {
  it("B8-ALM-117 B8-SND-009 OQ-1258 OQ-1473 the reminder is planned 120 s after the first alarm of the selected group became active and then every 120 s", () => {
    const rig = temperatureRig({ audioOffGroup: "all" });
    const since = instanceNow(rig, "t1High")?.activeSinceMs ?? Number.NaN;
    expect(audioNow(rig)).toMatchObject({
      reminderTriggers: 0,
      reminderDueMs: since + REMINDER_PERIOD_MS,
    });
    rig.advance(REMINDER_PERIOD_MS - 1);
    expect(audioNow(rig).reminderTriggers).toBe(0);
    rig.advance(1);
    expect(audioNow(rig)).toMatchObject({
      reminderTriggers: 1,
      reminderDueMs: since + 2 * REMINDER_PERIOD_MS,
    });
    rig.advance(REMINDER_PERIOD_MS);
    expect(audioNow(rig).reminderTriggers).toBe(2);
    expect(signalsNow(rig).reminderTriggers).toBe(2);
  });

  it("B8-ALM-117 no reminder is planned without a selected group, for an alarm of another group or when the last alarm of the group has ended", () => {
    const none = temperatureRig();
    expect(audioNow(none).reminderDueMs).toBeUndefined();
    const other = temperatureRig({ audioOffGroup: "apnea" });
    expect(audioNow(other).reminderDueMs).toBeUndefined();
    other.advance(300 * SECOND);
    expect(audioNow(other).reminderTriggers).toBe(0);
    const rig = temperatureRig({ audioOffGroup: "all" });
    rig.advance(100 * SECOND);
    setMonitored(rig, {});
    rig.advance(SECOND);
    expect(audioNow(rig).reminderDueMs).toBeUndefined();
    setMonitored(rig, { vitals: { temperatureC: 41 } });
    rig.advance(SECOND);
    const since = instanceNow(rig, "t1High")?.activeSinceMs ?? Number.NaN;
    expect(audioNow(rig).reminderDueMs).toBe(since + REMINDER_PERIOD_MS);
    expect(audioNow(rig).reminderTriggers).toBe(0);
  });

  it("B8-ALM-117 OQ-1473 a pause key press acknowledges the group alarm, so the schedule stops at the press and starts again from the end of the pause", () => {
    const rig = temperatureRig({ audioOffGroup: "all" });
    expect(audioNow(rig).reminderDueMs).toBeDefined();
    rig.advance(30 * SECOND);
    pressPauseKey(rig);
    expect(audioNow(rig).reminderDueMs).toBeUndefined();
    rig.advance(119_999);
    expect(audioNow(rig).reminderTriggers).toBe(0);
    rig.advance(1);
    expect(audioNow(rig).reminderDueMs).toBe(rig.clock.now() + REMINDER_PERIOD_MS);
    rig.advance(REMINDER_PERIOD_MS);
    expect(audioNow(rig).reminderTriggers).toBe(1);
  });

  it("B8-ALM-117 selecting a group while an alarm of it is active plans the reminder from then, and Activate All Audible Alarms cancels it", () => {
    const rig = temperatureRig();
    expect(audioNow(rig).reminderDueMs).toBeUndefined();
    rig.advance(10 * SECOND);
    rig.send({ type: "audio.groupSelect", group: "all" });
    expect(audioNow(rig).reminderDueMs).toBe(rig.clock.now() + REMINDER_PERIOD_MS);
    rig.send({ type: "audio.activateAll" });
    expect(audioNow(rig).reminderDueMs).toBeUndefined();
  });
});
