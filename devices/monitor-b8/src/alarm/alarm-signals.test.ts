import { afterEach, describe, expect, it } from "vitest";

import { alarmSignalsFor } from "../machine/alarm-selectors.js";
import { createRig, withStartMode } from "../machine/machine-rig.test-support.js";
import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { indicatorsOf } from "../machine/selectors.js";
import { addMessage, EMPTY_MESSAGES, selectAlarmArea } from "../messages/message-model.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { ALARM_IDS, fixedPriorityOf, specOfAlarm } from "./alarm-catalogue.js";
import { nextDisplayEdgeMs } from "./alarm-display.js";
import { HIGH_FLASH, MEDIUM_FLASH, flashIsOn, nextFlashEdgeMs } from "./alarm-flash.js";
import { areaEntriesOf } from "./alarm-list.js";
import { IDLE_ALARMS } from "./alarm-model.js";
import {
  SECOND,
  alarmProfile,
  instanceNow,
  listed,
  pressPauseKey,
  runBeats,
  setMonitored,
  signalsNow,
  startAlarmRig,
} from "./alarm-rig.test-support.js";
import { rightLightOf } from "./alarm-signals.js";
import { NO_WINDOW_ALARMS, decisiveOf, windowAlarmsOf } from "./alarm-window-signals.js";
import { asystoleRig, tachyRig, temperatureRig } from "./audio-rig.test-support.js";

import type { AlarmId, FixedPriority } from "./alarm-catalogue.js";
import type { RankedAlarm } from "./alarm-list.js";

afterEach(stopMonitoringRigs);

/** A ranked alarm as the list gives it. */
function alarm(
  id: AlarmId,
  priority: FixedPriority,
  sinceMs: number,
  status: RankedAlarm["status"] = "active",
): RankedAlarm {
  const spec = specOfAlarm(id);
  return { id, priority, kind: spec.kind, box: spec.box, status, activeSinceMs: sinceMs };
}

/** An alarm and the numeric that gets its box. */
type TargetRow = readonly [AlarmId, keyof typeof NO_WINDOW_ALARMS];

const TARGET_ROWS: readonly TargetRow[] = [
  ["tachy", "hr"],
  ["brady", "hr"],
  ["asystole", "hr"],
  ["vfibVtach", "hr"],
  ["vtach", "hr"],
  ["spo2High", "spo2"],
  ["spo2Low", "spo2"],
  ["prHigh", "pr"],
  ["prLow", "pr"],
  ["nibpSysHigh", "nibpSysDia"],
  ["nibpSysLow", "nibpSysDia"],
  ["nibpDiaHigh", "nibpSysDia"],
  ["nibpDiaLow", "nibpSysDia"],
  ["nibpMeanHigh", "nibpMean"],
  ["nibpMeanLow", "nibpMean"],
  ["etco2High", "etco2"],
  ["etco2Low", "etco2"],
  ["rrCo2High", "rr"],
  ["rrCo2Low", "rr"],
  ["apneaCo2", "rr"],
  ["t1High", "t1"],
  ["t1Low", "t1"],
];

describe("MonitorB8 flash phases", () => {
  it.each([
    [0, true],
    [249, true],
    [250, false],
    [499, false],
    [500, true],
    [749, true],
    [750, false],
  ])(
    "B8-ALM-091 B8-ALM-090 B8-ALM-101 a high alarm that became active at 1000 ms is in the box phase %i ms later: %s (period 500 ms, 250 ms on)",
    (afterMs, on) => {
      expect(flashIsOn("high", 1000, 1000 + afterMs)).toBe(on);
    },
  );

  it.each([
    [0, true],
    [799, true],
    [800, false],
    [1599, false],
    [1600, true],
    [2399, true],
    [2400, false],
  ])(
    "B8-ALM-091 B8-ALM-090 B8-ALM-101 a medium alarm that became active at 1000 ms is in the box phase %i ms later: %s (period 1600 ms, 800 ms on)",
    (afterMs, on) => {
      expect(flashIsOn("medium", 1000, 1000 + afterMs)).toBe(on);
    },
  );

  it("B8-ALM-091 B8-ALM-090 a low alarm is steady: its box is on at every time", () => {
    for (const afterMs of [0, 249, 250, 799, 800, 1599, 1600, 100_000]) {
      expect(flashIsOn("low", 0, afterMs)).toBe(true);
    }
    expect(nextFlashEdgeMs("low", 0, 10)).toBeUndefined();
  });

  it("B8-ALM-091 the box phase starts in the frame the alarm becomes active: the phase before it began is on, and the edges are 250 ms (high) and 800 ms (medium) apart", () => {
    expect(HIGH_FLASH).toEqual({ onMs: 250, offMs: 250 });
    expect(MEDIUM_FLASH).toEqual({ onMs: 800, offMs: 800 });
    expect(flashIsOn("high", 1000, 999)).toBe(true);
    expect(nextFlashEdgeMs("high", 1000, 1000)).toBe(1250);
    expect(nextFlashEdgeMs("high", 1000, 1249)).toBe(1250);
    expect(nextFlashEdgeMs("high", 1000, 1250)).toBe(1500);
    expect(nextFlashEdgeMs("medium", 1000, 1000)).toBe(1800);
    expect(nextFlashEdgeMs("medium", 1000, 2599)).toBe(2600);
    expect(nextFlashEdgeMs("medium", 1000, 500)).toBe(1000);
  });
});

describe("MonitorB8 alarm boxes of the parameter windows", () => {
  it("B8-ALM-090 B8-ALM-091 an active alarm gives the box to its numeric in the priority colour while the box is on, and the normal look while it is off", () => {
    const alarms = [alarm("tachy", "high", 0)];
    expect(windowAlarmsOf(alarms, 0).hr).toBe("high");
    expect(windowAlarmsOf(alarms, 249).hr).toBe("high");
    expect(windowAlarmsOf(alarms, 250).hr).toBeUndefined();
    expect(windowAlarmsOf(alarms, 500).hr).toBe("high");
    const medium = [alarm("brady", "medium", 0)];
    expect(windowAlarmsOf(medium, 799).hr).toBe("medium");
    expect(windowAlarmsOf(medium, 800).hr).toBeUndefined();
    expect(windowAlarmsOf(medium, 1600).hr).toBe("medium");
    const low = [alarm("t1Low", "low", 0)];
    expect(windowAlarmsOf(low, 10_000).t1).toBe("low");
  });

  it.each(TARGET_ROWS)(
    "B8-ALM-093 OQ-1255 OQ-1471 the alarm %s gives its box to the numeric %s and to no other",
    (id, target) => {
      const boxes = windowAlarmsOf([alarm(id, "low", 0)], 0);
      expect(Object.entries(boxes).filter(([, box]) => box !== undefined)).toEqual([
        [target, "low"],
      ]);
    },
  );

  it("B8-ALM-095 technical alarms do not change the parameter windows", () => {
    const technical = ALARM_IDS.filter((id) => specOfAlarm(id).kind === "technical");
    expect(technical).toHaveLength(8);
    expect(
      windowAlarmsOf(
        technical.map((id) => alarm(id, "high", 0)),
        0,
      ),
    ).toEqual(NO_WINDOW_ALARMS);
  });

  it("B8-ALM-094 B8-ALM-085 B8-ALM-121 an acknowledged alarm keeps its box, a latched alarm draws none (B8-ALM-094) and a deactivated one draws none", () => {
    expect(windowAlarmsOf([alarm("tachy", "low", 0, "acknowledged")], 0).hr).toBe("low");
    expect(windowAlarmsOf([alarm("tachy", "low", 0, "latched")], 0).hr).toBeUndefined();
    expect(windowAlarmsOf([alarm("leadsOff", "low", 0, "deactivated")], 0)).toEqual(
      NO_WINDOW_ALARMS,
    );
  });

  it("B8-ALM-092 with several alarms on one numeric the highest priority decides the colour and the flash, and the oldest alarm of that priority starts the phase (OQ-1469)", () => {
    const alarms = [
      alarm("brady", "medium", 0),
      alarm("asystole", "high", 100),
      alarm("vtach", "high", 600),
    ];
    expect(decisiveOf(alarms)).toEqual({ priority: "high", startedAtMs: 100 });
    expect(windowAlarmsOf(alarms, 100).hr).toBe("high");
    expect(windowAlarmsOf(alarms, 350).hr).toBeUndefined();
    expect(windowAlarmsOf(alarms, 600).hr).toBe("high");
    expect(decisiveOf([])).toBeUndefined();
  });

  it("B8-ALM-092 an alarm of another numeric does not change the box of this one", () => {
    const boxes = windowAlarmsOf([alarm("t1High", "high", 0), alarm("brady", "low", 0)], 0);
    expect(boxes).toMatchObject({ t1: "high", hr: "low", spo2: undefined });
  });
});

describe("MonitorB8 alarm light", () => {
  it.each([
    ["high", 0, "red"],
    ["high", 250, undefined],
    ["medium", 799, "yellow"],
    ["medium", 800, undefined],
    ["low", 12_345, "blue"],
  ] as const)(
    "B8-ALM-100 B8-ALM-101 a %s alarm that became active at 0 lights the right part %s ms later in %s",
    (priority, afterMs, colour) => {
      expect(rightLightOf([alarm("t1High", priority, 0)], afterMs)).toBe(colour);
    },
  );

  it("B8-ALM-009 B8-ALM-100 the highest priority among the active and latched alarms drives the right part", () => {
    expect(rightLightOf([alarm("t1High", "medium", 0), alarm("brady", "low", 0)], 0)).toBe(
      "yellow",
    );
    expect(rightLightOf([alarm("t1High", "medium", 0), alarm("asystole", "high", 0)], 0)).toBe(
      "red",
    );
    expect(rightLightOf([alarm("asystole", "high", 0, "latched")], 0)).toBe("red");
    expect(rightLightOf([], 0)).toBeUndefined();
  });

  it("B8-ALM-102 B8-ALM-105 acknowledged and deactivated alarms do not drive the right part", () => {
    expect(rightLightOf([alarm("t1High", "high", 0, "acknowledged")], 0)).toBeUndefined();
    expect(rightLightOf([alarm("leadsOff", "high", 0, "deactivated")], 0)).toBeUndefined();
    expect(
      rightLightOf([alarm("t1High", "low", 0, "acknowledged"), alarm("brady", "low", 0)], 0),
    ).toBe("blue");
  });

  it("B8-ALM-105 OQ-1235 a new alarm that starts during a pause drives the right part of the light, while the acknowledged alarm does not", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    setMonitored(rig, { vitals: { temperatureC: 41 } });
    rig.advance(SECOND);
    const startedAt = instanceNow(rig, "t1High")?.activeSinceMs ?? Number.NaN;
    expect(rightLightOf(listed(rig), startedAt)).toBe("yellow");
    expect(
      rightLightOf(
        listed(rig).filter((entry) => entry.id === "tachy"),
        0,
      ),
    ).toBeUndefined();
  });

  it("B8-ALM-101 the light and the box of the same alarm flash in the same phase", () => {
    const alarms = [alarm("t1High", "medium", 4400)];
    for (const nowMs of [4400, 5199, 5200, 5999, 6000, 6200, 7000]) {
      expect(rightLightOf(alarms, nowMs) !== undefined).toBe(
        windowAlarmsOf(alarms, nowMs).t1 !== undefined,
      );
    }
  });

  it("B8-ALM-100 B8-ALM-102 B8-ALM-105 on the machine the right part follows the active alarm and goes dark when the pause key acknowledges it, the left part turns blue", () => {
    const rig = temperatureRig();
    expect(signalsNow(rig).rightLight === undefined).toBe(
      !flashIsOn("medium", listed(rig)[0]?.activeSinceMs ?? 0, rig.clock.now()),
    );
    pressPauseKey(rig);
    expect(signalsNow(rig)).toMatchObject({ rightLight: undefined, leftLight: true });
  });
});

describe("MonitorB8 audio pause key colour", () => {
  it("B8-ALM-106 B8-SCR-066 the key is yellow while an alarm is active, acknowledged, latched or deactivated, and off-white otherwise", () => {
    const idle = startAlarmRig();
    expect(signalsNow(idle).audioPauseKeyYellow).toBe(false);
    const active = temperatureRig();
    expect(signalsNow(active).audioPauseKeyYellow).toBe(true);
    pressPauseKey(active);
    expect(signalsNow(active).audioPauseKeyYellow).toBe(true);
    const latched = asystoleRig();
    setMonitored(latched, {});
    runBeats(latched, 10, 80);
    expect(listed(latched)[0]?.status).toBe("latched");
    expect(signalsNow(latched).audioPauseKeyYellow).toBe(true);
    const deactivated = startAlarmRig();
    deactivated.advance(1000);
    setMonitored(deactivated, { attachments: { ecgLeads: { set: "none", off: [] } } });
    pressPauseKey(deactivated);
    expect(listed(deactivated)[0]?.status).toBe("deactivated");
    expect(signalsNow(deactivated).audioPauseKeyYellow).toBe(true);
  });

  it("B8-ALM-104 B8-ALM-205 informational messages never light the alarm light: the Not Implemented notice leaves both light parts dark", () => {
    const rig = startAlarmRig();
    rig.send({ type: "notice.show" });
    expect(signalsNow(rig)).toMatchObject({ rightLight: undefined, leftLight: false });
    expect(rig.snapshot().context.messages.entries).toHaveLength(1);
  });

  it("B8-ALM-106 B8-ALM-205 the Not Implemented notice leaves the audio pause key off-white and makes no alarm sound", () => {
    const rig = startAlarmRig();
    rig.send({ type: "notice.show" });
    expect(signalsNow(rig)).toMatchObject({
      audioPauseKeyYellow: false,
      highestAudible: undefined,
    });
  });
});

describe("MonitorB8 alarm area", () => {
  it("B8-ALM-082 B8-ALM-081 B8-ALM-080 up to five boxes in the order high, medium, low; a sixth waits, and takes the place of the first one that ends in the same frame", () => {
    const alarms = [
      alarm("asystole", "high", 100),
      alarm("tachy", "medium", 200),
      alarm("t1High", "medium", 300),
      alarm("leadsOff", "medium", 400),
      alarm("t1Low", "low", 500),
      alarm("checkNibp", "low", 600),
    ];
    const boxes = selectAlarmArea(EMPTY_MESSAGES, areaEntriesOf([...alarms]), 0);
    expect(boxes.map((box) => box.key)).toEqual([
      "asystole",
      "tachy",
      "t1High",
      "leadsOff",
      "t1Low",
    ]);
    const rest = alarms.filter((entry) => entry.id !== "tachy");
    expect(selectAlarmArea(EMPTY_MESSAGES, areaEntriesOf(rest), 0).map((box) => box.key)).toEqual([
      "asystole",
      "t1High",
      "leadsOff",
      "t1Low",
      "checkNibp",
    ]);
  });

  it("B8-ALM-085 B8-ALM-205 active and latched alarms are shown, acknowledged and deactivated ones are not, and the notice comes after the alarms", () => {
    const alarms = [
      alarm("tachy", "medium", 0, "acknowledged"),
      alarm("leadsOff", "medium", 0, "deactivated"),
      alarm("asystole", "high", 0, "latched"),
      alarm("t1High", "medium", 0),
    ];
    const notice = addMessage(EMPTY_MESSAGES, "notImplemented", 0);
    expect(areaEntriesOf(alarms)).toEqual([
      { key: "asystole", priority: "high" },
      { key: "t1High", priority: "medium" },
    ]);
    expect(selectAlarmArea(notice, areaEntriesOf(alarms), 0).map((box) => box.key)).toEqual([
      "asystole",
      "t1High",
      "notImplemented",
    ]);
  });

  it("B8-ALM-086 a message appears in the frame its alarm becomes active and disappears in the frame it ends", () => {
    const rig = startAlarmRig();
    rig.advance(1000);
    expect(signalsNow(rig).areaEntries).toEqual([]);
    setMonitored(rig, { attachments: { ecgLeads: { set: "none", off: [] } } });
    expect(signalsNow(rig).areaEntries).toEqual([{ key: "leadsOff", priority: "medium" }]);
    setMonitored(rig, {});
    expect(signalsNow(rig).areaEntries).toEqual([]);
  });

  it("B8-ALM-081 B8-ALM-011 the priority of a list entry is never informational", () => {
    expect(fixedPriorityOf("informational")).toBe("low");
  });
});

describe("MonitorB8 what the display schedules", () => {
  it("B8-ALM-091 B8-ALM-131 the next edge is the nearest of the countdown second, a window box phase and the light phase; none while nothing flashes and no pause runs", () => {
    const rig = temperatureRig();
    const state = rig.snapshot().context.alarms;
    const since = listed(rig)[0]?.activeSinceMs ?? 0;
    expect(nextDisplayEdgeMs(state, since)).toBe(since + 800);
    expect(nextDisplayEdgeMs(state, since + 800)).toBe(since + 1600);
    pressPauseKey(rig);
    const paused = rig.snapshot().context.alarms;
    expect(nextDisplayEdgeMs(paused, rig.clock.now())).toBe(since + 800);
    expect(nextDisplayEdgeMs(paused, since + 800)).toBe(rig.clock.now() + 1000);
    expect(nextDisplayEdgeMs(IDLE_ALARMS, 0)).toBeUndefined();
    const low = startAlarmRig(monitoredPatient(), alarmProfile({ latching: "none" }));
    expect(nextDisplayEdgeMs(low.snapshot().context.alarms, 0)).toBeUndefined();
  });
});

describe("MonitorB8 indicators of the machine", () => {
  it("B8-ALM-103 B8-SET-226 B8-CTL-052 B8-CTL-053 the indicators carry Alarm Light % of the settings in force with the lights of the alarm system, and the power-fail flash is not dimmed", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile({ lightPercent: 30 }));
    pressPauseKey(rig);
    const snapshot = rig.snapshot();
    expect(indicatorsOf(snapshot, alarmSignalsFor(snapshot, rig.clock.now()))).toEqual({
      power: true,
      mains: true,
      rightLight: undefined,
      leftLight: true,
      lightPercent: 30,
    });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    const failed = rig.snapshot();
    expect(rig.power()).toBe("powerFail");
    expect(indicatorsOf(failed, alarmSignalsFor(failed, rig.clock.now()))).toMatchObject({
      leftLight: false,
      lightPercent: 100,
    });
  });

  it.each(["noPower", "standby", "starting"] as const)(
    "B8-CTL-055 B8-ALM-200 B8-ALM-202 both alarm light parts are dark in %s although the patient would raise an alarm",
    (state) => {
      const hot = monitoredPatient({ vitals: { temperatureC: 41 } });
      const rig = createRig({
        setup: withStartMode(
          state === "starting" ? "realistic" : "instant",
          alarmProfile({ audioOffGroup: "all" }),
        ),
      });
      rig.send({ type: "patient.updated", snapshot: hot });
      if (state === "noPower") {
        rig.send({ type: "server.setMains", on: false, source: "instructor" });
      }
      if (state === "starting") {
        rig.send({ type: "press.power" });
      }
      rig.advance(5000);
      expect(rig.power()).toBe(state);
      const snapshot = rig.snapshot();
      const lights = indicatorsOf(snapshot, alarmSignalsFor(snapshot, rig.clock.now()));
      expect(lights.rightLight).toBeUndefined();
      expect(lights.leftLight).toBe(false);
      expect(alarmSignalsFor(snapshot, rig.clock.now())).toMatchObject({
        highestAudible: undefined,
        audioPauseKeyYellow: false,
        areaEntries: [],
      });
      rig.stop();
    },
  );
});
