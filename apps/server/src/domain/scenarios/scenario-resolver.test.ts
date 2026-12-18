import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import {
  AllowedDevicesSchema,
  ImportedDefinitionSchema,
  ScenarioIdSchema,
  SessionTimeMsSchema,
} from "@openresus/protocol";
import type { ScenarioImportedPayload, SessionId } from "@openresus/protocol";
import { BUILTIN_SCENARIOS } from "@openresus/scenario-engine";

import { FIXTURE_DEVICE_ID } from "../../fixture-device-id.test-support.js";
import { openMemoryStorage } from "../../http/fixtures.test-support.js";
import { testSessionCode, testSessionId } from "../../storage/fixtures.test-support.js";
import { resolveScenario } from "./scenario-resolver.js";

import type { Storage } from "../../storage/index.js";

const OPEN: Storage[] = [];

afterEach(() => {
  for (const storage of OPEN.splice(0)) {
    storage.close();
  }
});

const BUILTIN_ID = BUILTIN_SCENARIOS[0]?.id ?? "";
const IMPORT_ID = "import-1a2b3c4d";

/** A database with one session. */
interface Fixture {
  readonly storage: Storage;
  readonly sessionId: SessionId;
}

function setup(): Fixture {
  const storage = openMemoryStorage(createFakeClock(0));
  OPEN.push(storage);
  const session = storage.sessions.create({
    id: testSessionId(1),
    code: testSessionCode(1),
    instructorTokenHash: "hash",
    seed: 1,
    scenarioId: null,
    allowedDevices: AllowedDevicesSchema.parse([FIXTURE_DEVICE_ID]),
  });
  return { storage, sessionId: session.id };
}

function importedPayload(definition: unknown): ScenarioImportedPayload {
  return {
    scenarioId: ScenarioIdSchema.parse(IMPORT_ID),
    fileName: "a.yaml",
    sha256: "a".repeat(64),
    languages: ["cs"],
    warnings: [],
    definition: ImportedDefinitionSchema.parse(JSON.parse(JSON.stringify(definition))),
  };
}

function importWith(storage: Storage, sessionId: SessionId, definition: unknown): void {
  storage.eventLog.append(sessionId, {
    sessionTimeMs: SessionTimeMsSchema.parse(0),
    source: "instructor",
    type: "scenarioImported",
    payload: importedPayload(definition),
  });
}

describe("resolveScenario (SI-09)", () => {
  it("SI-09 finds a built-in scenario by its id, in any session", () => {
    const { storage, sessionId } = setup();

    expect(resolveScenario(storage.eventLog, sessionId, BUILTIN_ID)?.id).toBe(BUILTIN_ID);
  });

  it("SI-09 finds the definition of an import of the session and freezes it", () => {
    const { storage, sessionId } = setup();
    importWith(storage, sessionId, { ...BUILTIN_SCENARIOS[0], id: IMPORT_ID });

    const found = resolveScenario(storage.eventLog, sessionId, IMPORT_ID);

    expect(found?.id).toBe(IMPORT_ID);
    expect(Object.isFrozen(found)).toBe(true);
  });

  it("SI-09 takes the newest import of an id", () => {
    const { storage, sessionId } = setup();
    importWith(storage, sessionId, { ...BUILTIN_SCENARIOS[0], id: IMPORT_ID, version: 1 });
    importWith(storage, sessionId, { ...BUILTIN_SCENARIOS[0], id: IMPORT_ID, version: 2 });

    expect(resolveScenario(storage.eventLog, sessionId, IMPORT_ID)?.version).toBe(2);
  });

  it("SI-09 does not find an id the session never imported", () => {
    const { storage, sessionId } = setup();

    expect(resolveScenario(storage.eventLog, sessionId, IMPORT_ID)).toBeUndefined();
    expect(resolveScenario(storage.eventLog, sessionId, "no-such-scenario")).toBeUndefined();
  });

  it("SI-09 does not find a stored definition that is no valid scenario file, or has another id", () => {
    const { storage, sessionId } = setup();
    importWith(storage, sessionId, {});
    expect(resolveScenario(storage.eventLog, sessionId, IMPORT_ID)).toBeUndefined();

    importWith(storage, sessionId, { ...BUILTIN_SCENARIOS[0], id: "import-ffffffff" });
    expect(resolveScenario(storage.eventLog, sessionId, IMPORT_ID)).toBeUndefined();
  });
});
