import { describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { limitSettingOf, withLimitSetting, withPriority } from "./alarm-settings.js";
import { LIMIT_FIELDS } from "./limit-ranges.js";
import { applyDefaultLimits, applyUndoLimits, limitSnapshotOf } from "./limit-restore.js";

/** Settings with limits, on/off states and a priority that differ from the profile. */
const CHANGED = withPriority(
  withLimitSetting(
    withLimitSetting(
      withLimitSetting(monitorB8FactoryProfile, "hr", { high: 120, low: 60 }),
      "spo2",
      { enabled: false, high: 99 },
    ),
    "prSpo2",
    { enabled: true },
  ),
  "tachy",
  "high",
);

describe("MonitorB8 Default Limits and Undo Settings (B8-ALM-193, B8-ALM-194, OQ-1263)", () => {
  it("B8-ALM-193 Default Limits restores the limits and the on/off state of every alarm from the profile in force and leaves the priorities", () => {
    const result = applyDefaultLimits(CHANGED, monitorB8FactoryProfile);
    for (const field of LIMIT_FIELDS) {
      expect(limitSettingOf(result, field), field).toEqual(
        limitSettingOf(monitorB8FactoryProfile, field),
      );
    }
    expect(result.alarms.priority.tachy).toBe("high");
  });

  it("B8-ALM-193 the profile in force may differ from the factory profile: its limits come back, not the factory ones", () => {
    const profile = withLimitSetting(monitorB8FactoryProfile, "t1", { high: 38 });
    expect(limitSettingOf(applyDefaultLimits(CHANGED, profile), "t1").high).toBe(38);
  });

  it("B8-ALM-194 OQ-1263 Undo Settings restores the limits of the snapshot and not the on/off states", () => {
    const before = limitSnapshotOf(CHANGED);
    const after = withLimitSetting(
      withLimitSetting(CHANGED, "hr", { high: 90, enabled: false }),
      "spo2",
      { enabled: true, low: 95 },
    );
    const undone = applyUndoLimits(after, before);
    expect(limitSettingOf(undone, "hr")).toEqual({ enabled: false, high: 120, low: 60 });
    expect(limitSettingOf(undone, "spo2")).toEqual({ enabled: true, high: 99, low: 90 });
  });

  it("B8-ALM-194 a snapshot holds the limits of all eleven alarms and does not change when the settings do", () => {
    const snapshot = limitSnapshotOf(monitorB8FactoryProfile);
    expect(Object.keys(snapshot)).toHaveLength(11);
    withLimitSetting(monitorB8FactoryProfile, "hr", { high: 100 });
    expect(snapshot.hr.high).toBe(150);
  });
});
