import { afterEach, describe, expect, it } from "vitest";

import { instanceOf } from "@openresus/device-sdk/alarms";

import { alarmSignalsFor } from "../machine/alarm-selectors.js";
import { createRig, withStartMode } from "../machine/machine-rig.test-support.js";
import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import {
  NIBP_AUTO_KEY,
  NIBP_START_KEY,
  examplePatient,
  touchAt,
} from "../machine/nibp-rig.test-support.js";
import { alarmListOf, indicatorsOf, monitorViewOf } from "../machine/selectors.js";
import { addMessage, EMPTY_MESSAGES, selectAlarmArea } from "../messages/message-model.js";
import { ASYSTOLE, monitoredPatient } from "../monitoring/patient.test-support.js";
import { areaEntriesOf } from "./alarm-list.js";
import {
  SECOND,
  alarmProfile,
  instanceNow,
  listed,
  listedIds,
  runBeats,
  setMonitored,
  startAlarmRig,
} from "./alarm-rig.test-support.js";
import { withLimitSetting } from "./alarm-settings.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";

afterEach(stopMonitoringRigs);

const NO_CABLE: PatientOverrides["attachments"] = { ecgLeads: { set: "none", off: [] } };

/** Without a QRS detector the HR shows 0 and would raise Brady: the HR alarms are off in tests that do not send beats. */
const NO_HR = { hr: { enabled: false, high: 150, low: 50 } } as const;

/** Sends a stream of QRS complexes at a rate; the first QRS comes one interval after now. */
function beatsAt(rig: MachineRig, bpm: number, seconds: number): void {
  runBeats(rig, Math.round((seconds * bpm) / 60), bpm);
}

describe("MonitorB8 alarm model on the machine: the timeline of 05", () => {
  it("B8-ALM-050 B8-ALM-020 B8-ALM-008 AI01 with the factory profile HR 150 and a valid ECG give no alarm before 30 s and Tachy (medium) at 30 s", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 150, 29.6);
    expect(rig.clock.now()).toBe(29_600);
    expect(monitorViewOf(rig.snapshot().context).hr.value).toBe(150);
    expect(listedIds(rig)).toEqual([]);
    beatsAt(rig, 150, 0.4);
    expect(rig.clock.now()).toBe(30_000);
    expect(listed(rig)).toEqual([
      {
        id: "tachy",
        priority: "medium",
        kind: "physiological",
        box: "hr",
        status: "active",
        activeSinceMs: 30_000,
      },
    ]);
  });

  it("B8-ALM-050 OQ-1465 the arming wake-up starts the alarm at exactly 30 s even when no QRS arrives at that time", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 150, 29.2);
    rig.advance(799);
    expect(listedIds(rig)).toEqual([]);
    rig.advance(1);
    expect(listedIds(rig)).toEqual(["tachy"]);
    expect(instanceNow(rig, "tachy")?.activeSinceMs).toBe(30_000);
  });

  it("B8-ALM-022 B8-ALM-007 B8-ALM-038 HR 180 raises the same Tachy instance to high and reports the escalation once", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 150, 30);
    expect(instanceNow(rig, "tachy")?.priority).toBe("medium");
    const escalations: (readonly string[])[] = [];
    for (let beat = 0; beat < 12; beat += 1) {
      runBeats(rig, 1, 180);
      escalations.push(rig.snapshot().context.alarms.escalated);
    }
    expect(escalations.flat()).toEqual(["tachy"]);
    expect(rig.snapshot().context.alarms.set.instances).toHaveLength(1);
    expect(instanceNow(rig, "tachy")).toMatchObject({ priority: "high", activeSinceMs: 30_000 });
    expect(listed(rig)[0]?.priority).toBe("high");
  });

  it("B8-ALM-062 B8-ALM-035 B8-ALM-064 asystole gives Asystole 5 s after it is seen, and Tachy and Brady are not raised meanwhile", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 80, 36);
    expect(listedIds(rig)).toEqual([]);
    const seenAt = rig.clock.now();
    setMonitored(rig, { rhythm: ASYSTOLE });
    rig.advance(4999);
    expect(listedIds(rig)).toEqual([]);
    rig.advance(1);
    expect(listed(rig)).toMatchObject([{ id: "asystole", priority: "high", status: "active" }]);
    expect(instanceNow(rig, "asystole")?.activeSinceMs).toBe(seenAt + 5000);
    rig.advance(2000);
    expect(monitorViewOf(rig.snapshot().context).hr.value).toBe(0);
    expect(listedIds(rig)).toEqual(["asystole"]);
  });

  it("B8-ALM-070 B8-ALM-077 B8-ALM-055 a lead removed gives Leads off at once and disarms the HR alarms", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 150, 30);
    expect(listedIds(rig)).toEqual(["tachy"]);
    setMonitored(rig, { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } });
    expect(listed(rig)).toMatchObject([{ id: "leadsOff", kind: "technical", status: "active" }]);
    expect(instanceNow(rig, "leadsOff")?.activeSinceMs).toBe(30_000);
  });

  it("B8-ALM-200 AI17 switch-off ends every alarm", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 150, 30);
    setMonitored(rig, { attachments: { ...NO_CABLE } });
    expect(listedIds(rig)).toEqual(["leadsOff"]);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    expect(listedIds(rig)).toEqual([]);
    expect(rig.snapshot().context.alarms.set.instances).toEqual([]);
  });

  it("B8-ALM-002 the alarms send no device action and need no protocol change", () => {
    const rig = startAlarmRig();
    rig.take();
    beatsAt(rig, 150, 30);
    setMonitored(rig, { attachments: { ...NO_CABLE } });
    const actions = rig.take().filter((effect) => effect.type === "sendAction");
    expect(listedIds(rig)).toEqual(["leadsOff"]);
    expect(actions).toEqual([]);
  });
});

describe("MonitorB8 alarm model on the machine: the power states", () => {
  it("B8-ALM-005 B8-PWR-018 at switch-on no alarm holds although a limit is violated, and the alarm settings come from the profile in force", () => {
    const profile = alarmProfile({ t1: { enabled: true, high: 36.9, low: 30 } });
    const rig = startAlarmRig(monitoredPatient({ vitals: { temperatureC: 37 } }), profile);
    expect(rig.snapshot().context.settings.alarms.t1.high).toBe(36.9);
    expect(listedIds(rig)).toEqual([]);
    expect(rig.snapshot().context.alarms.arming).toEqual({
      ecgValidSince: 0,
      ecgSeenValid: true,
      spo2ShownSince: undefined,
    });
    rig.advance(SECOND);
    expect(listedIds(rig)).toEqual(["t1High"]);
  });

  it("B8-ALM-010 the alarms are not evaluated while the device starts, in standby, without mains or in the power-fail state", () => {
    const rig = createRig({ setup: withStartMode("realistic", alarmProfile()) });
    rig.send({
      type: "patient.updated",
      snapshot: monitoredPatient({ vitals: { temperatureC: 41 } }),
    });
    expect(rig.snapshot().context.alarms.running).toBe(false);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("starting");
    rig.advance(30_000);
    expect(rig.snapshot().context.alarms.running).toBe(false);
    expect(alarmListOf(rig.snapshot())).toEqual([]);
    rig.advance(60_000);
    expect(rig.power()).toBe("on");
    rig.advance(SECOND);
    expect(listedIds(rig)).toEqual(["t1High"]);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("powerFail");
    expect(listedIds(rig)).toEqual([]);
    expect(rig.snapshot().context.alarms.running).toBe(false);
  });

  it("B8-ALM-010 the alarms are evaluated while the Powering Down window shows and while a menu panel is open", () => {
    const rig = startAlarmRig(monitoredPatient({ vitals: { temperatureC: 41 } }));
    rig.advance(SECOND);
    expect(listedIds(rig)).toEqual(["t1High"]);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    setMonitored(rig, { vitals: { temperatureC: 41 }, attachments: { nibpCuff: true } });
    setMonitored(rig, { vitals: { temperatureC: 36.8 } });
    rig.advance(SECOND);
    expect(listedIds(rig)).toEqual([]);
    rig.advance(10_000);
    rig.send({ type: "window.open", window: "temp" });
    expect(rig.snapshot().context.panelOpen).toBe(true);
    setMonitored(rig, { vitals: { temperatureC: 40 } });
    rig.advance(SECOND);
    expect(listedIds(rig)).toEqual(["t1High"]);
  });

  it("B8-ALM-075 B8-ALM-200 a mains loss raises no alarm and ends every alarm; none comes back by itself", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 150, 30);
    expect(listedIds(rig)).toEqual(["tachy"]);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("powerFail");
    expect(listedIds(rig)).toEqual([]);
    rig.advance(120_000);
    expect(listedIds(rig)).toEqual([]);
    expect(rig.snapshot().context.alarms.set.instances).toEqual([]);
  });

  it("B8-ALM-201 after a restart within 15 min the alarm settings in force are kept, after 15 min the profile applies; the alarms and the arming are not kept", () => {
    for (const [afterMs, kept] of [
      [899_999, true],
      [900_000, false],
    ] as const) {
      const rig = startAlarmRig(monitoredPatient({ vitals: { temperatureC: 40 } }));
      rig.advance(SECOND);
      expect(listedIds(rig)).toEqual(["t1High"]);
      rig.send({
        type: "trainee.settingsChanged",
        settings: withLimitSetting(rig.snapshot().context.settings, "hr", { high: 120 }),
      });
      rig.send({ type: "server.setMains", on: false, source: "instructor" });
      rig.advance(afterMs);
      rig.send({ type: "server.setMains", on: true, source: "instructor" });
      expect(rig.power()).toBe("on");
      expect(rig.snapshot().context.settings.alarms.hr.high).toBe(kept ? 120 : 150);
      expect(listedIds(rig)).toEqual([]);
      expect(rig.snapshot().context.alarms.arming.ecgValidSince).toBe(rig.clock.now());
      rig.advance(SECOND);
      expect(listedIds(rig)).toEqual(["t1High"]);
    }
  });

  it("B8-ALM-202 entering standby ends every alarm, and leaving it starts the arming anew", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 150, 30);
    expect(rig.snapshot().context.alarms.arming.ecgValidSince).toBe(0);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    expect(listedIds(rig)).toEqual([]);
    rig.advance(10_000);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.alarms.arming).toMatchObject({ ecgValidSince: 40_000 });
    beatsAt(rig, 150, 29);
    expect(listedIds(rig)).toEqual([]);
    beatsAt(rig, 150, 1);
    expect(listedIds(rig)).toEqual(["tachy"]);
  });

  it("B8-ALM-202 leaving standby, `Leads off` needs the ECG to have been valid since then", () => {
    const rig = startAlarmRig();
    setMonitored(rig, { attachments: { ...NO_CABLE } });
    expect(listedIds(rig)).toEqual(["leadsOff"]);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
    expect(listedIds(rig)).toEqual([]);
    rig.advance(120_000);
    expect(listedIds(rig)).toEqual([]);
  });
});

describe("MonitorB8 alarm model on the machine: settings changes", () => {
  it("B8-ALM-006 OQ-1465 a limit changed by the trainee starts or ends an alarm in the frame of the change; a latched alarm stays latched", () => {
    const rig = startAlarmRig();
    beatsAt(rig, 120, 30);
    expect(listedIds(rig)).toEqual([]);
    const settings = rig.snapshot().context.settings;
    rig.send({
      type: "trainee.settingsChanged",
      settings: withLimitSetting(settings, "hr", { high: 120 }),
    });
    expect(listedIds(rig)).toEqual(["tachy"]);
    rig.send({ type: "trainee.settingsChanged", settings });
    expect(listedIds(rig)).toEqual([]);
    beatsAt(rig, 190, 12);
    expect(instanceNow(rig, "tachy")).toMatchObject({ status: "active", priority: "high" });
    const wide = withLimitSetting(withLimitSetting(settings, "hr", { high: 240 }), "hrCritical", {
      high: "off",
    });
    rig.send({ type: "trainee.settingsChanged", settings: wide });
    expect(instanceNow(rig, "tachy")).toMatchObject({ status: "latched", priority: "high" });
    rig.send({ type: "trainee.settingsChanged", settings });
    expect(instanceNow(rig, "tachy")).toMatchObject({ status: "active", priority: "high" });
    rig.send({ type: "trainee.settingsChanged", settings: wide });
    rig.advance(30_000);
    expect(instanceNow(rig, "tachy")?.status).toBe("latched");
  });

  it("B8-ALM-006 a limit set in a menu control applies at once to the alarms", () => {
    const rig = startAlarmRig(monitoredPatient({ vitals: { temperatureC: 38.5 } }));
    rig.advance(SECOND);
    expect(listedIds(rig)).toEqual([]);
    rig.send({
      type: "trainee.settingsChanged",
      settings: withLimitSetting(rig.snapshot().context.settings, "t1", { high: 38.5 }),
    });
    expect(listedIds(rig)).toEqual(["t1High"]);
  });
});

describe("MonitorB8 alarm model on the machine: CO2 and apnea", () => {
  /** One breath every 5 s from 21 s (the calibration ends at 20 s) up to `lastBreathS`; the clock ends at the last breath. */
  function breathing(rig: MachineRig, lastBreathS: number): void {
    rig.advance(21 * SECOND);
    for (let at = 21; at <= lastBreathS; at += 5) {
      rig.send({ type: "patient.breathEnd" });
      if (at + 5 <= lastBreathS) {
        rig.advance(5 * SECOND);
      }
    }
  }

  it("B8-ALM-054 OQ-1260 until the CO2 alarms are armed the CO2 window shows `Apnea deactivated`; 60 s after the first RR of 3 /min it does not", () => {
    const rig = startAlarmRig();
    breathing(rig, 76);
    expect(rig.clock.now()).toBe(76_000);
    rig.advance(4999);
    expect(monitorViewOf(rig.snapshot().context).co2.message).toBe("apneaDeactivated");
    rig.advance(1);
    expect(rig.clock.now()).toBe(81_000);
    expect(monitorViewOf(rig.snapshot().context).co2.message).toBeUndefined();
  });

  it("B8-ALM-054 a CO2 limit alarm is not raised before the CO2 alarms are armed and is raised after", () => {
    const rig = startAlarmRig(
      monitoredPatient({ vitals: { etco2: 50, rr: 12 } }),
      alarmProfile(NO_HR),
    );
    breathing(rig, 76);
    expect(listedIds(rig)).toEqual([]);
    rig.advance(5 * SECOND);
    rig.send({ type: "patient.breathEnd" });
    expect(listedIds(rig)).toEqual(["etco2High"]);
  });

  it("B8-ALM-033 B8-SET-211 OQ-1462 Apnea (CO2) starts at the apnea limit without a breath (boundary 19.999 s / 20 s) at high priority", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile(NO_HR));
    breathing(rig, 101);
    expect(listedIds(rig)).toEqual([]);
    rig.advance(19_999);
    expect(listedIds(rig)).toEqual([]);
    expect(monitorViewOf(rig.snapshot().context).co2.rr).toBe(12);
    rig.advance(1);
    expect(listed(rig)).toMatchObject([
      { id: "apneaCo2", priority: "high", status: "active", box: "rr" },
    ]);
    expect(instanceNow(rig, "apneaCo2")?.activeSinceMs).toBe(121_000);
    expect(monitorViewOf(rig.snapshot().context).co2.rr).toBe(0);
    expect(monitorViewOf(rig.snapshot().context).co2.message).toBeUndefined();
  });

  it("B8-ALM-033 B8-CO2-005 B8-CO2-012 chest compressions without ventilation raise Apnea (CO2) at the apnea limit while EtCO2 keeps showing the value of the compressions, until they stop", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile(NO_HR));
    breathing(rig, 101);
    const arrest: PatientOverrides = { rhythm: ASYSTOLE, vitals: { rr: 0, etco2: 18 } };
    rig.send({
      type: "patient.updated",
      snapshot: monitoredPatient({ ...arrest, flags: { cprInProgress: true, cprQuality: 0.8 } }),
    });
    rig.advance(20 * SECOND);
    expect(instanceNow(rig, "apneaCo2")).toMatchObject({ status: "active", priority: "high" });
    expect(listedIds(rig)).not.toContain("etco2Low");
    expect(monitorViewOf(rig.snapshot().context).co2).toMatchObject({ etco2: 18, rr: 0 });
    rig.send({
      type: "patient.updated",
      snapshot: monitoredPatient({ ...arrest, vitals: { rr: 0, etco2: 5 } }),
    });
    expect(monitorViewOf(rig.snapshot().context).co2).toMatchObject({ etco2: 0, rr: 0 });
    expect(instanceNow(rig, "apneaCo2")?.status).toBe("active");
  });

  it("B8-SET-211 the apnea limit is the setting alarms.apneaLimitS: 30 s starts the alarm at 30 s (boundary 29.999 s / 30 s)", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile({ ...NO_HR, apneaLimitS: 30 }));
    breathing(rig, 101);
    rig.advance(29_999);
    expect(listedIds(rig)).toEqual([]);
    rig.advance(1);
    expect(listedIds(rig)).toEqual(["apneaCo2"]);
  });

  it("B8-ALM-033 AI05 Apnea (CO2) ends at the next breath; it is latched at its high priority with the factory latching and ends with latching none", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile(NO_HR));
    breathing(rig, 101);
    rig.advance(20 * SECOND);
    expect(listedIds(rig)).toEqual(["apneaCo2"]);
    rig.advance(9 * SECOND);
    rig.send({ type: "patient.breathEnd" });
    expect(listed(rig)).toMatchObject([{ id: "apneaCo2", status: "latched", priority: "high" }]);
    const none = startAlarmRig(monitoredPatient(), alarmProfile({ ...NO_HR, latching: "none" }));
    breathing(none, 101);
    none.advance(29 * SECOND);
    none.send({ type: "patient.breathEnd" });
    expect(listedIds(none)).toEqual([]);
  });

  it("B8-ALM-054 B8-ALM-033 OQ-1456 an apnea display before the CO2 alarms are armed raises no alarm", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile(NO_HR));
    breathing(rig, 21);
    rig.advance(21 * SECOND);
    expect(monitorViewOf(rig.snapshot().context).co2.rr).toBe(0);
    expect(listedIds(rig)).toEqual([]);
  });

  it("B8-ALM-072 B8-ALM-041 B8-MSG-006 `Check sample line` after the line was taken off is shown in the alarm list and in the CO2 window, and no CO2 alarm holds while it is off", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile(NO_HR));
    breathing(rig, 101);
    setMonitored(rig, { attachments: { co2Line: false } });
    expect(listed(rig)).toMatchObject([
      { id: "checkSampleLine", kind: "technical", priority: "medium" },
    ]);
    expect(monitorViewOf(rig.snapshot().context).co2.message).toBe("checkSampleLine");
    rig.advance(60 * SECOND);
    expect(listedIds(rig)).toEqual(["checkSampleLine"]);
    setMonitored(rig, { attachments: { co2Line: true } });
    expect(listedIds(rig)).toEqual([]);
  });
});

describe("MonitorB8 alarm model on the machine: NIBP", () => {
  const NIBP_ALARMS = alarmProfile({ ...NO_HR, nibpSys: { enabled: true, high: 120, low: 80 } });

  /** A device with a cuff and a patient who measures 126/81 mmHg (B8-NBP-026). */
  function nibpRig(): MachineRig {
    return startAlarmRig(examplePatient(), NIBP_ALARMS);
  }

  it("B8-ALM-052 B8-ALM-040 B8-ALM-028 the NIBP alarms arm once a measurement has been started; the result 126 mmHg raises NIBP Sys high when it is completed", () => {
    const rig = nibpRig();
    expect(rig.snapshot().context.nibp.started).toBe(false);
    touchAt(rig, NIBP_START_KEY);
    rig.advance(10_000);
    expect(listedIds(rig)).toEqual([]);
    rig.advance(20_000);
    expect(listed(rig)).toMatchObject([
      { id: "nibpSysHigh", priority: "medium", box: "nibp", status: "active" },
    ]);
  });

  it("B8-ALM-204 a new result replaces the evaluation of the previous one", () => {
    const rig = nibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(30_000);
    expect(listedIds(rig)).toEqual(["nibpSysHigh"]);
    setMonitored(rig, {
      vitals: { systolic: 100, diastolic: 70, mean: null },
      attachments: { nibpCuff: true },
    });
    touchAt(rig, NIBP_START_KEY);
    rig.advance(30_000);
    expect(listedIds(rig)).toEqual([]);
  });

  it("B8-ALM-203 B8-ALM-073 an NIBP failure of 04 raises its alarm and the next NIBP start from any key ends it", () => {
    for (const touch of [NIBP_START_KEY, NIBP_AUTO_KEY]) {
      const rig = nibpRig();
      rig.send({ type: "nibp.armFailure", kind: "overpressure" });
      touchAt(rig, NIBP_START_KEY);
      rig.advance(30_000);
      expect(listed(rig)).toMatchObject([
        { id: "nibpCuffOcclusion", kind: "technical", priority: "low", status: "active" },
      ]);
      touchAt(rig, touch);
      expect(listedIds(rig)).toEqual([]);
    }
  });

  it("B8-ALM-204 a result that 04 replaces by dashes ends the NIBP limit alarms", () => {
    const rig = nibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(30_000);
    expect(listedIds(rig)).toEqual(["nibpSysHigh"]);
    rig.send({ type: "nibp.armFailure", kind: "motion" });
    touchAt(rig, NIBP_START_KEY);
    rig.advance(30_000);
    expect(listedIds(rig)).toEqual(["checkNibp"]);
  });

  it("B8-ALM-073 B8-NBP-064 a cuff taken off during a measurement ends it with `NIBP cuff loose`", () => {
    const rig = nibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(9000);
    rig.send({
      type: "patient.updated",
      snapshot: examplePatient({ attachments: { nibpCuff: false } }),
    });
    expect(listedIds(rig)).toEqual(["nibpCuffLooseAlarm"]);
  });
});

describe("MonitorB8 alarm model on the machine: the notice", () => {
  it("B8-ALM-205 the Not Implemented notice is ordered after the alarms and changes neither the alarms nor the signals of the alarm system", () => {
    const rig = startAlarmRig();
    setMonitored(rig, { attachments: { ...NO_CABLE } });
    const before = listed(rig);
    expect(before.map((alarm) => alarm.id)).toEqual(["leadsOff"]);
    const signalsNow = (): ReturnType<typeof alarmSignalsFor> =>
      alarmSignalsFor(rig.snapshot(), rig.clock.now());
    const lights = indicatorsOf(rig.snapshot(), signalsNow());
    rig.send({ type: "notice.show" });
    expect(listed(rig)).toEqual(before);
    expect(indicatorsOf(rig.snapshot(), signalsNow())).toEqual(lights);
    const { messages } = rig.snapshot().context;
    expect(messages).not.toEqual(EMPTY_MESSAGES);
    const boxes = selectAlarmArea(messages, areaEntriesOf(listed(rig)), rig.clock.now());
    expect(boxes.map((box) => box.key)).toEqual(["leadsOff", "notImplemented"]);
    expect(addMessage(EMPTY_MESSAGES, "notImplemented", 0).entries).toHaveLength(1);
    expect(instanceOf(rig.snapshot().context.alarms.set, "leadsOff")?.status).toBe("active");
  });
});
