import { describe, expect, it } from "vitest";

import { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
import {
  IMPORT_ID_PREFIX,
  IMPORT_PLACEHOLDER_ID,
  canonicalJson,
  checkImportedScenario,
  importedScenarioId,
  parseImportedDefinition,
  withImportedId,
} from "./import-scenario.js";
import { mapTexts, scenarioIn } from "./import-scenario.test-support.js";
import { REFERENCES, phase, scenarioInput } from "./test-fixtures.test-support.js";

const SHA = "0123456789abcdef".repeat(4);

describe("SI-03 checkImportedScenario", () => {
  it("SI-03 imports a scenario written in Czech only; the English text is the Czech one", () => {
    const check = checkImportedScenario(scenarioIn(["cs"]), REFERENCES);

    expect(check.ok).toBe(true);
    expect(check.languages).toEqual(["cs"]);
    expect(check.definition?.title).toEqual({ en: "Zkušební scénář", cs: "Zkušební scénář" });
  });

  it("SI-03 imports a scenario written in Ukrainian only", () => {
    const check = checkImportedScenario(scenarioIn(["uk"]), REFERENCES);

    expect(check.ok).toBe(true);
    expect(check.languages).toEqual(["uk"]);
    expect(check.definition?.title.en).toBe("UK Zkušební scénář");
  });

  it("SI-03 imports a mixed scenario, in English as well as in Czech", () => {
    const check = checkImportedScenario(scenarioIn(["en", "cs"]), REFERENCES);

    expect(check.ok).toBe(true);
    expect(check.languages).toEqual(["en", "cs"]);
  });

  it("SI-03 a text with no language at all is one schema problem at the path of the text", () => {
    const check = checkImportedScenario({ ...scenarioInput(), title: {} }, REFERENCES);

    expect(check.ok).toBe(false);
    expect(check.definition).toBeUndefined();
    expect(check.errors).toEqual([
      { code: "schema", path: "title", params: { zodCode: "custom" } },
    ]);
  });

  it.each(["en", "cs", "uk"])(
    "SI-03 a text of 201 characters in %s is refused and 200 is accepted",
    (locale) => {
      const withTitle = (title: string): unknown => ({
        ...scenarioInput(),
        title: { [locale]: title },
      });

      expect(checkImportedScenario(withTitle("x".repeat(200)), REFERENCES).ok).toBe(true);
      const long = checkImportedScenario(withTitle("x".repeat(201)), REFERENCES);
      expect(long.ok).toBe(false);
      expect(long.errors.map((error) => error.path)).toContain(`title.${locale}`);
    },
  );

  it("SI-03 an unknown language key is still an error", () => {
    const check = checkImportedScenario(
      { ...scenarioInput(), title: { cs: "x", de: "y" } },
      REFERENCES,
    );

    expect(check.ok).toBe(false);
    expect(check.errors[0]).toMatchObject({ code: "schema", path: "title" });
  });

  it("SI-04 the validator errors are returned with their codes and paths, the warnings are kept", () => {
    const broken = scenarioIn(["cs"], {
      keyTasks: [],
      extraTasks: [],
      phases: [
        phase("first", [], [], { patient: { rhythmId: "sinus" } }),
        phase("second", [], [], { patient: { rhythmId: "no-such-rhythm" } }),
      ],
    });

    const check = checkImportedScenario(broken, REFERENCES);

    expect(check.ok).toBe(false);
    expect(check.errors.map((error) => [error.code, error.path])).toEqual([
      ["unknownRhythm", "phases.1.patient.rhythmId"],
    ]);
    expect(check.warnings.map((warning) => warning.code)).toEqual(["unreachablePhase"]);
  });

  it("SI-04 a file that is not a map is one schema problem", () => {
    const check = checkImportedScenario([1, 2], REFERENCES);

    expect(check.ok).toBe(false);
    expect(check.errors.map((error) => error.code)).toEqual(["schema"]);
  });

  it("SI-06 the id written in the file is ignored: a bad or missing id is no problem", () => {
    const missing = scenarioIn(["cs"], { id: undefined });

    expect(checkImportedScenario(scenarioIn(["cs"], { id: "Not A Key!" }), REFERENCES).ok).toBe(
      true,
    );
    const check = checkImportedScenario(missing, REFERENCES);
    expect(check.ok).toBe(true);
    expect(check.definition?.id).toBe(IMPORT_PLACEHOLDER_ID);
  });
});

describe("SI-06 the id of an imported scenario", () => {
  it("SI-06 canonicalJson sorts the keys of every map and keeps the order of lists", () => {
    expect(canonicalJson({ b: 1, a: { d: [3, 1], c: null } })).toBe(
      '{"a":{"c":null,"d":[3,1]},"b":1}',
    );
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });

  it("SI-06 the same definition has the same canonical JSON whatever the order of the keys in the file", () => {
    const input = scenarioInput();
    const reversed = Object.fromEntries(Object.entries(input).reverse());

    const first = checkImportedScenario(input, REFERENCES).definition;
    const second = checkImportedScenario(reversed, REFERENCES).definition;

    expect(Object.keys(input)).not.toEqual(Object.keys(reversed));
    expect(canonicalJson(first)).toBe(canonicalJson(second));
  });

  it("SI-06 a changed text gives another canonical JSON", () => {
    const changed = mapTexts(scenarioIn(["cs"]), (text) => ({ cs: `${String(text["cs"])}!` }));

    expect(canonicalJson(checkImportedScenario(changed, REFERENCES).definition)).not.toBe(
      canonicalJson(checkImportedScenario(scenarioIn(["cs"]), REFERENCES).definition),
    );
  });

  it("SI-06 the id is the prefix and the first 8 hex digits of the SHA-256", () => {
    expect(importedScenarioId(SHA)).toBe("import-01234567");
    expect(IMPORT_ID_PREFIX).toBe("import-");
  });

  it("SI-06 withImportedId gives a frozen definition with the id and refuses an id that is no key", () => {
    const definition = checkImportedScenario(scenarioIn(["cs"]), REFERENCES).definition;
    if (definition === undefined) {
      throw new Error("the test scenario is not valid");
    }

    const imported = withImportedId(definition, "import-01234567");

    expect(imported.id).toBe("import-01234567");
    expect(Object.isFrozen(imported)).toBe(true);
    expect(Object.isFrozen(imported.phases[0])).toBe(true);
    expect(() => withImportedId(definition, "Import 1")).toThrow();
  });

  it("SI-06 no built-in scenario id starts with the import prefix", () => {
    expect(
      BUILTIN_SCENARIOS.filter((scenario) => scenario.id.startsWith(IMPORT_ID_PREFIX)),
    ).toEqual([]);
  });
});

describe("SI-08 parseImportedDefinition", () => {
  it("SI-08 reads back a stored definition and freezes it", () => {
    const stored: unknown = JSON.parse(JSON.stringify(BUILTIN_SCENARIOS[0]));

    const definition = parseImportedDefinition(stored);

    expect(definition?.id).toBe(BUILTIN_SCENARIOS[0]?.id);
    expect(Object.isFrozen(definition)).toBe(true);
  });

  it("SI-08 refuses a stored value that is not a valid scenario file", () => {
    expect(parseImportedDefinition({ id: "import-12345678" })).toBeUndefined();
    expect(parseImportedDefinition(null)).toBeUndefined();
    expect(parseImportedDefinition("x")).toBeUndefined();
  });
});
