import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AllowedDevicesSchema,
  SetupProfileIdSchema,
  customSetupProfileId,
  monitorL15FactoryProfile,
} from "@openresus/protocol";
import type { SetupProfileId } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { StorageConflictError, StorageCorruptionError, StorageValidationError } from "./errors.js";
import {
  TEST_START_ISO,
  createTestStorage,
  testSessionCode,
  testSessionId,
} from "./fixtures.test-support.js";
import { SqliteSessionRepository } from "./session-repository.js";
import { SqliteSetupProfileRepository } from "./setup-profile-repository.js";

import type { TestStorage } from "./fixtures.test-support.js";
import type { NewSetupProfile, SetupProfileRecord } from "./setup-profile-repository.js";

const DEVICE = FIXTURE_DEVICE_ID;
const SESSION = testSessionId(1);
const OTHER_SESSION = testSessionId(2);
const FACTORY = SetupProfileIdSchema.parse("factory");

function profileId(index: number): SetupProfileId {
  return customSetupProfileId(`00000010-0000-4000-8000-${String(index).padStart(12, "0")}`);
}

function input(index: number, overrides: Partial<NewSetupProfile> = {}): NewSetupProfile {
  return {
    id: profileId(index),
    sessionId: SESSION,
    deviceId: DEVICE,
    name: `Profile ${String(index)}`,
    baseProfileId: FACTORY,
    profile: monitorL15FactoryProfile,
    ...overrides,
  };
}

describe("SqliteSetupProfileRepository", () => {
  let storage: TestStorage;
  let profiles: SqliteSetupProfileRepository;

  beforeEach(() => {
    storage = createTestStorage();
    profiles = new SqliteSetupProfileRepository(storage);
    const sessions = new SqliteSessionRepository(storage);
    for (const [index, id] of [SESSION, OTHER_SESSION].entries()) {
      sessions.create({
        id,
        code: testSessionCode(index + 1),
        instructorTokenHash: "0".repeat(64),
        seed: 1,
        scenarioId: null,
        allowedDevices: AllowedDevicesSchema.parse([DEVICE]),
      });
    }
  });

  afterEach(() => {
    storage.db.close();
  });

  function stored(index: number, overrides: Partial<SetupProfileRecord> = {}): SetupProfileRecord {
    const created = input(index);
    return {
      id: created.id,
      sessionId: created.sessionId,
      deviceId: created.deviceId,
      name: created.name,
      baseProfileId: created.baseProfileId,
      profile: monitorL15FactoryProfile,
      createdAt: TEST_START_ISO,
      updatedAt: TEST_START_ISO,
      ...overrides,
    };
  }

  it("L15-SET-210 round-trips a custom profile and lists it by model", () => {
    const created = profiles.create(input(1));
    expect(created).toEqual(stored(1));
    expect(profiles.findById(SESSION, profileId(1))).toEqual(created);
    expect(profiles.listByDevice(SESSION, DEVICE)).toEqual([created]);
  });

  it("lists custom profiles of one model by name, ignoring case", () => {
    profiles.create(input(1, { name: "zed" }));
    profiles.create(input(2, { name: "Alpha" }));
    profiles.create(input(3, { name: "beta" }));
    expect(profiles.listByDevice(SESSION, DEVICE).map((entry) => entry.name)).toEqual([
      "Alpha",
      "beta",
      "zed",
    ]);
  });

  it("rejects a duplicate name for the model, ignoring case", () => {
    profiles.create(input(1, { name: "Evening course" }));
    expect(() => profiles.create(input(2, { name: "evening course" }))).toThrow(
      StorageConflictError,
    );
    expect(profiles.listByDevice(SESSION, DEVICE)).toHaveLength(1);
  });

  it("L15-SET-210 hides a custom profile from every other session", () => {
    const created = profiles.create(input(1));

    expect(profiles.listByDevice(OTHER_SESSION, DEVICE)).toEqual([]);
    expect(profiles.findById(OTHER_SESSION, profileId(1))).toBeUndefined();
    expect(profiles.update(OTHER_SESSION, profileId(1), { name: "Taken over" })).toBeUndefined();
    expect(profiles.delete(OTHER_SESSION, profileId(1))).toBe(false);
    expect(profiles.findById(SESSION, profileId(1))).toEqual(created);
  });

  it("allows the same name in two sessions", () => {
    profiles.create(input(1, { name: "Evening course" }));
    profiles.create(input(2, { name: "Evening course", sessionId: OTHER_SESSION }));

    expect(profiles.listByDevice(SESSION, DEVICE)).toHaveLength(1);
    expect(profiles.listByDevice(OTHER_SESSION, DEVICE)).toHaveLength(1);
  });

  it("deletes the custom profiles with their session", () => {
    profiles.create(input(1));
    profiles.create(input(2, { sessionId: OTHER_SESSION }));
    storage.db.prepare("DELETE FROM sessions WHERE id = ?").run(SESSION);

    expect(profiles.findById(SESSION, profileId(1))).toBeUndefined();
    expect(profiles.findById(OTHER_SESSION, profileId(2))).toBeDefined();
  });

  it("a taken id is a conflict and writes nothing", () => {
    profiles.create(input(1));
    expect(() => profiles.create(input(1, { name: "Other" }))).toThrow(StorageConflictError);
    expect(profiles.findById(SESSION, profileId(1))?.name).toBe("Profile 1");
  });

  it("validates profile content with the model schema on write", () => {
    expect(() => profiles.create(input(1, { profile: { not: "a profile" } }))).toThrow(
      StorageValidationError,
    );
    expect(profiles.listByDevice(SESSION, DEVICE)).toEqual([]);
  });

  it("update changes the name and/or values and stamps updated_at", () => {
    profiles.create(input(1));
    storage.clock.advanceBy(1000);
    const renamed = profiles.update(SESSION, profileId(1), { name: "New name" });
    expect(renamed?.name).toBe("New name");
    expect(renamed?.updatedAt).toBe("2026-10-11T16:14:01.000Z");
    expect(renamed?.createdAt).toBe(TEST_START_ISO);
    const elapsed = {
      ...monitorL15FactoryProfile,
      general: { ...monitorL15FactoryProfile.general, clockMode: "elapsed" as const },
    };
    const changed = profiles.update(SESSION, profileId(1), { profile: elapsed });
    expect(changed?.profile).toEqual(elapsed);
    expect(changed?.name).toBe("New name");
  });

  it("update of a taken name is a conflict; unknown id is undefined", () => {
    profiles.create(input(1, { name: "Alpha" }));
    profiles.create(input(2, { name: "Beta" }));
    expect(() => profiles.update(SESSION, profileId(2), { name: "alpha" })).toThrow(
      StorageConflictError,
    );
    expect(profiles.update(SESSION, profileId(9), { name: "Ghost" })).toBeUndefined();
  });

  it("delete removes a custom profile", () => {
    profiles.create(input(1));
    expect(profiles.delete(SESSION, profileId(1))).toBe(true);
    expect(profiles.findById(SESSION, profileId(1))).toBeUndefined();
    expect(profiles.delete(SESSION, profileId(1))).toBe(false);
  });

  it("a corrupt row raises StorageCorruptionError and is logged", () => {
    profiles.create(input(1));
    storage.db
      .prepare("UPDATE setup_profiles SET profile = ? WHERE id = ?")
      .run("{not json", profileId(1));
    expect(() => profiles.findById(SESSION, profileId(1))).toThrow(StorageCorruptionError);
    expect(storage.logger.records).toHaveLength(1);
    expect(storage.logger.records[0]?.context.table).toBe("setup_profiles");
    expect(JSON.stringify(storage.logger.records)).not.toContain("{not json");
  });

  it("a stored profile that no longer matches the model schema is corrupt", () => {
    profiles.create(input(1));
    storage.db
      .prepare("UPDATE setup_profiles SET profile = ? WHERE id = ?")
      .run(JSON.stringify({ broken: true }), profileId(1));
    expect(() => profiles.listByDevice(SESSION, DEVICE)).toThrow(StorageCorruptionError);
    expect(storage.logger.records[0]?.context.table).toBe("setup_profiles");
  });
});
