import { describe, expect, it } from "vitest";

import { CLIENT_ID_STORAGE_KEY, generateClientUuid, loadClientId } from "./client-id.js";
import { TEST_CLIENT_ID } from "./fixtures.test-support.js";

import type { ClientIdStorage, UuidSource } from "./client-id.js";

const GENERATED = "423e4567-e89b-42d3-a456-426614174004";

interface MemoryStorage extends ClientIdStorage {
  readonly values: Map<string, string>;
}

function memoryStorage(initial?: string): MemoryStorage {
  const values = new Map<string, string>();
  if (initial !== undefined) {
    values.set(CLIENT_ID_STORAGE_KEY, initial);
  }
  return {
    values,
    getItem: (key): string | null => values.get(key) ?? null,
    setItem: (key, value): void => {
      values.set(key, value);
    },
  };
}

describe("client id", () => {
  it("creates and stores an ID when the tab has none", () => {
    const storage = memoryStorage();
    expect(loadClientId(storage, () => GENERATED)).toBe(GENERATED);
    expect(storage.values.get(CLIENT_ID_STORAGE_KEY)).toBe(GENERATED);
  });

  it("reuses the stored ID, so a reload keeps the device instance", () => {
    const storage = memoryStorage(TEST_CLIENT_ID);
    expect(loadClientId(storage, () => GENERATED)).toBe(TEST_CLIENT_ID);
  });

  it("replaces a stored value that is not a UUID", () => {
    const storage = memoryStorage("not-a-uuid");
    expect(loadClientId(storage, () => GENERATED)).toBe(GENERATED);
    expect(storage.values.get(CLIENT_ID_STORAGE_KEY)).toBe(GENERATED);
  });
});

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

function fakeBytes(bytes: readonly number[]): UuidSource {
  return {
    getRandomValues: (target): Uint8Array<ArrayBuffer> => {
      target.set(bytes);
      return target;
    },
  };
}

describe("client id generator", () => {
  it("uses randomUUID when the context has it", () => {
    const source: UuidSource = {
      randomUUID: () => GENERATED,
      getRandomValues: () => {
        throw new Error("getRandomValues must not be called");
      },
    };

    expect(generateClientUuid(source)).toBe(GENERATED);
  });

  it("builds a version 4 UUID from random bytes when randomUUID is missing", () => {
    const uuid = generateClientUuid(
      fakeBytes([
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee,
        0xff,
      ]),
    );

    expect(uuid).toBe("00112233-4455-4677-8899-aabbccddeeff");
    expect(uuid).toMatch(UUID_V4);
  });

  it("sets the version and variant bits whatever the random bytes are", () => {
    const zeros = generateClientUuid(fakeBytes(Array.from({ length: 16 }, () => 0x00)));
    const ones = generateClientUuid(fakeBytes(Array.from({ length: 16 }, () => 0xff)));

    expect(zeros).toBe("00000000-0000-4000-8000-000000000000");
    expect(ones).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(zeros).toMatch(UUID_V4);
    expect(ones).toMatch(UUID_V4);
  });

  it("gives a client ID the schema accepts when randomUUID is missing", () => {
    const storage = memoryStorage();

    const id = loadClientId(storage, () =>
      generateClientUuid(fakeBytes([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])),
    );

    expect(id).toMatch(UUID_V4);
    expect(storage.values.get(CLIENT_ID_STORAGE_KEY)).toBe(id);
  });
});
