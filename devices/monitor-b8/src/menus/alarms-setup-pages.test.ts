import { afterEach, describe, expect, it } from "vitest";

import { MonitorB8SetupProfileSchema, monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { alarmProfile, instanceNow, statusNow } from "../alarm/alarm-rig.test-support.js";
import { catalogueText } from "../catalogue.test-support.js";
import { withStartMode } from "../machine/machine-rig.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { PRIORITY_ROWS, rowsOfGroup } from "./alarm-priority-rows.js";
import {
  choiceTexts,
  controlOf,
  noticeShown,
  openAlarmsSetup,
  pageControls,
  pick,
  stopMenuRigs,
  valueOf,
} from "./menu-rig.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

afterEach(stopMenuRigs);

function activate(rig: MachineRig, control: string): void {
  rig.send({ type: "panel.activate", control });
}

function groupOf(rig: MachineRig): string | undefined {
  return rig.snapshot().context.panel?.group;
}

function settingsOf(rig: MachineRig): MonitorB8SetupProfile {
  return rig.snapshot().context.settings;
}

describe("MonitorB8 Alarm Priorities: groups and rows (B8-ALM-167, B8-ALM-168, OQ-1248)", () => {
  it("B8-ALM-167 the tab shows the group keys ECG, Invasive Pressures and Other Parameters and the list of the selected group, factory ECG", () => {
    const rig = openAlarmsSetup("alarmPriorities");
    expect(groupOf(rig)).toBeUndefined();
    const keys = pageControls(rig).filter((control) => control.kind === "button");
    expect(
      keys.map((key) => (key.labelKey === undefined ? "" : catalogueText("en", key.labelKey))),
    ).toEqual(["ECG", "Invasive Pressures", "Other Parameters"]);
    expect(rig.snapshot().context.focus).toBe("panel.control.group.ecg");
  });

  it("B8-ALM-168 ECG lists Tachy/PR high, Brady/PR low, ECG leads off and V Tach, each with High, Medium and Low", () => {
    const rig = openAlarmsSetup("alarmPriorities");
    const rows = pageControls(rig).filter((control) => control.kind === "list");
    expect(rows.map((row) => row.id)).toEqual([
      "priority.tachy",
      "priority.brady",
      "priority.leadsOff",
      "priority.vTach",
    ]);
    expect(
      rows.map((row) =>
        row.kind === "list" && row.labelKey !== undefined ? catalogueText("en", row.labelKey) : "",
      ),
    ).toEqual(["Tachy/PR high", "Brady/PR low", "ECG leads off", "V Tach"]);
    for (const row of rows) {
      expect(choiceTexts(rig, row.id), row.id).toEqual(["High", "Medium", "Low"]);
    }
    expect([valueOf(rig, "priority.tachy"), valueOf(rig, "priority.vTach")]).toEqual([1, 0]);
  });

  it("B8-ALM-168 Other Parameters lists SpO2 high and SpO2 low (High, Medium), SpO2 probe off (Medium, Low), NIBP high/low and Temp high/low (High, Medium, Low), CO2 high/low, RR (CO2) high/low and Apnea (CO2) (High, Medium)", () => {
    const rig = openAlarmsSetup("alarmPriorities");
    activate(rig, "group.other");
    expect(groupOf(rig)).toBe("other");
    const rows = pageControls(rig).filter((control) => control.kind === "list");
    expect(
      rows.map((row) => [
        row.id,
        row.kind === "list" && row.labelKey !== undefined ? catalogueText("en", row.labelKey) : "",
        choiceTexts(rig, row.id),
      ]),
    ).toEqual([
      ["priority.spo2High", "SpO2 high", ["High", "Medium"]],
      ["priority.spo2Low", "SpO2 low", ["High", "Medium"]],
      ["priority.spo2ProbeOff", "SpO2 probe off", ["Medium", "Low"]],
      ["priority.nibp", "NIBP high/low", ["High", "Medium", "Low"]],
      ["priority.temperature", "Temp high/low", ["High", "Medium", "Low"]],
      ["priority.co2", "CO2 high/low", ["High", "Medium"]],
      ["priority.rrCo2", "RR (CO2) high/low", ["High", "Medium"]],
      ["priority.apneaCo2", "Apnea (CO2)", ["High", "Medium"]],
    ]);
    expect(rows.map((row) => row.row)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("B8-ALM-168 B8-SET-212 to B8-SET-223 OQ-1248 the table of the allowed priorities is the one of the setup profile schema: every allowed value is accepted and every other value is rejected", () => {
    expect(PRIORITY_ROWS).toHaveLength(12);
    for (const row of PRIORITY_ROWS) {
      for (const priority of ["high", "medium", "low"] as const) {
        const profile = {
          ...monitorB8FactoryProfile,
          alarms: {
            ...monitorB8FactoryProfile.alarms,
            priority: { ...monitorB8FactoryProfile.alarms.priority, [row.field]: priority },
          },
        };
        expect(
          MonitorB8SetupProfileSchema.safeParse(profile).success,
          `${row.field} ${priority}`,
        ).toBe(row.allowed.includes(priority));
      }
    }
    expect(rowsOfGroup("ecg")).toHaveLength(4);
    expect(rowsOfGroup("other")).toHaveLength(8);
  });

  it("B8-ALM-167 selecting a row opens a drop-down of its allowed priorities with the current one highlighted, and a choice changes the priority in force at once", () => {
    const rig = openAlarmsSetup("alarmPriorities");
    activate(rig, "priority.tachy");
    expect(rig.snapshot().context.panel).toMatchObject({
      mode: "list",
      control: "priority.tachy",
      highlight: 1,
    });
    rig.send({ type: "panel.listRow", row: 0 });
    expect(settingsOf(rig).alarms.priority.tachy).toBe("high");
    expect(rig.snapshot().context.panel).toMatchObject({ mode: "panel" });
    pick(rig, "priority.brady", 2);
    expect(settingsOf(rig).alarms.priority.brady).toBe("low");
    expect(monitorB8FactoryProfile.alarms.priority.brady).toBe("medium");
  });

  it("B8-ALM-168 a row that allows only two priorities lists two, so SpO2 high takes High and SpO2 probe off takes Low; the settings stay valid for the schema", () => {
    const rig = openAlarmsSetup("alarmPriorities");
    activate(rig, "group.other");
    activate(rig, "priority.spo2High");
    expect(rig.snapshot().context.panel).toMatchObject({ mode: "list", highlight: 1 });
    rig.send({ type: "panel.listRow", row: 0 });
    expect(settingsOf(rig).alarms.priority.spo2High).toBe("high");
    pick(rig, "priority.spo2ProbeOff", 1);
    expect(settingsOf(rig).alarms.priority.spo2ProbeOff).toBe("low");
    expect(MonitorB8SetupProfileSchema.safeParse(settingsOf(rig)).success).toBe(true);
  });

  it("B8-ALM-167 Invasive Pressures shows the Not Implemented notice and the selected group stays; the group of Other Parameters comes back to ECG when the panel opens again", () => {
    const rig = openAlarmsSetup("alarmPriorities");
    activate(rig, "group.other");
    activate(rig, "group.invasive");
    expect(noticeShown(rig)).toBe(true);
    expect(groupOf(rig)).toBe("other");
    rig.send({ type: "key.home" });
    rig.send({ type: "panel.open", menu: "alarmsSetup", tab: "alarmPriorities" });
    expect(groupOf(rig)).toBeUndefined();
    expect(controlOf(rig, "priority.tachy").kind).toBe("list");
  });

  it("B8-ALM-168 B8-ALM-006 a priority changed in the list is the priority of an active alarm at once: T1 high changes from medium to high in the same step", () => {
    const rig = openAlarmsSetup(
      "alarmPriorities",
      withStartMode("instant", alarmProfile({ hr: { enabled: false, high: 150, low: 50 } })),
      monitoredPatient({ vitals: { temperatureC: 41 } }),
    );
    rig.advance(1000);
    expect(statusNow(rig, "t1High")).toBe("active");
    expect(instanceNow(rig, "t1High")?.priority).toBe("medium");
    activate(rig, "group.other");
    pick(rig, "priority.temperature", 0);
    expect(instanceNow(rig, "t1High")?.priority).toBe("high");
  });
});
