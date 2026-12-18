import { describe, expect, it } from "vitest";

import { highestPriority } from "@openresus/device-sdk/alarms";
import type { AlarmInstance, AlarmStatus } from "@openresus/device-sdk/alarms";

import { audibleAlarms, highestAudible, isAudible } from "./audibility.js";
import { allPause, extendedPause, firstPause, noPause } from "./audio-pause.js";

import type { AlarmId, FixedPriority } from "./alarm-catalogue.js";
import type { AudibilityRule } from "./audibility.js";
import type { AudioOffGroup } from "./audio-off-groups.js";
import type { DevicePause } from "./audio-pause.js";

function instance(id: AlarmId, status: AlarmStatus, priority: FixedPriority): AlarmInstance {
  return { id, status, priority, conditionSinceMs: 0, activeSinceMs: 0 };
}

function rule(
  pause: DevicePause = noPause(),
  group: AudioOffGroup = "none",
  critical: readonly AlarmId[] = [],
): AudibilityRule {
  return { pause, group, critical };
}

describe("MonitorB8 audible alarms", () => {
  it.each([
    ["active", true],
    ["latched", true],
    ["acknowledged", false],
    ["deactivated", false],
    ["pending", false],
  ] as const)(
    "B8-ALM-110 an alarm that is %s is audible: %s (active or latched, not acknowledged)",
    (status, audible) => {
      expect(isAudible(instance("t1High", status, "medium"), rule())).toBe(audible);
    },
  );

  it("B8-ALM-110 B8-ALM-152 an alarm in the selected audio-off group is not audible, one outside it is", () => {
    expect(isAudible(instance("tachy", "active", "medium"), rule(noPause(), "ecg"))).toBe(false);
    expect(isAudible(instance("t1High", "active", "medium"), rule(noPause(), "ecg"))).toBe(true);
    expect(isAudible(instance("t1High", "active", "medium"), rule(noPause(), "all"))).toBe(false);
    expect(isAudible(instance("etco2High", "active", "medium"), rule(noPause(), "apnea"))).toBe(
      false,
    );
  });

  it("B8-ALM-110 an id that is not an alarm of the device is never audible", () => {
    expect(isAudible({ ...instance("t1High", "active", "medium"), id: "unknown" }, rule())).toBe(
      false,
    );
  });

  it("B8-ALM-130 B8-ALM-141 during a key pause only a breakthrough alarm is audible, during Pause All Audio for 5 min nothing is", () => {
    const high = instance("asystole", "active", "high");
    const medium = instance("t1High", "active", "medium");
    for (const pause of [firstPause(0), extendedPause(0, 2)]) {
      expect(isAudible(high, rule(pause))).toBe(true);
      expect(isAudible(medium, rule(pause))).toBe(false);
    }
    expect(isAudible(high, rule(allPause(0)))).toBe(false);
    expect(
      isAudible(instance("tachy", "active", "high"), rule(firstPause(0), "none", ["tachy"])),
    ).toBe(true);
    expect(isAudible(instance("tachy", "active", "high"), rule(firstPause(0)))).toBe(false);
  });

  it("B8-ALM-110 B8-ALM-009 the priority of the tone is the highest among the audible alarms: an acknowledged or silenced higher alarm does not count", () => {
    const set = {
      instances: [
        instance("asystole", "acknowledged", "high"),
        instance("tachy", "active", "high"),
        instance("t1High", "active", "medium"),
        instance("checkNibp", "latched", "low"),
      ],
    };
    expect(highestAudible(set, rule())).toBe("high");
    expect(highestAudible(set, rule(noPause(), "ecg"))).toBe("medium");
    expect(highestAudible(set, rule(noPause(), "all"))).toBeUndefined();
    expect(highestAudible(set, rule(allPause(0)))).toBeUndefined();
    expect(audibleAlarms(set, rule()).map((entry) => entry.id)).toEqual([
      "tachy",
      "t1High",
      "checkNibp",
    ]);
    expect(highestPriority(set.instances)).toBe("high");
  });

  it("B8-ALM-110 B8-ALM-011 without an alarm nothing is audible", () => {
    expect(highestAudible({ instances: [] }, rule())).toBeUndefined();
  });
});
