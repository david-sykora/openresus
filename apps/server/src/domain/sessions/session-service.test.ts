import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock, createSeededRng } from "@openresus/kernel";
import {
  InstructorTokenSchema,
  ScenarioIdSchema,
  SessionCodeSchema,
  SessionIdSchema,
} from "@openresus/protocol";
import type { SessionId } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../../fixture-device-id.test-support.js";
import { createRecordingLogger, TEST_START_ISO } from "../../storage/fixtures.test-support.js";
import { IN_MEMORY_PATH, openStorage } from "../../storage/index.js";
import { hashInstructorToken } from "./instructor-token.js";
import { createSequenceRandom } from "./sequence-random.test-support.js";
import { MAX_CODE_ATTEMPTS } from "./session-code.js";
import { SessionError } from "./session-error.js";
import {
  authenticateAnyInstructor,
  authenticateInstructor,
  createSessionService,
  MAX_SESSION_SEED,
  toPublicInfo,
  toSessionInfo,
} from "./session-service.js";

import type { Storage } from "../../storage/index.js";
import type { SecureRandom } from "./secure-random.js";
import type { SessionService, SessionStore } from "./session-service.js";

const AAAAAA = [0, 0, 0, 0, 0, 0];
const BBBBBB = [1, 1, 1, 1, 1, 1];
const OPEN_STORAGE: Storage[] = [];

interface Fixture {
  readonly storage: Storage;
  readonly service: SessionService;
}

function buildFixture(random: SecureRandom = createSequenceRandom()): Fixture {
  const wallClock = createFakeWallClock(createFakeClock(0), Date.parse(TEST_START_ISO));
  const storage = openStorage({
    databasePath: IN_MEMORY_PATH,
    wallClock,
    logger: createRecordingLogger(),
  });
  OPEN_STORAGE.push(storage);
  const service = createSessionService({
    sessions: storage.sessions,
    eventLog: storage.eventLog,
    random,
    rng: createSeededRng(5),
  });
  return { storage, service };
}

function sessionIdOf(value: string): SessionId {
  return SessionIdSchema.parse(value);
}

afterEach(() => {
  for (const storage of OPEN_STORAGE.splice(0)) {
    storage.close();
  }
});

describe("SessionService.create", () => {
  it("returns the session id, a valid code and a valid token", () => {
    const { service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(SessionIdSchema.safeParse(created.sessionId).success).toBe(true);
    expect(SessionCodeSchema.safeParse(created.sessionCode).success).toBe(true);
    expect(InstructorTokenSchema.safeParse(created.instructorToken).success).toBe(true);
  });

  it("stores an idle session with the allowed devices and no scenario", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const stored = storage.sessions.findById(created.sessionId);
    expect(stored).toMatchObject({
      id: created.sessionId,
      code: created.sessionCode,
      status: "idle",
      scenarioId: null,
      allowedDevices: [FIXTURE_DEVICE_ID],
      createdAt: TEST_START_ISO,
      lastActivityAt: TEST_START_ISO,
      endedAt: null,
    });
  });

  it("stores only the hash of the token, never the token", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const stored = storage.sessions.findById(created.sessionId);
    expect(stored?.instructorTokenHash).toBe(hashInstructorToken(created.instructorToken));
    expect(JSON.stringify(stored)).not.toContain(created.instructorToken);
  });

  it("draws the seed from the seeded Rng within the unsigned 32-bit range", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const seed = storage.sessions.findById(created.sessionId)?.seed ?? -1;
    expect(seed).toBe(createSeededRng(5).int(0, MAX_SESSION_SEED));
    expect(MAX_SESSION_SEED).toBe(4_294_967_295);
  });

  it("retries with a new code when the code belongs to an active session", () => {
    const { storage, service } = buildFixture(
      createSequenceRandom({ ints: [...AAAAAA, ...AAAAAA, ...BBBBBB] }),
    );
    const first = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const second = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(first.sessionCode).toBe("AAAAAA");
    expect(second.sessionCode).toBe("BBBBBB");
    expect(storage.sessions.findActiveByCode(second.sessionCode)?.id).toBe(second.sessionId);
  });

  it("succeeds on the last allowed attempt", () => {
    const taken = Array.from({ length: MAX_CODE_ATTEMPTS - 1 }, () => AAAAAA).flat();
    const { service } = buildFixture(
      createSequenceRandom({ ints: [...AAAAAA, ...taken, ...BBBBBB] }),
    );
    service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(service.create({ allowedDevices: [FIXTURE_DEVICE_ID] }).sessionCode).toBe("BBBBBB");
  });

  it("gives up with CODE_SPACE_EXHAUSTED after ten collisions", () => {
    const taken = Array.from({ length: MAX_CODE_ATTEMPTS }, () => AAAAAA).flat();
    const { storage, service } = buildFixture(
      createSequenceRandom({ ints: [...AAAAAA, ...taken, ...BBBBBB] }),
    );
    service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(() => service.create({ allowedDevices: [FIXTURE_DEVICE_ID] })).toThrow(SessionError);
    expect(() => service.create({ allowedDevices: [FIXTURE_DEVICE_ID] })).not.toThrow();
    expect(storage.sessions.findActiveByCode(SessionCodeSchema.parse("BBBBBB"))).toBeDefined();
  });

  it("reports the exhausted code space as a SessionError with its code", () => {
    const taken = Array.from({ length: MAX_CODE_ATTEMPTS }, () => AAAAAA).flat();
    const { service } = buildFixture(createSequenceRandom({ ints: [...AAAAAA, ...taken] }));
    service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(() => service.create({ allowedDevices: [FIXTURE_DEVICE_ID] })).toThrow(
      expect.objectContaining({ code: "CODE_SPACE_EXHAUSTED" }),
    );
  });

  it("reuses the code of an ended session", () => {
    const { storage, service } = buildFixture(
      createSequenceRandom({ ints: [...AAAAAA, ...AAAAAA] }),
    );
    const first = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    storage.sessions.updateStatus(first.sessionId, "ended");
    expect(service.create({ allowedDevices: [FIXTURE_DEVICE_ID] }).sessionCode).toBe("AAAAAA");
  });

  it("does not retry failures other than a taken code", () => {
    const failing: SessionStore = {
      create: (): never => {
        throw new RangeError("disk on fire");
      },
      findActiveByCode: (): undefined => undefined,
      findById: (): undefined => undefined,
    };
    const service = createSessionService({
      sessions: failing,
      eventLog: {
        listBySession: (): readonly never[] => [],
        latestSeq: (): number => 0,
        latestScenarioImport: (): undefined => undefined,
      },
      random: createSequenceRandom(),
      rng: createSeededRng(1),
    });
    expect(() => service.create({ allowedDevices: [FIXTURE_DEVICE_ID] })).toThrow("disk on fire");
  });
});

describe("SessionService.getPublicInfo", () => {
  it("returns the allowed devices and the status for an active code", () => {
    const { service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(service.getPublicInfo(created.sessionCode)).toEqual({
      allowedDevices: [FIXTURE_DEVICE_ID],
      status: "idle",
      lockedDevices: [],
    });
  });

  it("MP-07 lists the allowed models that cannot run the scenario of the session, with what they lack", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: ["monitor-b8", "monitor-l15"] });
    expect(service.getPublicInfo(created.sessionCode).lockedDevices).toEqual([]);

    storage.sessions.setScenario(created.sessionId, ScenarioIdSchema.parse("als-adult"));

    expect(service.getPublicInfo(created.sessionCode).lockedDevices).toEqual([
      {
        deviceId: "monitor-b8",
        missingActions: ["defibrillate", "analysisStarted"],
      },
    ]);
  });

  it("MP-07 lists nothing for a stored scenario that is not a built-in one", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: ["monitor-b8", "monitor-l15"] });
    storage.sessions.setScenario(created.sessionId, ScenarioIdSchema.parse("no-such-scenario"));

    expect(service.getPublicInfo(created.sessionCode).lockedDevices).toEqual([]);
  });

  it("MP-07 lists nothing again once the scenario is dropped", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: ["monitor-b8", "monitor-l15"] });
    storage.sessions.setScenario(created.sessionId, ScenarioIdSchema.parse("als-adult"));
    storage.sessions.setScenario(created.sessionId, null);

    expect(service.getPublicInfo(created.sessionCode).lockedDevices).toEqual([]);
  });

  it("does not reveal the token, the hash or the session id", () => {
    const { service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const text = JSON.stringify(service.getPublicInfo(created.sessionCode));
    expect(text).not.toContain(created.instructorToken);
    expect(text).not.toContain(hashInstructorToken(created.instructorToken));
    expect(text).not.toContain(created.sessionId);
  });

  it("reports an unknown code as SESSION_NOT_FOUND", () => {
    const { service } = buildFixture();
    expect(() => service.getPublicInfo(SessionCodeSchema.parse("ZZZZZZ"))).toThrow(
      expect.objectContaining({ code: "SESSION_NOT_FOUND" }),
    );
  });

  it("reports the code of an ended session as SESSION_NOT_FOUND", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    storage.sessions.updateStatus(created.sessionId, "ended");
    expect(() => service.getPublicInfo(created.sessionCode)).toThrow(SessionError);
  });
});

describe("SessionService.getInfo", () => {
  it("returns the session information for the right token", () => {
    const { service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(service.getInfo(created.sessionId, created.instructorToken)).toEqual({
      sessionId: created.sessionId,
      sessionCode: created.sessionCode,
      status: "idle",
      allowedDevices: [FIXTURE_DEVICE_ID],
    });
  });

  it("still returns the information of an ended session", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    storage.sessions.updateStatus(created.sessionId, "ended");
    expect(service.getInfo(created.sessionId, created.instructorToken).status).toBe("ended");
  });

  it("rejects a wrong token with UNAUTHORIZED", () => {
    const { service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const other = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(() => service.getInfo(created.sessionId, other.instructorToken)).toThrow(
      expect.objectContaining({ code: "UNAUTHORIZED" }),
    );
    expect(() => service.getInfo(created.sessionId, "")).toThrow(SessionError);
  });

  it("rejects a missing token with UNAUTHORIZED", () => {
    const { service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    expect(() => service.getInfo(created.sessionId, undefined)).toThrow(
      expect.objectContaining({ code: "UNAUTHORIZED" }),
    );
  });

  it("answers an unknown session exactly like a wrong token", () => {
    const { service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const unknownId = sessionIdOf("00000000-0000-4000-8000-000000000999");
    const unknown = captureError(() => service.getInfo(unknownId, created.instructorToken));
    const wrong = captureError(() => service.getInfo(created.sessionId, "wrong"));
    const missing = captureError(() => service.getInfo(unknownId, undefined));
    expect(unknown).toBeInstanceOf(SessionError);
    expect(unknown).toEqual(wrong);
    expect(missing).toEqual(wrong);
  });
});

describe("authenticateAnyInstructor (SR-07)", () => {
  it("SR-07 accepts the token of any session that has not ended", () => {
    const { storage, service } = buildFixture();
    const first = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const second = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });

    expect(() => {
      authenticateAnyInstructor(storage.sessions, first.instructorToken);
      authenticateAnyInstructor(storage.sessions, second.instructorToken);
    }).not.toThrow();
  });

  it("SR-07 throws UNAUTHORIZED for no token, a wrong token and the token of an ended session", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    storage.sessions.updateStatus(created.sessionId, "ended");

    for (const token of [undefined, "", "A".repeat(43), created.instructorToken]) {
      expect(() => {
        authenticateAnyInstructor(storage.sessions, token);
      }).toThrow(expect.objectContaining({ code: "UNAUTHORIZED" }));
    }
  });
});

describe("authenticateInstructor", () => {
  it("returns the stored session when the token is right", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const record = authenticateInstructor(
      storage.sessions,
      created.sessionId,
      created.instructorToken,
    );
    expect(record.id).toBe(created.sessionId);
  });

  it("throws UNAUTHORIZED for a wrong token, no token and another session's token", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const other = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    for (const token of [undefined, "", "A".repeat(43), other.instructorToken]) {
      expect(() => authenticateInstructor(storage.sessions, created.sessionId, token)).toThrow(
        expect.objectContaining({ code: "UNAUTHORIZED" }),
      );
    }
  });

  it("throws the same error for a session that does not exist", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const unknown = sessionIdOf("00000000-0000-4000-8000-000000000999");
    expect(() =>
      authenticateInstructor(storage.sessions, unknown, created.instructorToken),
    ).toThrow(SessionError);
  });

  it("still authenticates an ended session, so the caller can answer sessionEnded", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    storage.sessions.updateStatus(created.sessionId, "ended");
    const record = authenticateInstructor(
      storage.sessions,
      created.sessionId,
      created.instructorToken,
    );
    expect(record.status).toBe("ended");
  });
});

describe("session descriptions", () => {
  it("toSessionInfo and toPublicInfo leave out the token hash", () => {
    const { storage, service } = buildFixture();
    const created = service.create({ allowedDevices: [FIXTURE_DEVICE_ID] });
    const record = storage.sessions.findById(created.sessionId);
    expect(record).toBeDefined();
    if (record === undefined) {
      return;
    }
    expect(Object.keys(toSessionInfo(record)).sort()).toEqual([
      "allowedDevices",
      "sessionCode",
      "sessionId",
      "status",
    ]);
    expect(Object.keys(toPublicInfo(record, storage.eventLog)).sort()).toEqual([
      "allowedDevices",
      "lockedDevices",
      "status",
    ]);
  });
});

function captureError(action: () => unknown): unknown {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the error that the action throws.
    return error;
  }
  return undefined;
}
