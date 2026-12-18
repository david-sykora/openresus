import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AllowedDevicesSchema,
  FACTORY_SETUP_PROFILE_ID,
  monitorL15FactoryProfile,
} from "@openresus/protocol";
import type { SetupProfileSnapshot } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { StorageCorruptionError, StorageReferenceError, StorageValidationError } from "./errors.js";
import {
  TEST_START_ISO,
  createTestStorage,
  testDeviceInstanceId,
  testSessionCode,
  testSessionId,
} from "./fixtures.test-support.js";
import { SqliteSessionDeviceRepository } from "./session-device-repository.js";
import { SqliteSessionRepository } from "./session-repository.js";

import type { TestStorage } from "./fixtures.test-support.js";
import type { NewSessionDevice, SessionDeviceRecord } from "./session-device-repository.js";

const FACTORY_SNAPSHOT: SetupProfileSnapshot = {
  profileId: FACTORY_SETUP_PROFILE_ID,
  profile: monitorL15FactoryProfile,
};

function stored(index: number, overrides: Partial<SessionDeviceRecord> = {}): SessionDeviceRecord {
  return { ...device(index), label: null, removedAt: null, ...overrides };
}

function device(index: number, overrides: Partial<NewSessionDevice> = {}): NewSessionDevice {
  return {
    sessionId: testSessionId(1),
    deviceInstanceId: testDeviceInstanceId(index),
    deviceId: FIXTURE_DEVICE_ID,
    setupProfile: null,
    connected: false,
    ...overrides,
  };
}

describe("SqliteSessionDeviceRepository", () => {
  let storage: TestStorage;
  let devices: SqliteSessionDeviceRepository;

  function createSession(index: number): void {
    new SqliteSessionRepository(storage).create({
      id: testSessionId(index),
      code: testSessionCode(index),
      instructorTokenHash: "hash",
      seed: 1,
      scenarioId: null,
      allowedDevices: AllowedDevicesSchema.parse([FIXTURE_DEVICE_ID]),
    });
  }

  beforeEach(() => {
    storage = createTestStorage();
    devices = new SqliteSessionDeviceRepository(storage);
    createSession(1);
  });

  afterEach(() => {
    storage.db.close();
  });

  describe("upsert", () => {
    it("adds a device and returns it", () => {
      const added = devices.upsert(device(1, { connected: true }));
      expect(added).toEqual(stored(1, { connected: true }));
      expect(devices.listBySession(testSessionId(1))).toEqual([added]);
    });

    it("replaces model, setup profile and connection state of a known device", () => {
      devices.upsert(device(1));
      const replaced = devices.upsert(
        device(1, { setupProfile: FACTORY_SNAPSHOT, connected: true }),
      );
      expect(replaced.setupProfile).toEqual(FACTORY_SNAPSHOT);
      expect(replaced.connected).toBe(true);
      expect(devices.listBySession(testSessionId(1))).toEqual([replaced]);
    });

    it("keeps the position of a device that is upserted again", () => {
      devices.upsert(device(1));
      devices.upsert(device(2));
      devices.upsert(device(1, { connected: true }));
      const order = devices.listBySession(testSessionId(1)).map((entry) => entry.deviceInstanceId);
      expect(order).toEqual([testDeviceInstanceId(1), testDeviceInstanceId(2)]);
    });

    it("round-trips a missing setup profile and a snapshot", () => {
      devices.upsert(device(1, { setupProfile: null }));
      devices.upsert(device(2, { setupProfile: FACTORY_SNAPSHOT }));
      const stored = devices.listBySession(testSessionId(1)).map((entry) => entry.setupProfile);
      expect(stored).toEqual([null, FACTORY_SNAPSHOT]);
    });

    it("lets the same device instance id exist in two sessions", () => {
      createSession(2);
      devices.upsert(device(1));
      devices.upsert(device(1, { sessionId: testSessionId(2), connected: true }));
      expect(devices.listBySession(testSessionId(1))[0]?.connected).toBe(false);
      expect(devices.listBySession(testSessionId(2))[0]?.connected).toBe(true);
    });

    it("reports an unknown session as StorageReferenceError", () => {
      expect(() => devices.upsert(device(1, { sessionId: testSessionId(9) }))).toThrow(
        StorageReferenceError,
      );
    });

    it("rejects a device model that does not exist and writes nothing", () => {
      // @ts-expect-error -- "toaster" is not a DeviceId; checks the runtime guard
      expect(() => devices.upsert(device(1, { deviceId: "toaster" }))).toThrow(
        StorageValidationError,
      );
      expect(devices.listBySession(testSessionId(1))).toEqual([]);
    });

    it("rejects ids that are not UUIDs and unknown fields", () => {
      // @ts-expect-error -- a plain string is not a DeviceInstanceId; checks the runtime guard
      expect(() => devices.upsert(device(1, { deviceInstanceId: "device-1" }))).toThrow(
        StorageValidationError,
      );
      const withExtra = { ...device(1), extra: true };
      expect(() => devices.upsert(withExtra)).toThrow(StorageValidationError);
    });

    it("rejects a setup profile that is not a snapshot", () => {
      expect(() =>
        // @ts-expect-error -- a bare object is not a snapshot; checks the runtime guard
        devices.upsert(device(1, { setupProfile: { language: "cs", volume: 3 } })),
      ).toThrow(StorageValidationError);
    });
  });

  describe("setConnected", () => {
    it("switches the connection state both ways and returns true", () => {
      devices.upsert(device(1));
      expect(devices.setConnected(testSessionId(1), testDeviceInstanceId(1), true)).toBe(true);
      expect(devices.listBySession(testSessionId(1))[0]?.connected).toBe(true);
      expect(devices.setConnected(testSessionId(1), testDeviceInstanceId(1), false)).toBe(true);
      expect(devices.listBySession(testSessionId(1))[0]?.connected).toBe(false);
    });

    it("changes only the named device", () => {
      devices.upsert(device(1));
      devices.upsert(device(2));
      devices.setConnected(testSessionId(1), testDeviceInstanceId(2), true);
      const states = devices.listBySession(testSessionId(1)).map((entry) => entry.connected);
      expect(states).toEqual([false, true]);
    });

    it("returns false for an unknown device or session", () => {
      devices.upsert(device(1));
      expect(devices.setConnected(testSessionId(1), testDeviceInstanceId(9), true)).toBe(false);
      expect(devices.setConnected(testSessionId(9), testDeviceInstanceId(1), true)).toBe(false);
    });
  });

  describe("listBySession", () => {
    it("lists the devices of one session in the order they were added", () => {
      createSession(2);
      devices.upsert(device(3));
      devices.upsert(device(1));
      devices.upsert(device(2, { sessionId: testSessionId(2) }));
      const ids = devices.listBySession(testSessionId(1)).map((entry) => entry.deviceInstanceId);
      expect(ids).toEqual([testDeviceInstanceId(3), testDeviceInstanceId(1)]);
    });

    it("is empty for a session without devices and for an unknown session", () => {
      expect(devices.listBySession(testSessionId(1))).toEqual([]);
      expect(devices.listBySession(testSessionId(9))).toEqual([]);
    });

    it("devices disappear with their session", () => {
      devices.upsert(device(1));
      storage.db.prepare("DELETE FROM sessions WHERE id = ?").run(testSessionId(1));
      expect(devices.listBySession(testSessionId(1))).toEqual([]);
    });
  });

  describe("labels and removal", () => {
    it("a new device has no label and is not removed", () => {
      const added = devices.upsert(device(1));
      expect(added.label).toBeNull();
      expect(added.removedAt).toBeNull();
    });

    it("setLabel stores the label and returns the device", () => {
      devices.upsert(device(1));
      const labelled = devices.setLabel(testSessionId(1), testDeviceInstanceId(1), "Bed 2");
      expect(labelled).toEqual(stored(1, { label: "Bed 2" }));
      expect(devices.listBySession(testSessionId(1))[0]?.label).toBe("Bed 2");
    });

    it("setLabel changes only the named device", () => {
      devices.upsert(device(1));
      devices.upsert(device(2));
      devices.setLabel(testSessionId(1), testDeviceInstanceId(2), "B");
      const labels = devices.listBySession(testSessionId(1)).map((entry) => entry.label);
      expect(labels).toEqual([null, "B"]);
    });

    it("upsert of a known device keeps its label", () => {
      devices.upsert(device(1));
      devices.setLabel(testSessionId(1), testDeviceInstanceId(1), "Bed 2");
      const again = devices.upsert(device(1, { connected: true }));
      expect(again.label).toBe("Bed 2");
    });

    it.each([
      ["", "empty"],
      ["x".repeat(41), "41 characters"],
    ])("setLabel rejects a label that is %j (%s)", (label) => {
      devices.upsert(device(1));
      expect(() => devices.setLabel(testSessionId(1), testDeviceInstanceId(1), label)).toThrow(
        StorageValidationError,
      );
    });

    it("setLabel accepts a label of 1 and of 40 characters", () => {
      devices.upsert(device(1));
      expect(devices.setLabel(testSessionId(1), testDeviceInstanceId(1), "a")?.label).toBe("a");
      const longest = "x".repeat(40);
      expect(devices.setLabel(testSessionId(1), testDeviceInstanceId(1), longest)?.label).toBe(
        longest,
      );
    });

    it("setLabel returns undefined for an unknown device", () => {
      expect(devices.setLabel(testSessionId(1), testDeviceInstanceId(9), "x")).toBeUndefined();
    });

    it("markRemoved removes the device from the list, stamps it and disconnects it", () => {
      devices.upsert(device(1, { connected: true }));
      devices.upsert(device(2));
      expect(devices.markRemoved(testSessionId(1), testDeviceInstanceId(1))).toBe(true);
      expect(
        devices.listBySession(testSessionId(1)).map((entry) => entry.deviceInstanceId),
      ).toEqual([testDeviceInstanceId(2)]);
      const removed = devices.findByInstance(testSessionId(1), testDeviceInstanceId(1));
      expect(removed?.removedAt).toBe(TEST_START_ISO);
      expect(removed?.connected).toBe(false);
    });

    it("markRemoved is true once: the second removal and an unknown device give false", () => {
      devices.upsert(device(1));
      expect(devices.markRemoved(testSessionId(1), testDeviceInstanceId(1))).toBe(true);
      expect(devices.markRemoved(testSessionId(1), testDeviceInstanceId(1))).toBe(false);
      expect(devices.markRemoved(testSessionId(1), testDeviceInstanceId(9))).toBe(false);
    });

    it("setLabel refuses a removed device and keeps its removal", () => {
      devices.upsert(device(1));
      devices.markRemoved(testSessionId(1), testDeviceInstanceId(1));
      expect(devices.setLabel(testSessionId(1), testDeviceInstanceId(1), "x")).toBeUndefined();
      expect(devices.findByInstance(testSessionId(1), testDeviceInstanceId(1))?.label).toBeNull();
    });

    it("upsert of a removed device does not bring it back", () => {
      devices.upsert(device(1));
      devices.markRemoved(testSessionId(1), testDeviceInstanceId(1));
      const again = devices.upsert(device(1, { connected: true }));
      expect(again.removedAt).toBe(TEST_START_ISO);
      expect(devices.listBySession(testSessionId(1))).toEqual([]);
    });

    it("findByInstance is undefined for an unknown device and session", () => {
      expect(devices.findByInstance(testSessionId(1), testDeviceInstanceId(1))).toBeUndefined();
      expect(devices.findByInstance(testSessionId(9), testDeviceInstanceId(1))).toBeUndefined();
    });

    it("findByInstance finds a device of the session that is not removed", () => {
      devices.upsert(device(1));
      expect(devices.findByInstance(testSessionId(1), testDeviceInstanceId(1))).toEqual(stored(1));
    });

    it("setSetupProfile stores a snapshot on a device that is part of the session", () => {
      devices.upsert(device(1));
      expect(
        devices.setSetupProfile(testSessionId(1), testDeviceInstanceId(1), FACTORY_SNAPSHOT),
      ).toEqual(stored(1, { setupProfile: FACTORY_SNAPSHOT }));
      expect(devices.listBySession(testSessionId(1))[0]?.setupProfile).toEqual(FACTORY_SNAPSHOT);
    });

    it("setSetupProfile returns undefined for an unknown or removed device", () => {
      expect(
        devices.setSetupProfile(testSessionId(1), testDeviceInstanceId(1), FACTORY_SNAPSHOT),
      ).toBeUndefined();
      devices.upsert(device(1));
      devices.markRemoved(testSessionId(1), testDeviceInstanceId(1));
      expect(
        devices.setSetupProfile(testSessionId(1), testDeviceInstanceId(1), FACTORY_SNAPSHOT),
      ).toBeUndefined();
    });
  });

  describe("corrupt rows", () => {
    function corrupt(column: string, value: string | number): void {
      devices.upsert(device(1));
      storage.db.exec("PRAGMA ignore_check_constraints = ON");
      storage.db
        .prepare(`UPDATE session_devices SET ${column} = ? WHERE device_instance_id = ?`)
        .run(value, testDeviceInstanceId(1));
      storage.db.exec("PRAGMA ignore_check_constraints = OFF");
    }

    const cases: readonly (readonly [string, string | number])[] = [
      ["setup_profile", "{not json"],
      ["setup_profile", '{"x":1}'],
      ["device_id", "toaster"],
      ["device_instance_id", "not-a-uuid"],
      ["connected", 2],
    ];

    for (const [column, value] of cases) {
      it(`listBySession raises StorageCorruptionError for ${column} = ${JSON.stringify(value)} and logs it`, () => {
        corrupt(column, value);
        expect(() => devices.listBySession(testSessionId(1))).toThrow(StorageCorruptionError);
        expect(storage.logger.records).toHaveLength(1);
        expect(storage.logger.records[0]?.context.table).toBe("session_devices");
      });
    }
  });
});
