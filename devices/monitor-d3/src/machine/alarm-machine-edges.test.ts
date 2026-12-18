import { afterEach, describe, expect, it } from "vitest";

import type { NibpFailureKind } from "@openresus/protocol";

import { withRowEnabled } from "../alarm/alarm-settings-update.js";
import { cabledPatient } from "../monitoring/patient.test-support.js";
import { alarmFactsOf } from "./alarm-facts.js";
import { alarmIdsOf, alarmOf, presentationOf, quietRig } from "./alarm.test-support.js";
import { createRunningRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { manualRig } from "./manual-rig.test-support.js";
import { co2ChannelOf } from "./measurement-selectors.js";
import { breathEnd, sensorPatient, showPatient } from "./monitoring.test-support.js";
import { showCuff } from "./nibp.test-support.js";
import { runningOn, tap } from "./ui.test-support.js";

import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

function track(rig: MachineRig): MachineRig {
  rigs.push(rig);
  return rig;
}

function configure(rig: MachineRig, alarms: Partial<AlarmSettings>): void {
  const settings = rig.snapshot().context.traineeSettings;
  rig.send({
    type: "trainee.settingsChanged",
    settings: { ...settings, alarms: { ...settings.alarms, ...alarms } },
  });
}

function alarmsOf(rig: MachineRig): AlarmSettings {
  return rig.snapshot().context.traineeSettings.alarms;
}

describe("MonitorD3 technical alarms from the platform conditions", () => {
  it.each([
    ["weakPulse", "nibpWeakSignal"],
    ["motion", "nibpExcessiveMotion"],
    ["timeOut", "nibpTimeOut"],
    ["overpressure", "nibpResetForErr"],
    ["airLeak", "nibpAirLeak"],
  ] as const)(
    "D3-ALM-073 D3-NBP-041 the NIBP failure kind %s gives %s, low, class A",
    (kind: NibpFailureKind, key) => {
      const rig = track(runningOn("monitor"));
      showCuff(rig);
      rig.send({ type: "nibp.armFailure", kind });
      tap(rig, "nibp");
      rig.advance(27_000);
      expect(alarmOf(rig, "nibpFailure")).toMatchObject({
        messageKey: key,
        priority: "low",
        alarmClass: "A",
        presented: true,
        audible: true,
      });
    },
  );

  it("D3-ALM-073 D3-NBP-043 the cuff off at the start gives NIBP Loose Cuff when the measurement ends", () => {
    const rig = track(runningOn("monitor"));
    tap(rig, "nibp");
    expect(alarmOf(rig, "nibpFailure")).toBeUndefined();
    rig.advance(10_000);
    expect(alarmOf(rig, "nibpFailure")).toMatchObject({
      messageKey: "nibpLooseCuff",
      alarmClass: "A",
    });
  });

  it("D3-ALM-081 an NIBP failure alarm ends at the next NIBP start; a new failure replaces the text in one instance", () => {
    const rig = track(runningOn("monitor"));
    showCuff(rig);
    rig.send({ type: "nibp.armFailure", kind: "weakPulse" });
    tap(rig, "nibp");
    rig.advance(37_000);
    expect(alarmOf(rig, "nibpFailure")?.messageKey).toBe("nibpWeakSignal");
    tap(rig, "nibp");
    expect(alarmOf(rig, "nibpFailure")).toBeUndefined();
    rig.send({ type: "nibp.failNow", kind: "airLeak" });
    expect(presentationOf(rig).alarms.filter((entry) => entry.id === "nibpFailure")).toHaveLength(
      1,
    );
    expect(alarmOf(rig, "nibpFailure")?.messageKey).toBe("nibpAirLeak");
  });

  it("D3-ALM-148 D3-ALM-145 an NIBP failure cleared by Alarm Reset does not come back for the same measurement, also after a pause and its end", () => {
    const rig = track(runningOn("monitor"));
    showCuff(rig);
    rig.send({ type: "nibp.armFailure", kind: "timeOut" });
    tap(rig, "nibp");
    rig.advance(27_000);
    rig.send({ type: "alarm.resetPressed" });
    expect(alarmOf(rig, "nibpFailure")).toMatchObject({ status: "deactivated", presented: false });
    rig.send({ type: "key.alarmPause" });
    rig.send({ type: "key.alarmPause" });
    rig.advance(60_000);
    expect(alarmOf(rig, "nibpFailure")?.presented).toBe(false);
  });

  it.each([
    [["RA"], "ecgRaLeadOff"],
    [["LA"], "ecgLaLeadOff"],
    [["LL"], "ecgLlLeadOff"],
    [["V"], "ecgVLeadOff"],
    [["RA", "LA"], "ecgLeadOff"],
    [["RL"], "ecgLeadOff"],
  ] as const)(
    "D3-ALM-070 D3-ECG-060 D3-ECG-061 with the electrodes %j off the text is %s, class B",
    (off, key) => {
      const rig = track(runningOn("monitor", { leadSet: "fiveLead" }));
      showPatient(
        rig,
        cabledPatient({ attachments: { ecgLeads: { set: "limb5", off: [...off] } } }),
      );
      expect(alarmOf(rig, "ecgLeadOff")).toMatchObject({
        messageKey: key,
        alarmClass: "B",
        priority: "low",
        presented: true,
        audible: true,
      });
    },
  );

  it("D3-ALM-070 no ECG cable gives ECG Lead Off, and the electrode text ends with the electrode", () => {
    const rig = track(runningOn("monitor"));
    showPatient(rig, cabledPatient({ attachments: { ecgLeads: { set: "none", off: [] } } }));
    expect(alarmOf(rig, "ecgLeadOff")?.messageKey).toBe("ecgLeadOff");
    showPatient(rig, cabledPatient({ attachments: { ecgLeads: { set: "limb3", off: [] } } }));
    expect(alarmOf(rig, "ecgLeadOff")).toBeUndefined();
  });

  it("D3-ALM-071 D3-ECG-063 Pads/Paddles Off in Manual Defib mode with the pads off or the cable unplugged, low, class B; not in AED and Pacer mode", () => {
    const rig = track(manualRig({ position: "manual", pads: false }));
    expect(alarmOf(rig, "padsPaddlesOff")).toMatchObject({
      priority: "low",
      alarmClass: "B",
      presented: true,
    });
    for (const position of ["aed", "pacer"] as const) {
      rig.send({ type: "modeKnob.turn", position });
      expect(alarmIdsOf(rig), position).not.toContain("padsPaddlesOff");
    }
    const cable = track(manualRig({ position: "manual", pads: true }));
    expect(alarmIdsOf(cable)).not.toContain("padsPaddlesOff");
    cable.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    expect(alarmOf(cable, "padsPaddlesOff")).toBeDefined();
  });

  it("D3-ALM-072 D3-ALM-215 D3-SPO-005 SpO2 Sensor Off only when the layout shows SpO2: in Monitor mode, in Manual Defib mode with Monitor Para. SpO2, not with Monitor Para. Off", () => {
    const monitor = track(runningOn("monitor"));
    showPatient(monitor, cabledPatient());
    expect(alarmOf(monitor, "spo2SensorOff")).toMatchObject({ alarmClass: "B", priority: "low" });
    const withPara = track(runningOn("manual", { monitorPara: "spo2", therapyAccess: "direct" }));
    showPatient(withPara, cabledPatient({ attachments: { pads: true } }));
    expect(alarmIdsOf(withPara)).toContain("spo2SensorOff");
    const noPara = track(runningOn("manual", { monitorPara: "off", therapyAccess: "direct" }));
    showPatient(noPara, cabledPatient({ attachments: { pads: true } }));
    expect(alarmIdsOf(noPara)).not.toContain("spo2SensorOff");
  });

  it("D3-ALM-215 Manual Defib and AED mode show ECG and the Monitor Para. parameter only: no limit alarm, desaturation or apnea alarm of a parameter that is not displayed", () => {
    for (const position of ["manual", "aed"] as const) {
      const rig = track(runningOn(position, { monitorPara: "off", therapyAccess: "direct" }));
      showPatient(
        rig,
        sensorPatient({ vitals: { spo2: 70, etco2: 90 }, attachments: { pads: true } }),
      );
      rig.advance(60_000);
      expect(
        presentationOf(rig).alarms.filter((entry) => entry.kind === "phys"),
        position,
      ).toEqual([]);
    }
    const spo2 = track(runningOn("manual", { monitorPara: "spo2", therapyAccess: "direct" }));
    showPatient(spo2, sensorPatient({ vitals: { spo2: 70 }, attachments: { pads: true } }));
    spo2.advance(10_000);
    expect(alarmIdsOf(spo2)).toContain("spo2Desat");
  });

  it("D3-ALM-074 OQ-2220 ECG Noise while the noise flag is set and the ECG is valid, low, class A", () => {
    const rig = track(quietRig());
    showPatient(rig, sensorPatient({ flags: { ecgNoise: true } }));
    expect(alarmOf(rig, "ecgNoise")).toMatchObject({
      priority: "low",
      alarmClass: "A",
      presented: true,
      audible: true,
    });
    showPatient(rig, sensorPatient({ flags: { ecgNoise: false } }));
    expect(alarmOf(rig, "ecgNoise")).toBeUndefined();
    showPatient(
      rig,
      sensorPatient({
        flags: { ecgNoise: true },
        attachments: { ecgLeads: { set: "none", off: [] } },
      }),
    );
    expect(alarmIdsOf(rig)).not.toContain("ecgNoise");
  });

  it("D3-ALM-075 No Battery with an empty slot on mains, low, class C", () => {
    const rig = track(
      createRunningRig("monitor", { setup: withBattery("absent", withMains(true)) }),
    );
    expect(alarmOf(rig, "noBattery")).toMatchObject({
      priority: "low",
      alarmClass: "C",
      presented: true,
      audible: true,
    });
  });

  it("D3-ALM-076 D3-ALM-077 D3-PWR-044 D3-PWR-045 D3-PWR-048 Low Battery above 2 % and up to 10 %, the depleted alarm above 0 % and up to 2 %, nothing on mains: both special, signalled high", () => {
    const rig = track(createRunningRig("monitor", { setup: withBattery(11, withMains(false)) }));
    expect(alarmIdsOf(rig)).not.toContain("lowBattery");
    for (const [level, expected] of [
      [10, "lowBattery"],
      [3, "lowBattery"],
      [2, "batteryDepleted"],
      [1, "batteryDepleted"],
    ] as const) {
      rig.send({ type: "server.setBattery", level, source: "instructor" });
      expect(alarmIdsOf(rig), String(level)).toContain(expected);
      expect(alarmOf(rig, expected), String(level)).toMatchObject({
        kind: "special",
        priority: "high",
        audible: true,
        volume: 10,
      });
    }
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(alarmIdsOf(rig)).not.toContain("batteryDepleted");
  });

  it("D3-ALM-082 a sampling line taken off raises no technical alarm", () => {
    const rig = track(quietRig());
    showPatient(rig, sensorPatient({ attachments: { co2Line: false } }));
    expect(presentationOf(rig).alarms.filter((entry) => entry.kind !== "phys")).toEqual([]);
  });
});

describe("MonitorD3 SpO2 and beat-tone conditions from 04", () => {
  it("D3-ALM-042 D3-SPO-006 No Pulse with the probe on and no pulse, low and fixed; SpO2 Sensor Off is not raised then", () => {
    const rig = track(quietRig());
    showPatient(rig, sensorPatient({ flags: { pulsePresent: false } }));
    rig.advance(20_000);
    expect(alarmOf(rig, "noPulse")).toMatchObject({
      priority: "low",
      presented: true,
      audible: true,
    });
    expect(alarmIdsOf(rig)).not.toContain("spo2SensorOff");
    showPatient(rig, sensorPatient());
    rig.advance(20_000);
    expect(alarmIdsOf(rig)).not.toContain("noPulse");
  });

  it("D3-SPO-007 D3-SPO-008 OQ-2477 low perfusion and motion are conditions of 04 that 05 does not raise: no alarm", () => {
    const rig = track(quietRig());
    showPatient(rig, sensorPatient({ vitals: { perfusionIndex: 0.1 }, flags: { motion: true } }));
    rig.advance(30_000);
    expect(presentationOf(rig).alarms.filter((entry) => entry.kind !== "phys")).toEqual([]);
  });

  it("D3-ECG-071 D3-ECG-072 D3-SET-200 D3-SET-201 the beat tone reads the HR and PR row switches of the session alarm settings: with the PR row on the QRS tone is silent", () => {
    const rig = track(quietRig());
    const qrsTones = (): number => rig.sound.plays.filter((play) => play.id === "tone-qrs").length;
    const before = qrsTones();
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    expect(qrsTones()).toBe(before + 1);
    const settings = rig.snapshot().context.traineeSettings;
    rig.send({
      type: "trainee.settingsChanged",
      settings: { ...settings, alarms: withRowEnabled(settings.alarms, "pr", true) },
    });
    const silent = qrsTones();
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    expect(qrsTones()).toBe(silent);
  });
});

describe("MonitorD3 CO2 Apnea and NIBP Simul from 04", () => {
  /** A device with the CO2 line on, past the CO2 start-up, with a first breath. */
  function breathing(apneaTimeS: 10 | 20 = 20): MachineRig {
    const rig = track(runningOn("monitor", { co2: { apneaTimeS } }));
    showPatient(rig, sensorPatient());
    rig.advance((co2ChannelOf(rig.snapshot()).startAt ?? 0) + 30_000 - rig.clock.now());
    breathEnd(rig);
    return rig;
  }

  it("D3-ALM-041 D3-ALM-045 D3-SET-154 CO2 Apnea at the apnea time of 04: 20 s factory, a non-factory 10 s, and the Apnea Time of the CO2 menu until switch-off", () => {
    const factory = breathing(20);
    factory.advance(19_999);
    expect(alarmIdsOf(factory)).not.toContain("co2Apnea");
    factory.advance(1);
    expect(alarmOf(factory, "co2Apnea")).toMatchObject({
      priority: "high",
      exclusive: false,
      audible: true,
    });
    breathEnd(factory);
    expect(alarmOf(factory, "co2Apnea")).toBeUndefined();
    const quick = breathing(10);
    quick.advance(9999);
    expect(alarmIdsOf(quick)).not.toContain("co2Apnea");
    quick.advance(1);
    expect(alarmIdsOf(quick)).toContain("co2Apnea");
    const menu = breathing(20);
    const settings = menu.snapshot().context.traineeSettings;
    menu.send({
      type: "trainee.settingsChanged",
      settings: { ...settings, co2: { ...settings.co2, apneaTimeS: 10 } },
    });
    menu.advance(10_000);
    expect(alarmIdsOf(menu)).toContain("co2Apnea");
  });

  it("D3-ALM-041 D3-ALM-082 D3-CO2-007 a sampling line taken off raises CO2 Apnea at the apnea time after the last breath, and the alarm ends with the next breath", () => {
    const rig = breathing(10);
    rig.advance(4000);
    showPatient(rig, sensorPatient({ attachments: { co2Line: false } }));
    rig.advance(5999);
    expect(alarmIdsOf(rig)).not.toContain("co2Apnea");
    rig.advance(1);
    expect(alarmOf(rig, "co2Apnea")).toMatchObject({ priority: "high", audible: true });
    showPatient(rig, sensorPatient());
    rig.advance(10_000);
    expect(alarmIdsOf(rig)).toContain("co2Apnea");
    breathEnd(rig);
    expect(alarmIdsOf(rig)).not.toContain("co2Apnea");
  });

  it("D3-ALM-041 D3-CO2-013 compressions without ventilation raise CO2 Apnea and EtCO2 keeps its value", () => {
    const rig = breathing(10);
    showPatient(
      rig,
      sensorPatient({
        vitals: { etco2: 15, rr: 0 },
        flags: { cprInProgress: true, cprQuality: 0.8, pulsePresent: false },
      }),
    );
    rig.advance(9999);
    expect(alarmIdsOf(rig)).not.toContain("co2Apnea");
    rig.advance(1);
    expect(alarmIdsOf(rig)).toContain("co2Apnea");
    expect(alarmFactsOf(rig.snapshot())).toMatchObject({ etco2: 15, awrr: 0, apnea: true });
  });

  it("D3-ALM-041 D3-ALM-006 AL16 with the awRR row Off the apnea alarm is not raised", () => {
    const rig = breathing(10);
    configure(rig, {
      rows: { ...alarmsOf(rig).rows, awrr: { ...alarmsOf(rig).rows.awrr, enabled: false } },
    });
    rig.advance(30_000);
    expect(alarmIdsOf(rig)).not.toContain("co2Apnea");
  });

  it("D3-ALM-033 OQ-2221 the apnea alarm ends awRR Too Low and EtCO2 Too Low in the frame it starts", () => {
    const rig = breathing(10);
    rig.advance(5000);
    showPatient(rig, sensorPatient({ vitals: { etco2: 10 } }));
    rig.advance(4999);
    expect(
      rig.snapshot().context.alarms.set.instances.map((instance) => instance.id),
    ).not.toContain("co2Apnea");
    rig.advance(1);
    expect(alarmIdsOf(rig)).toContain("co2Apnea");
    expect(alarmIdsOf(rig)).not.toContain("etco2TooLow");
    expect(alarmIdsOf(rig)).not.toContain("awrrTooLow");
  });

  it("D3-ALM-216 D3-SPO-022 OQ-2169 with NIBP Simul on and a measurement running the SpO2 alarms keep their state; with Off they follow the value", () => {
    for (const [simul, during] of [
      [true, false],
      [false, true],
    ] as const) {
      const rig = track(runningOn("monitor", { spo2: { nibpSimul: simul } }));
      showPatient(rig, sensorPatient({ vitals: { spo2: 97 }, attachments: { nibpCuff: true } }));
      rig.advance(20_000);
      tap(rig, "nibp");
      expect(alarmFactsOf(rig.snapshot()).spo2Held).toBe(simul);
      showPatient(rig, sensorPatient({ vitals: { spo2: 85 }, attachments: { nibpCuff: true } }));
      rig.advance(12_000);
      expect(alarmIdsOf(rig).includes("spo2TooLow"), String(simul)).toBe(during);
      rig.advance(40_000);
      expect(alarmFactsOf(rig.snapshot()).spo2Held).toBe(false);
      expect(alarmIdsOf(rig)).toContain("spo2TooLow");
    }
  });
});
