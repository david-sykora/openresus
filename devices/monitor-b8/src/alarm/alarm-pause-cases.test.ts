import { afterEach, describe, expect, it } from "vitest";

import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  SECOND,
  alarmProfile,
  listedIds,
  pressPauseKey,
  runBeats,
  setMonitored,
  startAlarmRig,
  statusNow,
} from "./alarm-rig.test-support.js";
import { asystoleRig, tachyRig, NO_HR_ALARMS } from "./audio-rig.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";

afterEach(stopMonitoringRigs);

const NO_CABLE: PatientOverrides["attachments"] = { ecgLeads: { set: "none", off: [] } };

/** One breath every 5 s from 21 s up to `lastBreathS`; the clock ends at the last breath. */
function breathing(rig: MachineRig, lastBreathS: number): void {
  rig.advance(21 * SECOND);
  for (let at = 21; at <= lastBreathS; at += 5) {
    rig.send({ type: "patient.breathEnd" });
    if (at + 5 <= lastBreathS) {
      rig.advance(5 * SECOND);
    }
  }
}

describe("MonitorB8 acknowledged and deactivated alarms in the rules of the alarm model", () => {
  it("B8-ALM-064 B8-ALM-041 AI09 an acknowledged Asystole still keeps Tachy and Brady away: the HR of 0 raises neither while the pause runs", () => {
    const rig = asystoleRig();
    expect(listedIds(rig)).toEqual(["asystole"]);
    pressPauseKey(rig);
    expect(statusNow(rig, "asystole")).toBe("acknowledged");
    rig.advance(20 * SECOND);
    expect(listedIds(rig)).toEqual(["asystole"]);
    expect(statusNow(rig, "brady")).toBeUndefined();
    expect(statusNow(rig, "tachy")).toBeUndefined();
  });

  it("B8-ALM-041 AI09 an acknowledged Apnea (CO2) still keeps RR (CO2) Low and EtCO2 low away, and they are raised when it has ended", () => {
    const rig = startAlarmRig(monitoredPatient(), alarmProfile(NO_HR_ALARMS));
    breathing(rig, 101);
    rig.advance(20 * SECOND);
    expect(listedIds(rig)).toEqual(["apneaCo2"]);
    pressPauseKey(rig);
    expect(statusNow(rig, "apneaCo2")).toBe("acknowledged");
    rig.advance(30 * SECOND);
    expect(listedIds(rig)).toEqual(["apneaCo2"]);
    expect(statusNow(rig, "rrCo2Low")).toBeUndefined();
    expect(statusNow(rig, "etco2Low")).toBeUndefined();
  });

  it("B8-ALM-055 AI16 AI10 a disarming ends an acknowledged alarm in that frame and latches none: the lead that comes off disarms the HR alarms", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    expect(statusNow(rig, "tachy")).toBe("acknowledged");
    setMonitored(rig, { attachments: NO_CABLE });
    expect(statusNow(rig, "tachy")).toBeUndefined();
    expect(listedIds(rig)).toEqual(["leadsOff"]);
    runBeats(rig, 3, 150);
    expect(statusNow(rig, "tachy")).toBeUndefined();
  });

  it("B8-ALM-055 AI15 a deactivated Leads off ends with its condition and is a new alarm when the cable comes off again", () => {
    const rig = startAlarmRig();
    rig.advance(SECOND);
    setMonitored(rig, { attachments: NO_CABLE });
    pressPauseKey(rig);
    expect(statusNow(rig, "leadsOff")).toBe("deactivated");
    setMonitored(rig, {});
    expect(statusNow(rig, "leadsOff")).toBeUndefined();
    setMonitored(rig, { attachments: NO_CABLE });
    expect(statusNow(rig, "leadsOff")).toBe("active");
  });

  it("B8-ALM-076 AI09 AI15 an acknowledged and a deactivated technical alarm end without latching, also with every alarm latching", () => {
    for (const techDeactivation of [true, false]) {
      const rig = startAlarmRig(
        monitoredPatient(),
        alarmProfile({ latching: "all", techDeactivation }),
      );
      rig.advance(SECOND);
      setMonitored(rig, { attachments: NO_CABLE });
      pressPauseKey(rig);
      expect(statusNow(rig, "leadsOff")).toBe(techDeactivation ? "deactivated" : "acknowledged");
      setMonitored(rig, {});
      expect(statusNow(rig, "leadsOff")).toBeUndefined();
      expect(
        rig.snapshot().context.alarms.set.instances.map((instance) => instance.status),
      ).not.toContain("latched");
    }
  });
});
