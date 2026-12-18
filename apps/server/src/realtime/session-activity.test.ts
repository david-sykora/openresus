import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import { SessionIdSchema } from "@openresus/protocol";
import type { SessionId } from "@openresus/protocol";

import { ACTIVITY_WRITE_INTERVAL_MS, SessionActivity } from "./session-activity.js";

const FIRST = SessionIdSchema.parse("00000000-0000-4000-8000-000000000001");
const SECOND = SessionIdSchema.parse("00000000-0000-4000-8000-000000000002");

interface Writes {
  readonly ids: SessionId[];
  readonly touch: (id: SessionId) => boolean;
}

function writes(): Writes {
  const ids: SessionId[] = [];
  return {
    ids,
    touch: (id: SessionId): boolean => {
      ids.push(id);
      return true;
    },
  };
}

describe("SessionActivity", () => {
  it("stores the activity of a session at most once a minute", () => {
    const clock = createFakeClock(0);
    const stored = writes();
    const activity = new SessionActivity(clock, stored);
    expect(ACTIVITY_WRITE_INTERVAL_MS).toBe(60_000);
    for (let message = 0; message < 100; message += 1) {
      activity.touch(FIRST);
    }
    clock.advanceBy(59_999);
    activity.touch(FIRST);
    expect(stored.ids).toEqual([FIRST]);
    clock.advanceBy(1);
    activity.touch(FIRST);
    expect(stored.ids).toEqual([FIRST, FIRST]);
  });

  it("counts each session on its own and starts a forgotten one afresh", () => {
    const stored = writes();
    const activity = new SessionActivity(createFakeClock(0), stored);
    activity.touch(FIRST);
    activity.touch(SECOND);
    activity.forget(FIRST);
    activity.touch(FIRST);
    expect(stored.ids).toEqual([FIRST, SECOND, FIRST]);
  });
});
