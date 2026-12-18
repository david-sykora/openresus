import { describe, expect, it } from "vitest";

import {
  BUILTIN_SCENARIOS,
  findBuiltinScenario,
  localizeScenario,
} from "@openresus/scenario-engine";

import { TEST_SESSION_ID, createRecordingLogger } from "../../session/fixtures.test-support.js";
import { SETUP_ITEMS, detailOf } from "../scenario/scenario-fixtures.test-support.js";
import {
  ScenarioDetailSchema,
  createImportedScenarios,
  createScenarioCatalogue,
  createSessionScenarios,
} from "./scenario-catalogue.js";

import type { HttpGet } from "../../services/app-services.js";

const TOKEN = "T".repeat(43);

/** What the fake network answers. */
interface Answer {
  readonly status: number;
  readonly body: unknown;
}

interface Harness {
  readonly paths: string[];
  readonly headers: string[];
  readonly catalogue: ReturnType<typeof createScenarioCatalogue>;
  readonly logger: ReturnType<typeof createRecordingLogger>;
}

/** A catalogue over a fake network: `answer` decides what each GET returns. */
function harness(answer: (path: string) => Promise<Answer>): Harness {
  const paths: string[] = [];
  const headers: string[] = [];
  const logger = createRecordingLogger();
  const httpGet: HttpGet = async (path, options) => {
    paths.push(path);
    headers.push(options?.headers["Authorization"] ?? "");
    const { status, body } = await answer(path);
    return { status, json: () => Promise.resolve(body) };
  };
  return {
    paths,
    headers,
    logger,
    catalogue: createScenarioCatalogue({ httpGet, logger, token: TOKEN }),
  };
}

describe("the catalogue of built-in scenarios", () => {
  it("reads the list once, with the token in the header only, and keeps it", async () => {
    const h = harness(() => Promise.resolve({ status: 200, body: SETUP_ITEMS }));
    const first = await h.catalogue.list("en");
    const second = await h.catalogue.list("en");
    expect(first?.map((item) => item.id)).toEqual(["als-adult", "post-rosc-adult", "als-child"]);
    expect(second).toBe(first);
    expect(h.paths).toEqual(["/api/scenarios?locale=en"]);
    expect(h.headers).toEqual([`Bearer ${TOKEN}`]);
    expect(JSON.stringify(h.logger.entries)).not.toContain(TOKEN);
  });

  it("reads each scenario once and encodes its id in the path", async () => {
    const h = harness((path) =>
      Promise.resolve({
        status: 200,
        body: detailOf(path.replace("/api/scenarios/", "").replace("?locale=en", "")),
      }),
    );
    const one = await h.catalogue.detail("als-adult", "en");
    await h.catalogue.detail("als-adult", "en");
    await h.catalogue.detail("als-child", "en");
    expect(one?.briefing).toBe("Muž se zhroutil, svědci volají 155.");
    expect(h.paths).toEqual([
      "/api/scenarios/als-adult?locale=en",
      "/api/scenarios/als-child?locale=en",
    ]);
    const odd = harness(() => Promise.resolve({ status: 404, body: {} }));
    await odd.catalogue.detail("a/b", "en");
    expect(odd.paths).toEqual(["/api/scenarios/a%2Fb?locale=en"]);
  });

  it("reads and keeps the list and each scenario once per language", async () => {
    const h = harness((path) =>
      Promise.resolve({
        status: 200,
        body: path.startsWith("/api/scenarios?") ? SETUP_ITEMS : detailOf("als-adult"),
      }),
    );

    const english = await h.catalogue.list("en");
    const czech = await h.catalogue.list("cs");
    expect(await h.catalogue.list("en")).toBe(english);
    expect(await h.catalogue.list("cs")).toBe(czech);
    await h.catalogue.detail("als-adult", "en");
    await h.catalogue.detail("als-adult", "cs");
    await h.catalogue.detail("als-adult", "cs");

    expect(h.paths).toEqual([
      "/api/scenarios?locale=en",
      "/api/scenarios?locale=cs",
      "/api/scenarios/als-adult?locale=en",
      "/api/scenarios/als-adult?locale=cs",
    ]);
  });

  it("does not keep a failure: a refused read, a network failure and a body that is no scenario", async () => {
    let attempt = 0;
    const h = harness(() => {
      attempt += 1;
      if (attempt === 1) {
        return Promise.resolve({ status: 401, body: { error: "unauthorized" } });
      }
      if (attempt === 2) {
        return Promise.reject(new Error("offline"));
      }
      if (attempt === 3) {
        return Promise.resolve({ status: 200, body: [{ id: "x" }] });
      }
      return Promise.resolve({ status: 200, body: SETUP_ITEMS });
    });
    expect(await h.catalogue.list("en")).toBeUndefined();
    expect(await h.catalogue.list("en")).toBeUndefined();
    expect(await h.catalogue.list("en")).toBeUndefined();
    expect(await h.catalogue.list("en")).toHaveLength(3);
    expect(await h.catalogue.list("en")).toHaveLength(3);
    expect(h.paths).toHaveLength(4);
    expect(h.logger.entries.length).toBe(3);
    expect(JSON.stringify(h.logger.entries)).not.toContain(TOKEN);
  });

  it("refuses a detail with a field the schema does not know", async () => {
    const h = harness(() =>
      Promise.resolve({ status: 200, body: { ...detailOf("als-adult"), extra: 1 } }),
    );
    expect(await h.catalogue.detail("als-adult", "en")).toBeUndefined();
  });
});

describe("the schema of the scenario detail", () => {
  it("reads what the server sends for every built-in scenario", () => {
    expect(BUILTIN_SCENARIOS.length).toBeGreaterThan(0);
    for (const definition of BUILTIN_SCENARIOS) {
      // The server sends the localized scenario as JSON; a field that is undefined is not on the wire.
      const wire: unknown = JSON.parse(JSON.stringify(localizeScenario(definition, "cs")));
      const parsed = ScenarioDetailSchema.safeParse(wire);
      expect(parsed.success, definition.id).toBe(true);
    }
  });
});

/** The body of the list of the imports. */
interface ImportsWire {
  readonly imports: readonly Readonly<Record<string, unknown>>[];
}

/** The imports harness: a catalogue harness with the reader of the imports and what it handed on. */
interface ImportsHarness extends Harness {
  readonly imports: ReturnType<typeof createImportedScenarios>;
  readonly seen: (readonly unknown[])[];
}

/** The list of the imports as the server answers it: the ALS scenario twice, under two import ids. */
function importsBody(extra: Readonly<Record<string, unknown>> = {}): ImportsWire {
  const definition = findBuiltinScenario("als-adult");
  if (definition === undefined) {
    throw new Error("The built-in scenario als-adult does not exist");
  }
  const item = (id: string, fileName: string): Record<string, unknown> => ({
    scenarioId: id,
    fileName,
    languages: ["cs"],
    warnings: [
      { code: "unreachablePhase", path: "phases.1", params: { id: "x" } },
      { code: "deteriorationWithoutRecovery", path: "phases.2", params: { id: "y" } },
    ],
    definition: { ...definition, id },
    ...extra,
  });
  return {
    imports: [item("import-1b2c3d4e", "newer.yaml"), item("import-0a1b2c3d", "older.yaml")],
  };
}

describe("SI-67 SI-68 the imports of a session", () => {
  function importsHarness(answer: (path: string) => Promise<Answer>): ImportsHarness {
    const h = harness(answer);
    const seen: (readonly unknown[])[] = [];
    const httpGet: HttpGet = async (path, options) => {
      h.paths.push(path);
      h.headers.push(options?.headers["Authorization"] ?? "");
      const { status, body } = await answer(path);
      return { status, json: () => Promise.resolve(body) };
    };
    const imports = createImportedScenarios({
      httpGet,
      logger: h.logger,
      token: TOKEN,
      sessionId: TEST_SESSION_ID,
      onDefinitions: (definitions) => {
        seen.push(definitions);
      },
    });
    return { ...h, imports, seen };
  }

  it("SI-67 reads GET /api/sessions/:id/imported-scenarios with the token in the header only and keeps the entries newest first", async () => {
    const h = importsHarness(() => Promise.resolve({ status: 200, body: importsBody() }));
    expect(h.imports.entries()).toEqual([]);
    await h.imports.refresh();
    expect(h.paths).toEqual([`/api/sessions/${TEST_SESSION_ID}/imported-scenarios`]);
    expect(h.headers).toEqual([`Bearer ${TOKEN}`]);
    expect(h.imports.entries().map((entry) => entry.fileName)).toEqual([
      "newer.yaml",
      "older.yaml",
    ]);
    expect(JSON.stringify(h.logger.entries)).not.toContain(TOKEN);
  });

  it("SI-67 reads the warnings without deteriorationWithoutRecovery", async () => {
    const h = importsHarness(() => Promise.resolve({ status: 200, body: importsBody() }));
    await h.imports.refresh();
    expect(h.imports.entries()[0]?.warnings.map((warning) => warning.code)).toEqual([
      "unreachablePhase",
    ]);
  });

  it("SI-68 finds the definition and the entry of an import by id and none for another id", async () => {
    const h = importsHarness(() => Promise.resolve({ status: 200, body: importsBody() }));
    await h.imports.refresh();
    expect(h.imports.definitionOf("import-0a1b2c3d")?.id).toBe("import-0a1b2c3d");
    expect(h.imports.entryOf("import-0a1b2c3d")?.fileName).toBe("older.yaml");
    expect(h.imports.definitionOf("als-adult")).toBeUndefined();
    expect(h.imports.entryOf("import-ffffffff")).toBeUndefined();
  });

  it("SI-68 hands the definitions to the lookup after each read and an empty list after clear", async () => {
    const h = importsHarness(() => Promise.resolve({ status: 200, body: importsBody() }));
    await h.imports.refresh();
    expect(h.seen.map((definitions) => definitions.length)).toEqual([2]);
    h.imports.clear();
    expect(h.imports.entries()).toEqual([]);
    expect(h.seen.map((definitions) => definitions.length)).toEqual([2, 0]);
  });

  it("SI-67 TS-61 validates the list with Zod: a body that does not fit, a refused read and a network failure keep the entries", async () => {
    let attempt = 0;
    const h = importsHarness(() => {
      attempt += 1;
      if (attempt === 1) {
        return Promise.resolve({ status: 200, body: importsBody() });
      }
      if (attempt === 2) {
        return Promise.resolve({
          status: 200,
          body: { imports: [{ scenarioId: "import-0a1b2c3d" }] },
        });
      }
      if (attempt === 3) {
        return Promise.resolve({ status: 401, body: { error: "unauthorized" } });
      }
      return Promise.reject(new Error("offline"));
    });
    await h.imports.refresh();
    for (let again = 0; again < 3; again += 1) {
      await h.imports.refresh();
      expect(h.imports.entries()).toHaveLength(2);
    }
  });

  it("SI-67 drops an import whose definition is no valid scenario file, and keeps the others", async () => {
    const body = importsBody();
    const damaged = {
      imports: [
        {
          scenarioId: "import-ffffffff",
          fileName: "broken.yaml",
          languages: ["cs"],
          warnings: [],
          definition: { schemaVersion: 1 },
        },
        ...body.imports,
      ],
    };
    const h = importsHarness(() => Promise.resolve({ status: 200, body: damaged }));
    await h.imports.refresh();
    expect(h.imports.entries().map((entry) => entry.scenarioId)).toEqual([
      "import-1b2c3d4e",
      "import-0a1b2c3d",
    ]);
  });

  it("SI-67 reads the list when the training has an import this client does not know, once, and not for a built-in scenario", async () => {
    const h = importsHarness(() => Promise.resolve({ status: 200, body: importsBody() }));
    h.imports.follow(undefined);
    h.imports.follow("als-adult");
    expect(h.paths).toEqual([]);
    h.imports.follow("import-0a1b2c3d");
    h.imports.follow("import-0a1b2c3d");
    await h.imports.refresh();
    expect(h.paths).toHaveLength(2);
    expect(h.imports.entryOf("import-0a1b2c3d")?.fileName).toBe("older.yaml");
    h.imports.follow("import-0a1b2c3d");
    await h.imports.refresh();
    expect(h.paths).toHaveLength(3);
  });

  it("SI-67 an import that the list does not have yet is read for again after the read before it failed", async () => {
    let attempt = 0;
    const h = importsHarness(() => {
      attempt += 1;
      return Promise.resolve(
        attempt === 1 ? { status: 500, body: {} } : { status: 200, body: importsBody() },
      );
    });
    h.imports.follow("import-0a1b2c3d");
    await h.imports.refresh();
    expect(h.imports.entries()).toHaveLength(2);
    h.imports.follow("import-ffffffff");
    await h.imports.refresh();
    expect(h.paths).toHaveLength(4);
  });

  it("SI-68 a read still in flight when the client leaves publishes nothing: no entries and no definitions come back", async () => {
    let release: (answer: Answer) => void = () => undefined;
    const pending = new Promise<Answer>((resolve) => {
      release = resolve;
    });
    const h = importsHarness(() => pending);
    const reading = h.imports.refresh();
    h.imports.clear();
    release({ status: 200, body: importsBody() });
    await reading;
    expect(h.imports.entries()).toEqual([]);
    expect(h.seen.map((definitions) => definitions.length)).toEqual([0]);
  });

  it("SI-67 does not read again for an import whose definition was left out as invalid", async () => {
    const damaged = {
      imports: [
        {
          scenarioId: "import-ffffffff",
          fileName: "broken.yaml",
          languages: ["cs"],
          warnings: [],
          definition: { schemaVersion: 1 },
        },
      ],
    };
    const h = importsHarness(() => Promise.resolve({ status: 200, body: damaged }));
    await h.imports.refresh();
    expect(h.paths).toHaveLength(1);
    h.imports.follow("import-ffffffff");
    h.imports.follow("import-ffffffff");
    await h.imports.refresh();
    expect(h.paths).toHaveLength(2);
    h.imports.follow("import-eeeeeeee");
    await h.imports.refresh();
    expect(h.paths).toHaveLength(4);
  });

  it("SI-67 createSessionScenarios gives the catalogue and the imports of one session", async () => {
    const paths: string[] = [];
    const httpGet: HttpGet = (path) => {
      paths.push(path);
      return Promise.resolve({ status: 200, json: () => Promise.resolve({ imports: [] }) });
    };
    const both = createSessionScenarios({
      httpGet,
      logger: createRecordingLogger(),
      token: TOKEN,
      sessionId: TEST_SESSION_ID,
    });
    await both.imports.refresh();
    expect(paths).toEqual([`/api/sessions/${TEST_SESSION_ID}/imported-scenarios`]);
    expect(typeof both.scenarios.list).toBe("function");
  });
});
