import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  ApiErrorSchema,
  CreateSessionResponseSchema,
  EventHistoryResponseSchema,
  MAX_SCENARIO_IMPORT_BYTES,
  SCENARIO_IMPORT_BODY_LIMIT_BYTES,
  ScenarioImportAnswerSchema,
  STORED_IMPORT_FILE_NAME_LENGTH,
} from "@openresus/protocol";
import type {
  CreateSessionResponse,
  EventLogEntry,
  ScenarioImportAnswer,
  ScenarioImportImportedAnswer,
  ScenarioImportInvalidAnswer,
} from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";
import { RATE_LIMIT_WINDOW_MS, SCENARIO_IMPORT_LIMIT } from "./rate-limit.js";
import {
  changedSource,
  importFile,
  importedScenarios,
  phasesOf,
  postImport,
} from "./scenario-import.test-support.js";

import type { TestServer } from "./fixtures.test-support.js";

const OPEN: TestServer[] = [];

afterEach(async () => {
  for (const server of OPEN.splice(0)) {
    await server.close();
  }
});

function exampleSource(name: string): string {
  return readFileSync(
    new URL(`../../../../docs/scenarios/examples/${name}`, import.meta.url),
    "utf8",
  );
}

const PresetPhasesSchema = z.array(
  z.looseObject({
    title: z.looseObject({ cs: z.string() }),
    transitions: z.array(z.looseObject({ source: z.string() })),
  }),
);

const MINIMAL = exampleSource("import-minimal.yaml");
const PRESETS = exampleSource("import-presets.yaml");

interface Started {
  readonly server: TestServer;
  readonly session: CreateSessionResponse;
}

async function createSession(server: TestServer): Promise<CreateSessionResponse> {
  const response = await server.app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
    headers: { "content-type": "application/json" },
  });
  return CreateSessionResponseSchema.parse(JSON.parse(response.body));
}

async function start(): Promise<Started> {
  const server = createTestServer();
  OPEN.push(server);
  return { server, session: await createSession(server) };
}

function invalid(answer: ScenarioImportAnswer): ScenarioImportInvalidAnswer {
  if (answer.status !== "invalid") {
    throw new Error(`the file was imported: ${JSON.stringify(answer)}`);
  }
  return answer;
}

function imported(answer: ScenarioImportAnswer): ScenarioImportImportedAnswer {
  if (answer.status !== "imported") {
    throw new Error(`the file was not imported: ${JSON.stringify(answer)}`);
  }
  return answer;
}

function errorOf(body: string): ReturnType<typeof ApiErrorSchema.parse> {
  return ApiErrorSchema.parse(JSON.parse(body));
}

function storedImports(started: Started): number {
  return started.server.storage.eventLog.scenarioImports(started.session.sessionId).length;
}

describe("SI-01 POST /api/sessions/:id/scenario-import", () => {
  it("SI-01 answers a missing or wrong instructor token with 401 unauthorized", async () => {
    const { server, session } = await start();
    const body = { fileName: "a.yaml", source: MINIMAL };

    for (const token of [null, "wrong-token", "A".repeat(43)]) {
      const response = await postImport(server, session, body, token);

      expect(response.statusCode).toBe(401);
      expect(errorOf(response.body).error).toBe("unauthorized");
    }
  });

  it("SI-01 answers the token of another session with 401", async () => {
    const { server, session } = await start();
    const other = await createSession(server);

    const response = await postImport(
      server,
      session,
      { fileName: "a", source: MINIMAL },
      other.instructorToken,
    );

    expect(response.statusCode).toBe(401);
  });

  it("SI-01 answers an unknown session with 404 notFound", async () => {
    const { server, session } = await start();

    const response = await postImport(
      server,
      {
        ...session,
        sessionId: CreateSessionResponseSchema.shape.sessionId.parse(
          "00000000-0000-4000-8000-00000000dead",
        ),
      },
      { fileName: "a", source: MINIMAL },
    );

    expect(response.statusCode).toBe(404);
    expect(errorOf(response.body).error).toBe("notFound");
  });

  it("SI-01 answers an ended session with 409 sessionEnded and stores nothing", async () => {
    const started = await start();
    started.server.storage.sessions.updateStatus(started.session.sessionId, "ended");

    const response = await postImport(started.server, started.session, {
      fileName: "a.yaml",
      source: MINIMAL,
    });

    expect(response.statusCode).toBe(409);
    expect(errorOf(response.body).error).toBe("sessionEnded");
    expect(storedImports(started)).toBe(0);
  });

  it.each([
    ["an unknown field", { fileName: "a.yaml", source: "x", extra: 1 }],
    ["no file name", { source: "x" }],
    ["an empty file name", { fileName: "", source: "x" }],
    ["a file name of 256 characters", { fileName: "a".repeat(256), source: "x" }],
    ["no text", { fileName: "a.yaml" }],
    ["a text that is not a string", { fileName: "a.yaml", source: 12 }],
    [
      "a text of more than 256 Ki characters",
      { fileName: "a", source: "a".repeat(MAX_SCENARIO_IMPORT_BYTES + 1) },
    ],
  ])("SI-01 answers %s with 400 invalidPayload", async (_name, body) => {
    const { server, session } = await start();

    const response = await postImport(server, session, body);

    expect(response.statusCode).toBe(400);
    expect(errorOf(response.body).error).toBe("invalidPayload");
  });

  it("SI-01 counts the limit of the text in UTF-8 bytes: 131 073 two-byte characters are refused, 131 072 are read", async () => {
    const { server, session } = await start();

    const tooLarge = await postImport(server, session, {
      fileName: "a.yaml",
      source: "ě".repeat(MAX_SCENARIO_IMPORT_BYTES / 2 + 1),
    });
    const fits = await postImport(server, session, {
      fileName: "a.yaml",
      source: "# ".concat("ě".repeat(MAX_SCENARIO_IMPORT_BYTES / 2 - 2)),
    });

    expect(tooLarge.statusCode).toBe(400);
    expect(errorOf(tooLarge.body).error).toBe("invalidPayload");
    expect(fits.statusCode).toBe(200);
    expect(JSON.parse(fits.body)).toMatchObject({ status: "invalid" });
  });

  it("SI-01 has its own body limit of 384 KiB: more is 413, below it the default limit of 64 KiB does not apply", async () => {
    const { server, session } = await start();

    const large = await postImport(server, session, {
      fileName: "a.yaml",
      source: `# ${"a".repeat(100_000)}\n${MINIMAL}`,
    });
    const huge = await postImport(server, session, {
      fileName: "a.yaml",
      source: "a".repeat(SCENARIO_IMPORT_BODY_LIMIT_BYTES),
    });

    expect(large.statusCode).toBe(200);
    expect(imported(ScenarioImportAnswerSchema.parse(JSON.parse(large.body))).status).toBe(
      "imported",
    );
    expect(huge.statusCode).toBe(413);
  });

  it("SI-01 the body limit of the other routes stays 64 KiB", async () => {
    const { server, session } = await start();

    const response = await server.app.inject({
      method: "POST",
      url: `/api/sessions/${session.sessionId}/setup-profiles`,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.instructorToken}`,
      },
      payload: JSON.stringify({ name: "x".repeat(70_000) }),
    });

    expect(response.statusCode).toBe(413);
  });

  it("SI-01 allows 10 requests per minute and IP address and the 11th is 429 rateLimited until the window is over", async () => {
    const { server, session } = await start();
    const body = { fileName: "a.yaml", source: "x" };

    for (let count = 0; count < SCENARIO_IMPORT_LIMIT; count += 1) {
      expect((await postImport(server, session, body)).statusCode).toBe(200);
    }
    const limited = await postImport(server, session, body);
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS);
    const again = await postImport(server, session, body);

    expect(limited.statusCode).toBe(429);
    expect(errorOf(limited.body).error).toBe("rateLimited");
    expect(again.statusCode).toBe(200);
  });

  it("SI-01 the file name is stored without a path and cut to 120 characters", async () => {
    const { server, session } = await start();

    const withPath = imported(
      await importFile(server, session, MINIMAL, "C:\\Users\\me\\scenarios\\moje.yaml"),
    );
    const long = imported(
      await importFile(
        server,
        session,
        changedSource(MINIMAL, (file) => ({ ...file, version: 2 })),
        `${"n".repeat(200)}.yaml`,
      ),
    );

    expect(withPath.fileName).toBe("moje.yaml");
    expect(long.fileName).toBe("n".repeat(STORED_IMPORT_FILE_NAME_LENGTH));
  });
});

describe("SI-02 the YAML is read safely", () => {
  async function problemsOf(source: string): Promise<ReturnType<typeof invalid>> {
    const { server, session } = await start();
    return invalid(await importFile(server, session, source));
  }

  it("SI-02 a YAML error is a problem with code yaml, a 1-based line and column and no path", async () => {
    const answer = await problemsOf("schemaVersion: 1\nphases: [1,\n  2\nid: x\n");

    expect(answer.problems).toHaveLength(1);
    expect(answer.problems[0]).toMatchObject({ code: "yaml", path: "" });
    expect(answer.problems[0]?.line).toBeGreaterThanOrEqual(1);
    expect(answer.problems[0]?.column).toBeGreaterThanOrEqual(1);
    expect(answer.more).toBe(0);
  });

  it("SI-02 a duplicate key is refused at the line of the second key", async () => {
    const answer = await problemsOf("a: 1\nb: 2\nb: 3\n");

    expect(answer.problems[0]).toMatchObject({
      code: "yaml",
      params: { yamlCode: "DUPLICATE_KEY" },
      line: 3,
      column: 1,
    });
  });

  it("SI-02 a custom tag is refused", async () => {
    const answer = await problemsOf(`!!python/object/apply:os.system [x]\n`);
    const tagged = await problemsOf(MINIMAL.replace("version: 1", "version: !custom 1"));

    expect(answer.problems[0]).toMatchObject({ code: "yaml" });
    expect(tagged.problems[0]).toMatchObject({
      code: "yaml",
      params: { yamlCode: "TAG_RESOLVE_FAILED" },
    });
  });

  it("SI-02 an alias bomb is refused at its first alias and does not run out of memory", async () => {
    const levels = Array.from({ length: 12 }, (_value, index) => {
      const name = String.fromCharCode(98 + index);
      const previous = String.fromCharCode(97 + index);
      return `${name}: &${name} [${Array.from({ length: 10 }, () => `*${previous}`).join(", ")}]`;
    });
    const bomb = ["a: &a [x, x, x, x, x, x, x, x, x, x]", ...levels].join("\n");

    const answer = await problemsOf(bomb);

    expect(answer.problems).toEqual([
      { code: "yaml", path: "", params: { yamlCode: "ALIAS_NOT_ALLOWED" }, line: 2, column: 8 },
    ]);
  });

  it("SI-02 a text nested so deeply that the parser fails is a problem, not an error of the server", async () => {
    const answer = await problemsOf("[".repeat(60_000));

    expect(answer.problems[0]).toMatchObject({ code: "yaml" });
  });

  it("SI-02 a file of two documents is refused, at the second one", async () => {
    const answer = await problemsOf(`${MINIMAL}\n---\n${MINIMAL}`);

    expect(answer.problems).toEqual([
      expect.objectContaining({ code: "yaml", params: { yamlCode: "MULTIPLE_DOCUMENTS" } }),
    ]);
    expect(answer.problems[0]?.line).toBeGreaterThan(20);
  });

  it.each([
    ["an empty file", "", "EMPTY_DOCUMENT"],
    ["only a comment", "# nothing\n", "EMPTY_DOCUMENT"],
    ["a list at the root", "- a\n- b\n", "ROOT_NOT_MAP"],
    ["a text at the root", "just text\n", "ROOT_NOT_MAP"],
  ])("SI-02 %s is a problem of the document", async (_name, source, yamlCode) => {
    const answer = await problemsOf(source);

    expect(answer.problems[0]).toMatchObject({ code: "yaml", params: { yamlCode } });
  });

  it("SI-02 stores nothing and does not select anything for a YAML problem", async () => {
    const started = await start();

    await importFile(started.server, started.session, "a: [1,\n");

    expect(storedImports(started)).toBe(0);
    expect(
      started.server.storage.sessions.findById(started.session.sessionId)?.scenarioId,
    ).toBeNull();
  });
});

describe("SI-03 and SI-04 the file is validated like a built-in scenario", () => {
  it("SI-03 a file in Czech only is imported and reports cs; the stored English text is the Czech one", async () => {
    const started = await start();

    const answer = imported(await importFile(started.server, started.session, MINIMAL));

    expect(answer.languages).toEqual(["cs"]);
    const [entry] = started.server.storage.eventLog.scenarioImports(started.session.sessionId);
    expect(entry?.type === "scenarioImported" && entry.payload.definition["title"]).toEqual({
      en: "Ukázkový scénář",
      cs: "Ukázkový scénář",
    });
  });

  it("SI-03 a file in Ukrainian only and a mixed file are imported, the languages are in TEXT_LOCALES order", async () => {
    const { server, session } = await start();
    const ukrainian = MINIMAL.replace(
      'title: { cs: "Ukázkový scénář" }',
      'title: { uk: "Приклад" }',
    );
    const mixed = MINIMAL.replace(
      'title: { cs: "Ukázkový scénář" }',
      'title: { uk: "Приклад", en: Example }',
    );

    expect(imported(await importFile(server, session, ukrainian)).languages).toEqual(["cs", "uk"]);
    expect(imported(await importFile(server, session, mixed)).languages).toEqual([
      "en",
      "cs",
      "uk",
    ]);
  });

  it("SI-03 a text with no language at all is a schema problem at the path of the text", async () => {
    const { server, session } = await start();

    const answer = invalid(
      await importFile(
        server,
        session,
        MINIMAL.replace('title: { cs: "Ukázkový scénář" }', "title: {}"),
      ),
    );

    expect(answer.problems).toEqual([
      { code: "schema", path: "title", params: { zodCode: "custom" } },
    ]);
  });

  it("SI-04 validator errors are answered with their code, path and params as the validator returns them", async () => {
    const { server, session } = await start();

    const answer = invalid(
      await importFile(
        server,
        session,
        MINIMAL.replace("rhythmId: sinus", "rhythmId: no-such-rhythm"),
      ),
    );

    expect(answer.problems).toEqual([
      {
        code: "unknownRhythm",
        path: "phases.0.patient.rhythmId",
        params: { rhythmId: "no-such-rhythm" },
      },
    ]);
  });

  it("SI-04 an unknown vital of a patient condition is an error: the vital names come from the patient model", async () => {
    const { server, session } = await start();
    const source = changedSource(PRESETS, (file) => {
      const [first, ...rest] = phasesOf(file);
      const patientTransition = {
        source: "patient",
        to: "tachycardia",
        label: { cs: "x" },
        condition: { vital: "no-such-vital", below: 1, forMs: 0 },
      };
      return { ...file, phases: [{ ...first, transitions: [patientTransition] }, ...rest] };
    });

    const answer = invalid(await importFile(server, session, source));

    expect(answer.problems.map((problem) => problem.code)).toEqual(["unknownVital"]);
  });

  it("SI-04 lists at most 20 problems and counts the rest in more", async () => {
    const { server, session } = await start();
    const source = changedSource(PRESETS, (file) => ({
      ...file,
      keyTasks: ["a", "b", "c"],
      phases: Array.from({ length: 20 }, (_value, index) => ({
        id: `phase-${String(index + 1)}`,
        title: { cs: "Fáze" },
        description: { cs: "Popis" },
        patient: { rhythmId: "no-such-rhythm" },
        tasks: [],
        transitions: [],
      })),
    }));

    const answer = invalid(await importFile(server, session, source));

    expect(answer.problems).toHaveLength(20);
    expect(answer.more).toBe(3);
    expect(answer.problems.every((problem) => problem.code === "unknownRhythm")).toBe(true);
  });

  it("SI-04 an unknown key task is reported with its code and path", async () => {
    const { server, session } = await start();
    const source = changedSource(MINIMAL, (file) => ({ ...file, keyTasks: ["x".repeat(60)] }));

    const answer = invalid(await importFile(server, session, source));

    expect(answer.problems[0]).toMatchObject({ code: "unknownKeyTask", path: "keyTasks.0" });
  });
});

describe("SI-05 SI-06 the answer and the id", () => {
  it("SI-05 a valid file is 200 imported with the id, the name, the languages and the warnings", async () => {
    const { server, session } = await start();

    const response = await postImport(server, session, { fileName: "moje.yaml", source: MINIMAL });

    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const answer = imported(ScenarioImportAnswerSchema.parse(JSON.parse(response.body)));
    expect(answer.scenarioId).toMatch(/^import-[0-9a-f]{8}$/u);
    expect({ ...answer, scenarioId: "" }).toEqual({
      status: "imported",
      scenarioId: "",
      fileName: "moje.yaml",
      languages: ["cs"],
      warnings: [],
    });
  });

  it("SI-05 the warnings are those of the validator without deteriorationWithoutRecovery", async () => {
    const { server, session } = await start();
    const source = changedSource(PRESETS, (file) => {
      const [first, second, third, last] = phasesOf(file);
      const toAsystole = { source: "instructor", to: "asystole", label: { cs: "x" } };
      return {
        ...file,
        phases: [
          first,
          { ...second, deterioration: true, transitions: [toAsystole] },
          { ...third, deterioration: true, transitions: [] },
          last,
        ],
      };
    });

    const answer = imported(await importFile(server, session, source));

    expect(answer.warnings.map((warning) => warning.code)).toContain("unreachablePhase");
    expect(answer.warnings.map((warning) => warning.code)).not.toContain(
      "deteriorationWithoutRecovery",
    );
  });

  it("SI-06 the id is import- and 8 hex digits, the same file twice has the same id, the file's own id is ignored", async () => {
    const { server, session } = await start();

    const first = imported(await importFile(server, session, MINIMAL));
    const again = imported(await importFile(server, session, MINIMAL, "other-name.yaml"));
    const otherId = imported(
      await importFile(
        server,
        session,
        MINIMAL.replace("id: minimal-example", "id: Not A Valid Key!"),
      ),
    );
    const changed = imported(
      await importFile(server, session, MINIMAL.replace("weightKg: 80", "weightKg: 81")),
    );

    expect(first.scenarioId).toMatch(/^import-[0-9a-f]{8}$/u);
    expect(again.scenarioId).toBe(first.scenarioId);
    expect(otherId.scenarioId).toBe(first.scenarioId);
    expect(changed.scenarioId).not.toBe(first.scenarioId);
  });

  it("SI-06 the order of the keys in the file does not change the id", async () => {
    const { server, session } = await start();
    const reordered = changedSource(MINIMAL, (file) =>
      Object.fromEntries(Object.entries(file).reverse()),
    );

    const first = imported(await importFile(server, session, MINIMAL));
    const second = imported(await importFile(server, session, reordered));

    expect(reordered).not.toBe(MINIMAL);
    expect(second.scenarioId).toBe(first.scenarioId);
  });

  it("SI-06 the same file has the same id in another session", async () => {
    const first = await start();
    const second = await createSession(first.server);

    const one = imported(await importFile(first.server, first.session, MINIMAL));
    const two = imported(await importFile(first.server, second, MINIMAL));

    expect(two.scenarioId).toBe(one.scenarioId);
  });
});

/** An import and the entries the import wrote. */
interface ImportedEntries {
  readonly answer: ScenarioImportImportedAnswer;
  readonly own: readonly EventLogEntry[];
}

describe("SI-08 SI-11 SI-12 what is stored and listed", () => {
  async function importedEntries(started: Started): Promise<ImportedEntries> {
    const answer = imported(
      await importFile(started.server, started.session, MINIMAL, "moje.yaml"),
    );
    const own = started.server.storage.eventLog
      .listBySession(started.session.sessionId)
      .filter((entry) =>
        ["scenarioImported", "scenarioSelected", "selectChecklist"].includes(entry.type),
      );
    return { answer, own };
  }

  it("SI-08 an accepted import writes scenarioImported, scenarioSelected and selectChecklist in this order, one after the other, and sets the scenario of the session", async () => {
    const started = await start();

    const { answer, own } = await importedEntries(started);

    expect(own.map((entry) => entry.type)).toEqual([
      "scenarioImported",
      "scenarioSelected",
      "selectChecklist",
    ]);
    const first = own[0]?.seq ?? 0;
    expect(own.map((entry) => entry.seq)).toEqual([first, first + 1, first + 2]);
    expect(own[0]?.source).toBe("instructor");
    expect(started.server.storage.sessions.findById(started.session.sessionId)?.scenarioId).toBe(
      answer.scenarioId,
    );
  });

  it("SI-08 the entries carry the id, the file name, the languages, the warnings, the definition and the checklist of the import", async () => {
    const started = await start();

    const { answer, own } = await importedEntries(started);

    const [stored, selected, checklist] = own;
    const payload = stored?.type === "scenarioImported" ? stored.payload : undefined;
    expect(payload).toMatchObject({
      scenarioId: answer.scenarioId,
      fileName: "moje.yaml",
      languages: ["cs"],
      warnings: [],
      definition: { id: answer.scenarioId },
    });
    expect(payload?.sha256).toMatch(/^[0-9a-f]{64}$/u);
    expect(selected?.type === "scenarioSelected" && selected.payload).toMatchObject({
      scenarioId: answer.scenarioId,
      checklistId: `scenario:${answer.scenarioId}:v1`,
    });
    expect(checklist?.type === "selectChecklist" && checklist.payload.checklistId).toBe(
      `scenario:${answer.scenarioId}:v1`,
    );
  });

  it("SI-08 the sha256 is the hash of the definition and the id carries its first 8 digits", async () => {
    const started = await start();

    const answer = imported(await importFile(started.server, started.session, MINIMAL));

    const [entry] = started.server.storage.eventLog.scenarioImports(started.session.sessionId);
    expect(
      entry?.type === "scenarioImported" &&
        entry.payload.sha256.startsWith(answer.scenarioId.slice(7)),
    ).toBe(true);
  });

  it("SI-11 lists each imported id once from its newest entry, newest first, with the definition", async () => {
    const { server, session } = await start();
    const other = changedSource(MINIMAL, (file) => ({ ...file, version: 2 }));
    const first = imported(await importFile(server, session, MINIMAL, "a.yaml"));
    const second = imported(await importFile(server, session, other, "b.yaml"));
    await importFile(server, session, MINIMAL, "c.yaml");

    const { imports } = await importedScenarios(server, session);

    expect(imports.map((item) => [item.scenarioId, item.fileName])).toEqual([
      [first.scenarioId, "c.yaml"],
      [second.scenarioId, "b.yaml"],
    ]);
    expect(imports[0]).toMatchObject({
      languages: ["cs"],
      warnings: [],
      definition: { id: first.scenarioId },
    });
  });

  it("SI-11 an empty list when nothing was imported, no-store, and a token of the session is needed", async () => {
    const { server, session } = await start();

    const listed = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${session.sessionId}/imported-scenarios`,
      headers: { authorization: `Bearer ${session.instructorToken}` },
    });
    const anonymous = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${session.sessionId}/imported-scenarios`,
    });
    const unknown = await server.app.inject({
      method: "GET",
      url: "/api/sessions/00000000-0000-4000-8000-00000000dead/imported-scenarios",
      headers: { authorization: `Bearer ${session.instructorToken}` },
    });

    expect(listed.statusCode).toBe(200);
    expect(listed.headers["cache-control"]).toBe("no-store");
    expect(JSON.parse(listed.body)).toEqual({ imports: [] });
    expect(anonymous.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(404);
  });

  it("SI-11 the imports of another session are not listed", async () => {
    const { server, session } = await start();
    const other = await createSession(server);
    await importFile(server, other, MINIMAL);

    expect((await importedScenarios(server, session)).imports).toEqual([]);
  });

  it("SI-11 the list of an ended session can still be read", async () => {
    const started = await start();
    await importFile(started.server, started.session, MINIMAL);
    started.server.storage.sessions.updateStatus(started.session.sessionId, "ended");

    expect((await importedScenarios(started.server, started.session)).imports).toHaveLength(1);
  });

  it("SI-12 GET /api/sessions/:id/events returns the entry like any other", async () => {
    const started = await start();
    const answer = imported(
      await importFile(started.server, started.session, MINIMAL, "moje.yaml"),
    );

    const response = await started.server.app.inject({
      method: "GET",
      url: `/api/sessions/${started.session.sessionId}/events`,
      headers: { authorization: `Bearer ${started.session.instructorToken}` },
    });

    const history = EventHistoryResponseSchema.parse(JSON.parse(response.body));
    const entry = history.entries.find((candidate) => candidate.type === "scenarioImported");
    expect(entry?.type === "scenarioImported" && entry.payload.scenarioId).toBe(answer.scenarioId);
  });
});

describe("SI-14 the sample files", () => {
  it.each([
    ["import-minimal.yaml", MINIMAL],
    ["import-presets.yaml", PRESETS],
  ])("SI-14 %s is imported without problems", async (_name, source) => {
    const { server, session } = await start();

    const answer = imported(await importFile(server, session, source));

    expect(answer.languages).toEqual(["cs"]);
    expect(answer.warnings).toEqual([]);
  });

  it("SI-14 the presets sample has three presets and an end phase, only instructor transitions, and every phase is reachable", async () => {
    const started = await start();

    await importFile(started.server, started.session, PRESETS);

    const { imports } = await importedScenarios(started.server, started.session);
    const phases = PresetPhasesSchema.parse(imports[0]?.definition["phases"]);
    expect(phases.map((phase) => phase.title.cs)).toEqual([
      "Stabilní pacientka",
      "Tachykardie",
      "Zástava oběhu",
      "Konec",
    ]);
    const sources = phases.flatMap((phase) =>
      phase.transitions.map((transition) => transition.source),
    );
    expect(new Set(sources)).toEqual(new Set(["instructor"]));
    expect(phases.at(-1)?.transitions).toEqual([]);
  });
});
