import { afterEach, describe, expect, it } from "vitest";

import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { NIBP_START_KEY, examplePatient, touchAt } from "../machine/nibp-rig.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  SECOND,
  alarmProfile,
  audioNow,
  boxesNow,
  instanceNow,
  listed,
  listedIds,
  pressPauseKey,
  runBeats,
  setMonitored,
  signalsNow,
  slotNow,
  startAlarmRig,
  statusNow,
} from "./alarm-rig.test-support.js";
import { rightLightOf } from "./alarm-signals.js";
import { asystoleRig, sinusAgain, tachyRig, temperatureRig } from "./audio-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";

afterEach(stopMonitoringRigs);

const NO_CABLE: PatientOverrides["attachments"] = { ecgLeads: { set: "none", off: [] } };

describe("MonitorB8 audio pause: the first press", () => {
  it("B8-ALM-120 B8-ALM-121 B8-ALM-131 AP01 AP09 AI09 a press with an active alarm acknowledges it and starts the 2 min pause: 2:00, then 1:58 two seconds later, tone and message gone, window box and key stay", () => {
    const rig = tachyRig();
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: "medium",
      rightLight: "yellow",
      leftLight: false,
    });
    pressPauseKey(rig);
    expect(slotNow(rig)).toEqual({ icon: "paused", countdown: "2:00", group: undefined });
    rig.advance(999);
    expect(slotNow(rig).countdown).toBe("2:00");
    rig.advance(1);
    expect(slotNow(rig).countdown).toBe("1:59");
    rig.advance(1000);
    expect(slotNow(rig).countdown).toBe("1:58");
    expect(statusNow(rig, "tachy")).toBe("acknowledged");
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: undefined,
      audioPaused: true,
      leftLight: true,
      rightLight: undefined,
      audioPauseKeyYellow: true,
      areaEntries: [],
    });
    expect(boxesNow(rig).hr).toBeDefined();
  });

  it("B8-ALM-128 B8-ALM-129 AP06 AI11 the pause ends when the countdown reaches 0:00 and the acknowledged alarm is active again with message, tone and light", () => {
    const rig = temperatureRig();
    pressPauseKey(rig);
    rig.advance(119_999);
    expect(slotNow(rig).countdown).toBe("0:01");
    expect(statusNow(rig, "t1High")).toBe("acknowledged");
    rig.advance(1);
    expect(slotNow(rig)).toEqual({ icon: undefined, countdown: undefined, group: undefined });
    expect(statusNow(rig, "t1High")).toBe("active");
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: "medium",
      audioPaused: false,
      leftLight: false,
      areaEntries: [{ key: "t1High", priority: "medium" }],
    });
    expect(audioNow(rig).pause).toEqual({ status: "none" });
  });

  it("B8-ALM-122 AI14 the press removes a latched alarm: a high alarm whose condition ended no longer shows, sounds or lights the light", () => {
    const rig = asystoleRig();
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    expect(statusNow(rig, "asystole")).toBe("latched");
    expect(signalsNow(rig).highestAudible).toBe("high");
    pressPauseKey(rig);
    expect(statusNow(rig, "asystole")).toBeUndefined();
    expect(listedIds(rig)).toEqual([]);
    expect(signalsNow(rig)).toMatchObject({ highestAudible: undefined, areaEntries: [] });
    expect(slotNow(rig).icon).toBe("paused");
  });

  it("B8-ALM-123 AI07 AI15 the press deactivates Leads off: no message, light share or tone, the key stays yellow, and a later recurrence is a new alarm", () => {
    const rig = startAlarmRig();
    rig.advance(SECOND);
    setMonitored(rig, { attachments: NO_CABLE });
    expect(statusNow(rig, "leadsOff")).toBe("active");
    pressPauseKey(rig);
    expect(statusNow(rig, "leadsOff")).toBe("deactivated");
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: undefined,
      rightLight: undefined,
      areaEntries: [],
      audioPauseKeyYellow: true,
    });
    rig.advance(121 * SECOND);
    expect(statusNow(rig, "leadsOff")).toBe("deactivated");
    expect(signalsNow(rig).audioPauseKeyYellow).toBe(true);
    setMonitored(rig, {});
    expect(statusNow(rig, "leadsOff")).toBeUndefined();
    expect(signalsNow(rig).audioPauseKeyYellow).toBe(false);
    setMonitored(rig, { attachments: NO_CABLE });
    expect(statusNow(rig, "leadsOff")).toBe("active");
  });

  it("B8-SET-230 B8-ALM-123 AI07 AI09 with alarms.techDeactivation off the press acknowledges Leads off instead, and it is restored when the pause ends", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile({ techDeactivation: false }));
    rig.advance(SECOND);
    setMonitored(rig, { attachments: NO_CABLE });
    pressPauseKey(rig);
    expect(statusNow(rig, "leadsOff")).toBe("acknowledged");
    rig.advance(120 * SECOND);
    expect(statusNow(rig, "leadsOff")).toBe("active");
  });

  it("B8-ALM-124 AI08 OQ-1470 the press ends the active NIBP limit alarms until the next NIBP result, and they are not restored when the pause ends", () => {
    const rig = startAlarmRig(
      examplePatient(),
      alarmProfile({
        hr: { enabled: false, high: 150, low: 50 },
        nibpSys: { enabled: true, high: 120, low: 80 },
      }),
    );
    touchAt(rig, NIBP_START_KEY);
    rig.advance(30_000);
    expect(statusNow(rig, "nibpSysHigh")).toBe("active");
    pressPauseKey(rig);
    expect(statusNow(rig, "nibpSysHigh")).toBeUndefined();
    rig.advance(120 * SECOND);
    expect(statusNow(rig, "nibpSysHigh")).toBeUndefined();
    expect(slotNow(rig).icon).toBeUndefined();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(30_000);
    expect(statusNow(rig, "nibpSysHigh")).toBe("active");
  });
});

describe("MonitorB8 audio pause: the second press and the other pauses", () => {
  it("B8-ALM-125 AP03 a second press during the first pause starts the pause of alarms.pauseExtendedMin with the countdown at the full time and acknowledges the alarms that came since", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    runBeats(rig, 25, 150);
    setMonitored(rig, { vitals: { temperatureC: 41 } });
    rig.advance(SECOND);
    expect(statusNow(rig, "t1High")).toBe("active");
    expect(signalsNow(rig).areaEntries).toEqual([{ key: "t1High", priority: "medium" }]);
    pressPauseKey(rig);
    expect(slotNow(rig).countdown).toBe("2:00");
    expect(audioNow(rig).pause).toMatchObject({ kind: "extended", durationMs: 120_000 });
    expect(statusNow(rig, "t1High")).toBe("acknowledged");
    expect(signalsNow(rig).areaEntries).toEqual([]);
  });

  it("B8-SET-228 B8-ALM-125 AP03 with alarms.pauseExtendedMin 5 the second press shows 5:00", () => {
    const rig = tachyRig(alarmProfile({ pauseExtendedMin: 5 }));
    pressPauseKey(rig);
    expect(slotNow(rig).countdown).toBe("2:00");
    pressPauseKey(rig);
    expect(slotNow(rig).countdown).toBe("5:00");
    rig.advance(1000);
    expect(slotNow(rig).countdown).toBe("4:59");
    rig.advance(299 * SECOND);
    expect(slotNow(rig).icon).toBeUndefined();
  });

  it("B8-ALM-125 AP03 AI14 the second press removes a latched alarm that came during the first pause", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    setMonitored(rig, { vitals: { temperatureC: 41 } });
    rig.advance(SECOND);
    expect(statusNow(rig, "t1High")).toBe("active");
    pressPauseKey(rig);
    expect(statusNow(rig, "t1High")).toBe("acknowledged");
  });

  it("B8-ALM-126 B8-SET-228 AP02 a press with no pause and no alarm starts the pause of alarms.pauseExtendedMin in advance, 2:00 with the factory value and 5:00 with 5", () => {
    for (const [minutes, text] of [
      [2, "2:00"],
      [5, "5:00"],
    ] as const) {
      const rig = startAlarmRig(monitoredPatient(), alarmProfile({ pauseExtendedMin: minutes }));
      pressPauseKey(rig);
      expect(slotNow(rig).countdown).toBe(text);
      expect(audioNow(rig).pause).toMatchObject({ kind: "extended" });
      expect(signalsNow(rig)).toMatchObject({ leftLight: true, audioPauseKeyYellow: false });
    }
  });

  it("B8-ALM-127 AP04 a press during the pause of a press in advance ends it and the left light goes dark", () => {
    const rig = startAlarmRig();
    pressPauseKey(rig);
    expect(signalsNow(rig).leftLight).toBe(true);
    pressPauseKey(rig);
    expect(slotNow(rig).icon).toBeUndefined();
    expect(signalsNow(rig).leftLight).toBe(false);
  });

  it("B8-ALM-129 B8-ALM-127 AP04 AI11 a press during the second pause ends it and restores the acknowledged alarms", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    pressPauseKey(rig);
    expect(statusNow(rig, "tachy")).toBe("acknowledged");
    pressPauseKey(rig);
    expect(statusNow(rig, "tachy")).toBe("active");
    expect(slotNow(rig).icon).toBeUndefined();
    expect(signalsNow(rig)).toMatchObject({ highestAudible: "medium", leftLight: false });
  });

  it("B8-ALM-127 B8-ALM-132 AP05 a press during Pause All Audio for 5 min ends it and restores the alarms", () => {
    const rig = tachyRig();
    rig.send({ type: "audio.pauseAll5" });
    expect(slotNow(rig).countdown).toBe("5:00");
    pressPauseKey(rig);
    expect(slotNow(rig).icon).toBeUndefined();
    expect(statusNow(rig, "tachy")).toBe("active");
  });

  it("B8-ALM-132 AP07 OQ-1475 Pause All Audio for 5 min starts a 5 min pause from the first pause too: 5:00, every active alarm acknowledged, latched alarms removed", () => {
    const rig = asystoleRig();
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    setMonitored(rig, { vitals: { temperatureC: 41 } });
    rig.advance(SECOND);
    expect(statusNow(rig, "asystole")).toBe("latched");
    pressPauseKey(rig);
    rig.advance(10 * SECOND);
    rig.send({ type: "audio.pauseAll5" });
    expect(slotNow(rig).countdown).toBe("5:00");
    expect(audioNow(rig).pause).toMatchObject({ kind: "all5", allowsBreakthrough: false });
    expect(statusNow(rig, "asystole")).toBeUndefined();
    expect(statusNow(rig, "t1High")).toBe("acknowledged");
    rig.advance(300 * SECOND);
    expect(slotNow(rig).icon).toBeUndefined();
    expect(statusNow(rig, "t1High")).toBe("active");
  });

  it("B8-ALM-133 AP08 OQ-1475 Activate All Audible Alarms ends any pause, restores the alarms and sets the audio-off group to None", () => {
    const rig = tachyRig(alarmProfile({ audioOffGroup: "apnea" }));
    pressPauseKey(rig);
    expect(slotNow(rig).icon).toBe("paused");
    rig.send({ type: "audio.activateAll" });
    expect(slotNow(rig)).toEqual({ icon: undefined, countdown: undefined, group: undefined });
    expect(rig.snapshot().context.settings.alarms.audioOffGroup).toBe("none");
    expect(statusNow(rig, "tachy")).toBe("active");
    expect(signalsNow(rig)).toMatchObject({ highestAudible: "medium", leftLight: false });
  });
});

describe("MonitorB8 audio pause: what a pause changes", () => {
  it("B8-ALM-147 AI10 an acknowledged alarm whose condition ends during the pause ends without latching, also a high one", () => {
    const rig = asystoleRig();
    pressPauseKey(rig);
    expect(statusNow(rig, "asystole")).toBe("acknowledged");
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    expect(statusNow(rig, "asystole")).toBeUndefined();
    expect(boxesNow(rig).hr).toBeUndefined();
  });

  it("B8-ALM-130 B8-ALM-105 an alarm that starts during the pause is shown, drives the right light and stays silent, and it sounds when the pause ends (OQ-1474)", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    setMonitored(rig, { vitals: { temperatureC: 41 } });
    rig.advance(SECOND);
    expect(signalsNow(rig)).toMatchObject({
      highestAudible: undefined,
      audioPaused: true,
      areaEntries: [{ key: "t1High", priority: "medium" }],
    });
    const startedAt = instanceNow(rig, "t1High")?.activeSinceMs ?? Number.NaN;
    expect(rightLightOf(listed(rig), startedAt)).toBe("yellow");
    runBeats(rig, 300, 150);
    expect(slotNow(rig).icon).toBeUndefined();
    expect(signalsNow(rig).highestAudible).toBe("medium");
  });

  it("B8-ALM-134 a pause changes nothing else: the limits, the windows and the evaluation go on, and a limit changed during the pause applies at once", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.settings,
        alarms: {
          ...rig.snapshot().context.settings.alarms,
          hr: { enabled: true, high: 200, low: 50 },
        },
      },
    });
    expect(statusNow(rig, "tachy")).toBeUndefined();
    expect(boxesNow(rig).hr).toBeUndefined();
    expect(slotNow(rig).icon).toBe("paused");
  });

  it("B8-ALM-134 B8-ALM-087 the pause key works with a menu panel open and does not close it", () => {
    const rig = tachyRig();
    rig.send({ type: "window.open", window: "hr" });
    expect(rig.snapshot().context.panel).toBeDefined();
    pressPauseKey(rig);
    expect(slotNow(rig).icon).toBe("paused");
    expect(rig.snapshot().context.panel).toBeDefined();
    expect(rig.snapshot().context.panelOpen).toBe(true);
  });
});

describe("MonitorB8 audio pause: power states", () => {
  it("B8-ALM-200 AP10 AI17 switch-off ends the pause, the alarms and the tone at once", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    expect(signalsNow(rig)).toMatchObject({ leftLight: false, highestAudible: undefined });
  });

  it("B8-ALM-202 AP10 entering standby ends the pause and leaving it starts everything anew: the pause and the acknowledgements are gone", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    expect(listedIds(rig)).toEqual([]);
  });

  it("B8-ALM-200 B8-ALM-201 AP10 a mains loss ends the pause; after the restart within 15 min the audio-off group is kept and the pause is not", () => {
    const rig = tachyRig(alarmProfile({ audioOffGroup: "ecg" }));
    pressPauseKey(rig);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("powerFail");
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    rig.advance(60 * SECOND);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.settings.alarms.audioOffGroup).toBe("ecg");
    expect(slotNow(rig)).toEqual({ icon: "off", countdown: undefined, group: "ecg" });
    expect(audioNow(rig).pause).toEqual({ status: "none" });
  });

  it("B8-ALM-200 B8-SND-018 the audio events outside the normal screen do nothing", () => {
    const rig = startAlarmRig();
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    rig.send({ type: "audio.pauseKey" });
    rig.send({ type: "audio.pauseAll5" });
    rig.send({ type: "audio.groupSelect", group: "all" });
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    expect(rig.snapshot().context.settings.alarms.audioOffGroup).toBe("none");
  });
});
