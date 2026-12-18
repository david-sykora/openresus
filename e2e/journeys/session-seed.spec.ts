import { createSeededRng } from "@openresus/kernel";
import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { createFirstDrawRng } from "../support/first-draw-rng.js";
import { InstructorConnection } from "../support/instructor-connection.js";

import type { ServerControl } from "../support/server-control.js";

/** Seed and bounds of the checks of the random source. */
const STREAM_SEED = 20_260_101;
const MAX_SEED = 0xff_ff_ff_ff;
const CALLS = 5;

/** Number of sessions created one after the other. */
const SESSION_COUNT = 3;

/** Creates a session, joins it as the instructor, sets the sinus rhythm and returns the seed of the rhythm. */
async function rhythmSeedOfNewSession(control: ServerControl): Promise<number> {
  const created = await control.createSession();
  const instructor = await InstructorConnection.join(created, control);
  try {
    await instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("sinus") });
    await expect.poll(() => instructor.snapshot()?.rhythm.id).toBe("sinus");
    const seed = instructor.snapshot()?.rhythm.seed;
    if (seed === undefined) {
      throw new Error("The instructor received no patient snapshot.");
    }
    return seed;
  } finally {
    instructor.close();
  }
}

test.describe("seed of the sessions of the end-to-end server", () => {
  test("the first-draw source returns the first draw of its stream on every call", () => {
    const rng = createFirstDrawRng(STREAM_SEED);
    const first = createSeededRng(STREAM_SEED).int(0, MAX_SEED);
    for (let call = 0; call < CALLS; call += 1) {
      expect(rng.int(0, MAX_SEED)).toBe(first);
    }
    expect(rng.next()).toBe(createSeededRng(STREAM_SEED).next());
    expect(rng.float(2, 4)).toBe(createSeededRng(STREAM_SEED).float(2, 4));
    expect(rng.chance(0.5)).toBe(createSeededRng(STREAM_SEED).chance(0.5));
    expect(rng.pick(["a", "b", "c"])).toBe(createSeededRng(STREAM_SEED).pick(["a", "b", "c"]));
    expect(rng.fork("patient").next()).toBe(createSeededRng(STREAM_SEED).fork("patient").next());
  });

  test("every session gets the same seed, however many were created before", async ({
    serverControl,
    session,
  }) => {
    // The session of the fixture is the first of this test; the next ones come after it.
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("sinus"),
    });
    await expect.poll(() => session.instructor.snapshot()?.rhythm.id).toBe("sinus");
    const expected = session.instructor.snapshot()?.rhythm.seed;
    expect(expected).toBeDefined();
    for (let created = 0; created < SESSION_COUNT; created += 1) {
      expect(await rhythmSeedOfNewSession(serverControl)).toBe(expected);
    }
  });
});
