import { describe, expect, it } from "vitest";

import { alarmToneChange, selectAlarmTone } from "./alarm-tone.js";

import type { AlarmPriority } from "./alarm-priority.js";

interface Entry {
  readonly priority: AlarmPriority;
  readonly audible: boolean;
}

function audible(entry: Entry): boolean {
  return entry.audible;
}

describe("alarm tone", () => {
  it("selects the highest priority among the audible alarms", () => {
    const entries: readonly Entry[] = [
      { priority: "low", audible: true },
      { priority: "medium", audible: true },
      { priority: "high", audible: false },
    ];
    expect(selectAlarmTone(entries, audible)).toBe("medium");
  });

  it("selects nothing when no alarm is audible", () => {
    expect(selectAlarmTone([{ priority: "high", audible: false }], audible)).toBeUndefined();
    expect(selectAlarmTone([], audible)).toBeUndefined();
  });

  it("keeps the running pattern while the priority is unchanged", () => {
    expect(alarmToneChange("medium", "medium")).toBe("keep");
    expect(alarmToneChange(undefined, undefined)).toBe("keep");
  });

  it("switches the pattern when the priority changes up or down", () => {
    expect(alarmToneChange("low", "high")).toBe("switch");
    expect(alarmToneChange("high", "medium")).toBe("switch");
  });

  it("switches the pattern to and from no tone", () => {
    expect(alarmToneChange(undefined, "low")).toBe("switch");
    expect(alarmToneChange("low", undefined)).toBe("switch");
  });
});
