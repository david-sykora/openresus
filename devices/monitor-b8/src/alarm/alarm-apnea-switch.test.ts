import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";

import { createRig, withStartMode } from "../machine/machine-rig.test-support.js";
import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { windowsOf } from "../screen/windows.js";
import { evaluateDeviceAlarms } from "./alarm-model.js";
import { withLimitSetting } from "./alarm-settings.js";
import {
  ARMED_AT,
  armedAlarms,
  evaluated,
  idsIn,
  instanceIn,
  sourceOf,
} from "./alarm-source.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { SourceParts } from "./alarm-source.test-support.js";

afterEach(stopMonitoringRigs);

const APNEA: SourceParts = { co2: { apnea: true, values: { etco2: 0, fi: 0, rr: 0 } } };

describe("MonitorB8 Apnea (CO2) on and off (B8-ALM-184, B8-ALM-004, OQ-1477)", () => {
  it("B8-ALM-184 B8-ALM-033 OQ-1477 Apnea (CO2) is on by default and raised while the CO2 channel shows the apnea; switched off it is not raised and EtCO2 low and RR (CO2) Low are no longer superseded", () => {
    expect(idsIn(evaluated(APNEA))).toEqual(["apneaCo2"]);
    const off = evaluated({ ...APNEA, apneaAlarmOn: false });
    expect(idsIn(off).toSorted()).toEqual(["etco2Low", "rrCo2Low"]);
  });

  it("B8-ALM-004 OQ-1477 switching Apnea (CO2) off ends the alarm in any state, also a latched one, in the frame of the switch; switching it on raises it again at once", () => {
    const active = evaluated(APNEA);
    expect(instanceIn(active, "apneaCo2")?.status).toBe("active");
    const switchedOff = evaluateDeviceAlarms(
      active,
      sourceOf({ ...APNEA, apneaAlarmOn: false }),
      ARMED_AT + 1,
    );
    expect(instanceIn(switchedOff, "apneaCo2")).toBeUndefined();
    const latched = evaluated({ co2: { apnea: false } }, active, ARMED_AT + 1);
    expect(instanceIn(latched, "apneaCo2")?.status).toBe("latched");
    const cleared = evaluateDeviceAlarms(latched, sourceOf({ apneaAlarmOn: false }), ARMED_AT + 2);
    expect(instanceIn(cleared, "apneaCo2")).toBeUndefined();
    const back = evaluateDeviceAlarms(
      armedAlarms(),
      sourceOf({ ...APNEA, apneaAlarmOn: true }),
      ARMED_AT,
    );
    expect(instanceIn(back, "apneaCo2")?.status).toBe("active");
  });

  it("B8-ALM-096 OQ-1477 the CO2 window shows the alarm-off symbol while the EtCO2 alarm is off and also while only Apnea (CO2) is off; the other windows are not affected", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    const alarmOff = (
      settings = monitorB8FactoryProfile,
      apneaOn = true,
    ): readonly (readonly [string, boolean])[] =>
      windowsOf(settings, translator, undefined, undefined, undefined, apneaOn).map(
        (window) => [window.id, window.alarmOff] as const,
      );
    expect(alarmOff()).toEqual([
      ["hr", false],
      ["spo2", false],
      ["co2", false],
      ["temp", false],
      ["nibp", false],
    ]);
    expect(alarmOff(monitorB8FactoryProfile, false)).toContainEqual(["co2", true]);
    expect(alarmOff(monitorB8FactoryProfile, false).filter(([, off]) => off)).toEqual([
      ["co2", true],
    ]);
    expect(
      alarmOff(withLimitSetting(monitorB8FactoryProfile, "etco2", { enabled: false })),
    ).toContainEqual(["co2", true]);
  });
});

describe("MonitorB8 Apnea (CO2) on and off on the machine (B8-ALM-201, B8-ALM-193, OQ-1477)", () => {
  function start(): MachineRig {
    const rig = createRig({ setup: withStartMode("instant") });
    rig.send({ type: "patient.updated", snapshot: monitoredPatient() });
    rig.send({ type: "press.power" });
    return rig;
  }

  /** Switches the alarm off through the CO2 menu. */
  function switchOff(rig: MachineRig): void {
    rig.send({ type: "window.open", window: "co2" });
    rig.send({ type: "panel.tab", level: "tab", id: "alarms" });
    rig.send({ type: "panel.activate", control: "apneaCo2.alarm" });
    rig.send({ type: "panel.listRow", row: 1 });
  }

  it("B8-ALM-201 OQ-1477 Apnea (CO2) is on at every switch-on that takes the profile and kept by the retention rule: a restart less than 15 min after a mains loss keeps it off, a later one takes the profile", () => {
    const kept = start();
    switchOff(kept);
    expect(kept.snapshot().context.apneaAlarmOn).toBe(false);
    kept.send({ type: "server.setMains", on: false, source: "instructor" });
    kept.advance(14 * 60_000);
    kept.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(kept.power()).toBe("on");
    expect(kept.snapshot().context.apneaAlarmOn).toBe(false);
    kept.stop();
    const late = start();
    switchOff(late);
    late.send({ type: "server.setMains", on: false, source: "instructor" });
    late.advance(16 * 60_000);
    late.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(late.snapshot().context.apneaAlarmOn).toBe(true);
    late.stop();
  });

  it("B8-ALM-201 OQ-1477 a switch-off and the next switch-on take the profile: Apnea (CO2) is on again", () => {
    const rig = start();
    switchOff(rig);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.apneaAlarmOn).toBe(true);
    rig.stop();
  });

  it("B8-ALM-193 OQ-1477 Default Limits switches Apnea (CO2) on, and Undo Settings does not switch it off again", () => {
    const rig = start();
    switchOff(rig);
    rig.send({ type: "alarmLimits.default" });
    expect(rig.snapshot().context.apneaAlarmOn).toBe(true);
    rig.send({ type: "alarmLimits.undo" });
    expect(rig.snapshot().context.apneaAlarmOn).toBe(true);
    rig.stop();
  });
});
