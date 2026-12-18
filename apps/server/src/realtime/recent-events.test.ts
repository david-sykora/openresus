import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema, EventLogEntrySchema } from "@openresus/protocol";

import { MAX_REMEMBERED_EVENTS, RecentEvents } from "./recent-events.js";

const FIRST = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174001");
const SECOND = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174002");

function entryAt(sessionTimeMs: number, eventKey = "ready", seq = 0): ReturnType<typeof parse> {
  return parse({
    seq,
    sessionTimeMs,
    source: "device",
    type: "eventMarked",
    payload: { eventKey, at: sessionTimeMs },
  });
}

function parse(value: unknown): ReturnType<typeof EventLogEntrySchema.parse> {
  return EventLogEntrySchema.parse(value);
}

describe("RecentEvents", () => {
  it("knows an entry only after it was remembered", () => {
    const events = new RecentEvents();

    expect(events.hasLogged(FIRST, entryAt(10))).toBe(false);
    events.remember(FIRST, entryAt(10));
    expect(events.hasLogged(FIRST, entryAt(10))).toBe(true);
  });

  it("tells entries apart by instance, time, seq, type and payload", () => {
    const events = new RecentEvents();
    events.remember(FIRST, entryAt(10));

    expect(events.hasLogged(SECOND, entryAt(10))).toBe(false);
    expect(events.hasLogged(FIRST, entryAt(11))).toBe(false);
    expect(events.hasLogged(FIRST, entryAt(10, "ready", 1))).toBe(false);
    expect(events.hasLogged(FIRST, entryAt(10, "other"))).toBe(false);
    expect(
      events.hasLogged(
        FIRST,
        parse({
          seq: 0,
          sessionTimeMs: 10,
          source: "device",
          type: "powerChanged",
          payload: { on: true, at: 10 },
        }),
      ),
    ).toBe(false);
  });

  it("remembers the latest keys up to the bound and forgets the oldest first", () => {
    const events = new RecentEvents();
    for (let at = 0; at < MAX_REMEMBERED_EVENTS; at += 1) {
      events.remember(FIRST, entryAt(at));
    }

    expect(events.hasLogged(FIRST, entryAt(0))).toBe(true);
    events.remember(FIRST, entryAt(MAX_REMEMBERED_EVENTS));
    expect(events.hasLogged(FIRST, entryAt(0))).toBe(false);
    expect(events.hasLogged(FIRST, entryAt(1))).toBe(true);
  });
});
