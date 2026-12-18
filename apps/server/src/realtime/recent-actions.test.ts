import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema } from "@openresus/protocol";

import { MAX_REMEMBERED_ACTIONS, RecentActions } from "./recent-actions.js";

const FIRST = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174001");
const SECOND = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174002");

describe("RecentActions", () => {
  it("knows an action only after it was remembered", () => {
    const actions = new RecentActions();

    expect(actions.hasApplied(FIRST, "defibrillate", 10)).toBe(false);
    actions.remember(FIRST, "defibrillate", 10);
    expect(actions.hasApplied(FIRST, "defibrillate", 10)).toBe(true);
  });

  it("tells actions apart by instance, type and at", () => {
    const actions = new RecentActions();
    actions.remember(FIRST, "defibrillate", 10);

    expect(actions.hasApplied(SECOND, "defibrillate", 10)).toBe(false);
    expect(actions.hasApplied(FIRST, "powerChanged", 10)).toBe(false);
    expect(actions.hasApplied(FIRST, "defibrillate", 11)).toBe(false);
  });

  it("remembers the latest keys up to the bound and forgets the oldest first", () => {
    const actions = new RecentActions();
    for (let at = 0; at < MAX_REMEMBERED_ACTIONS; at += 1) {
      actions.remember(FIRST, "eventMarked", at);
    }

    expect(actions.hasApplied(FIRST, "eventMarked", 0)).toBe(true);
    actions.remember(FIRST, "eventMarked", MAX_REMEMBERED_ACTIONS);
    expect(actions.hasApplied(FIRST, "eventMarked", 0)).toBe(false);
    expect(actions.hasApplied(FIRST, "eventMarked", 1)).toBe(true);
    expect(actions.hasApplied(FIRST, "eventMarked", MAX_REMEMBERED_ACTIONS)).toBe(true);
  });
});
