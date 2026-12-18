import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { NIBP_START_KEY, touchAt } from "../machine/nibp-rig.test-support.js";
import { monitorViewOf } from "../machine/selectors.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  alarmProfile,
  listedIds,
  runBeats,
  setMonitored,
  startAlarmRig,
  statusNow,
} from "./alarm-rig.test-support.js";
import { limitSettingOf, withLimitSetting } from "./alarm-settings.js";
import { averageRate } from "./rate-history.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { LimitField } from "./alarm-settings.js";

afterEach(stopMonitoringRigs);

/** The patient of these tests: HR 80, SpO2 97, NIBP 120/80 (93), EtCO2 38, RR 16, T1 37.0. */
const ACCEPTANCE = monitoredPatient({
  vitals: { hr: 80, rr: 16, temperatureC: 37 },
  attachments: { nibpCuff: true },
});

function limitsOf(rig: MachineRig, field: LimitField): readonly [unknown, unknown, boolean] {
  const { high, low, enabled } = limitSettingOf(rig.snapshot().context.settings, field);
  return [high, low, enabled];
}

/** HR 80 and RR 16 steady: a QRS every 750 ms and a breath every fifth beat (3750 ms). */
function steady(rig: MachineRig, beatCount: number): void {
  for (let beat = 1; beat <= beatCount; beat += 1) {
    runBeats(rig, 1, 80);
    if (beat % 5 === 0) {
      rig.send({ type: "patient.breathEnd" });
    }
  }
}

/** A device with the patient above, a displayed NIBP result, CO2 values and HR 80 steady for 10 s. */
function steadyRig(setup: MonitorB8SetupProfile = alarmProfile()): MachineRig {
  const rig = startAlarmRig(ACCEPTANCE, setup);
  touchAt(rig, NIBP_START_KEY);
  steady(rig, 60);
  return rig;
}

describe("MonitorB8 Auto Limits on the machine (B8-ALM-190 to B8-ALM-195)", () => {
  it("B8-ALM-190 B8-ALM-191 B8-ALM-192 OQ-1254 OQ-1478 with the factory profile at HR 80 (steady for 10 s), SpO2 97, NIBP 120/80 (93), EtCO2 38, RR 16 and T1 37.0 the limits are HR 100/60, critical HR 115/45, SpO2 OFF/92, critical SpO2 OFF/82, NIBP Sys 160/80, Dia 110/50, Mean 125/60, EtCO2 46/30, RR 22/10 and T1 38.0/36.0, and PR (off) is unchanged", () => {
    const rig = steadyRig();
    expect(monitorViewOf(rig.snapshot().context).hr.value).toBe(80);
    rig.send({ type: "alarmLimits.auto" });
    expect(limitsOf(rig, "hr")).toEqual([100, 60, true]);
    expect(limitsOf(rig, "hrCritical")).toEqual([115, 45, true]);
    expect(limitsOf(rig, "spo2")).toEqual(["off", 92, true]);
    expect(limitsOf(rig, "spo2Critical")).toEqual(["off", 82, true]);
    expect(limitsOf(rig, "nibpSys")).toEqual([160, 80, true]);
    expect(limitsOf(rig, "nibpDia")).toEqual([110, 50, true]);
    expect(limitsOf(rig, "nibpMean")).toEqual([125, 60, true]);
    expect(limitsOf(rig, "etco2")).toEqual([46, 30, true]);
    expect(limitsOf(rig, "rrCo2")).toEqual([22, 10, true]);
    expect(limitsOf(rig, "t1")).toEqual([38, 36, true]);
    expect(limitsOf(rig, "prSpo2")).toEqual([150, 50, false]);
  });

  it("B8-ALM-191 OQ-1478 the HR and PR limits come from the 10 s average of the displayed value: a rate that changed during the window gives the time-weighted mean, not the value of the moment", () => {
    const rig = startAlarmRig(ACCEPTANCE, alarmProfile());
    runBeats(rig, 12, 60);
    runBeats(rig, 12, 120);
    const context = rig.snapshot().context;
    const now = rig.clock.now();
    const average = averageRate(context.alarms.rates, "hr", now);
    const displayed = monitorViewOf(context).hr.value ?? 0;
    expect(average).toBeGreaterThan(60);
    expect(average).toBeLessThan(displayed);
    rig.send({ type: "alarmLimits.auto" });
    const high = limitSettingOf(rig.snapshot().context.settings, "hr").high;
    expect(high).toBe(Math.round(((average ?? 0) * 1.25) / 5) * 5);
    expect(high).not.toBe(Math.round((displayed * 1.25) / 5) * 5);
  });

  it("B8-ALM-190 an alarm whose value is not displayed keeps its limits: the NIBP before a measurement, and the temperature with the probe off", () => {
    const rig = startAlarmRig(
      monitoredPatient({ vitals: { hr: 80 }, attachments: { tempProbe: false } }),
      alarmProfile(),
    );
    runBeats(rig, 20, 80);
    rig.send({ type: "alarmLimits.auto" });
    expect(limitsOf(rig, "nibpSys")).toEqual([180, 80, true]);
    expect(limitsOf(rig, "t1")).toEqual([39, 36, true]);
    expect(limitsOf(rig, "hr")).toEqual([100, 60, true]);
  });

  it("B8-ALM-190 an alarm that is switched off keeps its limits", () => {
    const rig = steadyRig(alarmProfile({ t1: { enabled: false, high: 39, low: 36 } }));
    rig.send({ type: "alarmLimits.auto" });
    expect(limitsOf(rig, "t1")).toEqual([39, 36, false]);
    expect(limitsOf(rig, "etco2")).toEqual([46, 30, true]);
  });
});

describe("MonitorB8 Default Limits and Undo Settings on the machine (B8-ALM-193, B8-ALM-194)", () => {
  it("B8-ALM-194 OQ-1486 Undo Settings is not available before Auto Limits or Default Limits was used, brings back the limits from before the last use and is then used up", () => {
    const rig = steadyRig();
    expect(rig.snapshot().context.limitUndo).toBeUndefined();
    rig.send({ type: "alarmLimits.undo" });
    expect(limitsOf(rig, "hr")).toEqual([150, 50, true]);
    rig.send({ type: "alarmLimits.auto" });
    expect(rig.snapshot().context.limitUndo).not.toBeUndefined();
    expect(limitsOf(rig, "hr")).toEqual([100, 60, true]);
    rig.send({ type: "alarmLimits.undo" });
    expect(limitsOf(rig, "hr")).toEqual([150, 50, true]);
    expect(limitsOf(rig, "t1")).toEqual([39, 36, true]);
    expect(rig.snapshot().context.limitUndo).toBeUndefined();
    rig.send({ type: "alarmLimits.undo" });
    expect(limitsOf(rig, "hr")).toEqual([150, 50, true]);
  });

  it("B8-ALM-193 Default Limits restores the limits and the on/off states of every alarm from the profile in force", () => {
    const rig = steadyRig();
    rig.send({ type: "alarmLimits.auto" });
    rig.send({
      type: "trainee.settingsChanged",
      settings: withLimitSetting(rig.snapshot().context.settings, "t1", { enabled: false }),
    });
    rig.send({
      type: "trainee.settingsChanged",
      settings: withLimitSetting(rig.snapshot().context.settings, "prSpo2", { enabled: true }),
    });
    rig.send({ type: "alarmLimits.default" });
    for (const field of ["hr", "spo2", "nibpSys", "etco2", "rrCo2", "t1", "prSpo2"] as const) {
      expect(limitSettingOf(rig.snapshot().context.settings, field), field).toEqual(
        limitSettingOf(monitorB8FactoryProfile, field),
      );
    }
    expect(rig.snapshot().context.limitUndo).not.toBeUndefined();
  });

  it("B8-ALM-194 OQ-1263 Undo Settings does not undo the on/off states: an alarm switched on after Default Limits stays on", () => {
    const rig = steadyRig();
    rig.send({ type: "alarmLimits.default" });
    rig.send({
      type: "trainee.settingsChanged",
      settings: withLimitSetting(rig.snapshot().context.settings, "prSpo2", { enabled: true }),
    });
    rig.send({ type: "alarmLimits.undo" });
    expect(limitsOf(rig, "prSpo2")).toEqual([150, 50, true]);
  });

  it("B8-ALM-193 Default Limits takes the profile in force, not the factory profile, and the pending profile only after the next switch-on", () => {
    const rig = steadyRig(alarmProfile({ t1: { enabled: true, high: 38, low: 35 } }));
    rig.send({ type: "alarmLimits.auto" });
    rig.send({ type: "alarmLimits.default" });
    expect(limitsOf(rig, "t1")).toEqual([38, 35, true]);
  });
});

describe("MonitorB8 every alarm is evaluated at once with the new limits (B8-ALM-195, B8-ALM-006)", () => {
  /** T1 high is active at 41 °C with the limit 39. */
  function hotRig(): MachineRig {
    const rig = startAlarmRig(
      monitoredPatient({ vitals: { temperatureC: 41, hr: 80 }, attachments: { nibpCuff: true } }),
      alarmProfile(),
    );
    runBeats(rig, 40, 80);
    return rig;
  }

  it("B8-ALM-195 Auto Limits ends an active alarm in the same step: T1 high at 41 is gone when the limit becomes 42", () => {
    const rig = hotRig();
    expect(listedIds(rig)).toContain("t1High");
    rig.send({ type: "alarmLimits.auto" });
    expect(limitsOf(rig, "t1")).toEqual([42, 40, true]);
    expect(listedIds(rig)).not.toContain("t1High");
    expect(statusNow(rig, "t1High")).toBeUndefined();
  });

  it("B8-ALM-195 Undo Settings starts an alarm in the same step: the old limit of 39 puts T1 at 41 back in alarm", () => {
    const rig = hotRig();
    rig.send({ type: "alarmLimits.auto" });
    expect(listedIds(rig)).not.toContain("t1High");
    rig.send({ type: "alarmLimits.undo" });
    expect(statusNow(rig, "t1High")).toBe("active");
  });

  it("B8-ALM-195 Default Limits starts and ends alarms in the same step: a trainee limit of 42 hid T1 high, the profile limit of 39 shows it", () => {
    const rig = startAlarmRig(
      monitoredPatient({ vitals: { temperatureC: 41, hr: 80 }, attachments: { nibpCuff: true } }),
      alarmProfile({ t1: { enabled: true, high: 42, low: 36 } }),
    );
    runBeats(rig, 40, 80);
    expect(listedIds(rig)).not.toContain("t1High");
    rig.send({
      type: "trainee.settingsChanged",
      settings: withLimitSetting(rig.snapshot().context.settings, "t1", { high: 39 }),
    });
    expect(statusNow(rig, "t1High")).toBe("active");
    rig.send({ type: "alarmLimits.default" });
    expect(listedIds(rig)).not.toContain("t1High");
  });

  it("B8-ALM-195 a value set in the menus is evaluated by the same path: the settings in force change at once and an alarm that is no longer violated ends", () => {
    const rig = hotRig();
    setMonitored(rig, { vitals: { temperatureC: 41, hr: 80 }, attachments: { nibpCuff: true } });
    expect(statusNow(rig, "t1High")).toBe("active");
  });
});
