import { format } from "prettier";
import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { CATALOGUES_FILE } from "./generate-catalogues.js";
import { ENTRY_FILE } from "./generate-entry.js";
import { KEYS_FILE } from "./generate.js";
import { LOCALES_DIR } from "./load.js";

import type { EntryPlan } from "./entry-plan.js";
import type { SourceFormatter } from "./generate.js";
import type { KeyUsagePlan } from "./key-usage.js";
import type { SystemAccess } from "./system.js";

const formatWithPrettier: SourceFormatter = (source) =>
  format(source, { parser: "typescript", printWidth: 100, trailingComma: "all" });

/** The entry of the fixture repository: its one namespace and one key of it. */
const ENTRY_PLAN: EntryPlan = { namespaces: ["common"], keys: [] };

interface RunResult {
  readonly code: number;
  readonly output: readonly string[];
  readonly files: ReadonlyMap<string, string>;
}

async function runWithPlan(
  initial: Readonly<Record<string, string>>,
  entryPlan: EntryPlan,
  args: readonly string[],
  keyUsage?: KeyUsagePlan,
): Promise<RunResult> {
  const files = new Map(Object.entries(initial));
  const system: SystemAccess = {
    listFiles: (directory: string): readonly string[] =>
      [...files.keys()].filter((path) => path.startsWith(`${directory}/`)).sort(),
    readTextFile: (path: string): string | undefined => files.get(path),
    writeTextFile: (path: string, text: string): void => {
      files.set(path, text);
    },
  };
  const output: string[] = [];
  const code = await runCli({
    args,
    entryPlan,
    keyUsage,
    system,
    format: formatWithPrettier,
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return { code, output, files };
}

function run(
  initial: Readonly<Record<string, string>>,
  ...args: readonly string[]
): Promise<RunResult> {
  return runWithPlan(initial, ENTRY_PLAN, args);
}

function catalogue(locale: string, content: unknown): readonly [string, string] {
  return [`${LOCALES_DIR}/${locale}/common.json`, JSON.stringify(content)];
}

const EN = {
  app: { name: "OpenResus" },
  hello: "Hello {name}",
  items: { one: "{count} item", other: "{count} items" },
};
const CS = {
  app: { name: "OpenResus" },
  hello: "Ahoj {name}",
  items: {
    one: "{count} položka",
    few: "{count} položky",
    many: "{count} položky",
    other: "{count} položek",
  },
};

function project(en: unknown, cs: unknown): Record<string, string> {
  return Object.fromEntries([catalogue("en", en), catalogue("cs", cs)]);
}

async function generated(files: Readonly<Record<string, string>>): Promise<Record<string, string>> {
  const result = await run(files, "gen");
  return Object.fromEntries(result.files);
}

describe("runCli gen", () => {
  it("writes the generated keys file from the English catalogue", async () => {
    const result = await run(project(EN, CS), "gen");
    expect(result.code).toBe(0);
    expect(result.output).toEqual([
      `i18n-codegen: wrote ${KEYS_FILE} (3 key(s))`,
      `i18n-codegen: wrote ${CATALOGUES_FILE} (2 file(s) in 2 locale(s))`,
      `i18n-codegen: wrote ${ENTRY_FILE}`,
    ]);
    const source = result.files.get(KEYS_FILE) ?? "";
    expect(source).toContain('"common.app.name" | "common.hello" | "common.items"');
    expect(source).toContain('readonly "common.items": { readonly count: number };');
  });

  it("writes the catalogue import file from the locale folders", async () => {
    const result = await run(project(EN, CS), "gen");
    const source = result.files.get(CATALOGUES_FILE) ?? "";
    expect(source).toContain('import csCommon from "../locales/cs/common.json" with');
    expect(source).toContain("cs: { common: csCommon },");
    expect(source).toContain("en: { common: enCommon },");
  });

  it("writes the entry catalogues from the locale folders and no module per locale", async () => {
    const result = await run(project(EN, CS), "gen");
    const source = result.files.get(ENTRY_FILE) ?? "";
    expect(source).toContain('import csCommon from "../locales/cs/common.json" with');
    expect(source).toContain("cs: { common: csCommon },");
    expect(source).not.toContain("import(");
    expect([...result.files.keys()].sort()).toEqual(
      [CATALOGUES_FILE, ENTRY_FILE, KEYS_FILE, ...Object.keys(project(EN, CS))].sort(),
    );
  });

  it("does not write when the entry names a namespace or a key that does not exist", async () => {
    const result = await runWithPlan(
      project(EN, CS),
      { namespaces: ["landing"], keys: ["common.nothing"] },
      ["gen"],
    );
    expect(result.code).toBe(1);
    expect(result.output.join("\n")).toContain('entry namespace "landing" has no catalogue file');
    expect(result.output.join("\n")).toContain('entry key "common.nothing" does not exist');
    expect(result.files.has(ENTRY_FILE)).toBe(false);
  });

  it("adds a new language folder without any other change", async () => {
    const files = { ...project(EN, CS), ...Object.fromEntries([catalogue("de", EN)]) };
    const result = await run(files, "gen");
    expect(result.files.get(CATALOGUES_FILE)).toContain("de: { common: deCommon },");
  });

  it("does not write when a catalogue file has an invalid name", async () => {
    const files = { ...project(EN, CS), [`${LOCALES_DIR}/en/Bad.json`]: "{}" };
    const result = await run(files, "gen");
    expect(result.code).toBe(1);
    expect(result.files.has(CATALOGUES_FILE)).toBe(false);
  });

  it("ignores problems of other locales", async () => {
    const result = await run(project(EN, "{broken"), "gen");
    expect(result.code).toBe(0);
  });

  it("does not write when the English catalogue is invalid", async () => {
    const result = await run(project("{broken", CS), "gen");
    expect(result.code).toBe(1);
    expect(result.files.has(KEYS_FILE)).toBe(false);
    expect(result.output.at(-1)).toBe("i18n-codegen: 1 problem(s)");
  });

  it("does not write when there is no English catalogue", async () => {
    const result = await run({ [`${LOCALES_DIR}/cs/common.json`]: JSON.stringify(CS) }, "gen");
    expect(result.code).toBe(1);
    expect(result.output[0]).toContain('no "en" catalogue files');
  });
});

describe("runCli check", () => {
  it("passes for complete catalogues and a fresh generated file", async () => {
    const files = await generated(project(EN, CS));
    const result = await run(files, "check");
    expect(result).toMatchObject({
      code: 0,
      output: ["i18n-codegen: clean (2 locale(s), 3 key(s))"],
    });
  });

  it("fails when the generated file is stale", async () => {
    const files = await generated(project(EN, CS));
    const result = await run(
      { ...files, ...project({ ...EN, extra: "x" }, { ...CS, extra: "y" }) },
      "check",
    );
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(`${KEYS_FILE}: is stale; run "pnpm i18n:gen"`);
  });

  it("fails when the generated files are missing", async () => {
    const result = await run(project(EN, CS), "check");
    expect(result.code).toBe(1);
    expect(result.output.slice(0, 3)).toEqual([
      `${CATALOGUES_FILE}: is missing; run "pnpm i18n:gen"`,
      `${ENTRY_FILE}: is missing; run "pnpm i18n:gen"`,
      `${KEYS_FILE}: is missing; run "pnpm i18n:gen"`,
    ]);
  });

  it("fails when the catalogue import file is stale after a new language folder", async () => {
    const files = await generated(project(EN, CS));
    const result = await run({ ...files, ...Object.fromEntries([catalogue("de", EN)]) }, "check");
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(`${CATALOGUES_FILE}: is stale; run "pnpm i18n:gen"`);
  });

  it("fails when the entry catalogue file was edited by hand", async () => {
    const files = new Map(Object.entries(await generated(project(EN, CS))));
    files.set(ENTRY_FILE, `${files.get(ENTRY_FILE) ?? ""}// edit\n`);
    const result = await run(Object.fromEntries(files), "check");
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(`${ENTRY_FILE}: is stale; run "pnpm i18n:gen"`);
  });

  it("fails check for a key that no source file reads, and only with a usage plan", async () => {
    const files = {
      ...(await generated(project(EN, CS))),
      "apps/web/src/a.ts": 't("common.app.name"); t("common.hello", { name });',
    };
    const plan: KeyUsagePlan = {
      planFile: "tools/plan.ts",
      sourceDirectories: ["apps"],
      dynamicPrefixes: [],
    };
    const result = await runWithPlan(files, ENTRY_PLAN, ["check"], plan);
    expect(result.code).toBe(1);
    expect(result.output).toEqual([
      `${LOCALES_DIR}/en/common.json: common.items: no source file reads this key; delete it, or list the prefix the code builds in tools/plan.ts`,
      "i18n-codegen: 1 problem(s)",
    ]);
    expect((await run(files, "check")).code).toBe(0);
    const read = { ...files, "apps/web/src/b.ts": 't("common.items", { count });' };
    expect((await runWithPlan(read, ENTRY_PLAN, ["check"], plan)).code).toBe(0);
  });

  it("is clean with other files next to the generated ones", async () => {
    const files = await generated(project(EN, CS));
    const result = await run({ ...files, "packages/i18n/src/index.ts": "export {};\n" }, "check");
    expect(result.code).toBe(0);
  });

  it("fails when the catalogue import file was edited by hand", async () => {
    const files = new Map(Object.entries(await generated(project(EN, CS))));
    files.set(CATALOGUES_FILE, `${files.get(CATALOGUES_FILE) ?? ""}// edit\n`);
    const result = await run(Object.fromEntries(files), "check");
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(`${CATALOGUES_FILE}: is stale; run "pnpm i18n:gen"`);
  });

  it("fails for a key missing in a locale", async () => {
    const files = await generated(project(EN, { ...CS, hello: undefined }));
    const result = await run(files, "check");
    expect(result.code).toBe(1);
    expect(result.output.join("\n")).toContain("common.hello: missing translation");
  });

  it("fails for an extra key in a locale", async () => {
    const files = await generated(project(EN, { ...CS, bonus: "x" }));
    const result = await run(files, "check");
    expect(result.code).toBe(1);
    expect(result.output.join("\n")).toContain("common.bonus: extra key");
  });

  it("fails for placeholders that differ from English", async () => {
    const files = await generated(project(EN, { ...CS, hello: "Ahoj {jmeno}" }));
    const result = await run(files, "check");
    expect(result.code).toBe(1);
    expect(result.output.join("\n")).toContain("placeholders {jmeno} differ from en ({name})");
  });

  it("fails for a plural message without a required category", async () => {
    const items = { one: "{count} položka", other: "{count} položek" };
    const files = await generated(project(EN, { ...CS, items }));
    const result = await run(files, "check");
    expect(result.code).toBe(1);
    expect(result.output.join("\n")).toContain('lacks the category "few"');
  });

  it("fails for a plural category that Intl.PluralRules never selects", async () => {
    const items = { ...CS.items, two: "{count} položky" };
    const files = await generated(project(EN, { ...CS, items }));
    const result = await run(files, "check");
    expect(result.code).toBe(1);
    expect(result.output.join("\n")).toContain('plural category "two" is never selected');
  });

  it("fails for an invalid catalogue file and still reports the others", async () => {
    const files = await generated(project(EN, CS));
    const brokenFile = { [`${LOCALES_DIR}/cs/common.json`]: "{broken" };
    const result = await run({ ...files, ...brokenFile }, "check");
    expect(result.code).toBe(1);
    expect(result.output.join("\n")).toContain("is not valid JSON");
  });

  it("reports a renamed catalogue file as missing keys and a stale import file", async () => {
    const files = new Map(Object.entries(await generated(project(EN, CS))));
    const renamed = `${LOCALES_DIR}/cs/commons.json`;
    files.set(renamed, files.get(`${LOCALES_DIR}/cs/common.json`) ?? "");
    files.delete(`${LOCALES_DIR}/cs/common.json`);
    const result = await run(Object.fromEntries(files), "check");
    expect(result.code).toBe(1);
    const output = result.output.join("\n");
    expect(output).toContain(`${CATALOGUES_FILE}: is stale; run "pnpm i18n:gen"`);
    expect(output).toContain("common.hello: missing translation");
    expect(output).toContain("commons.hello: extra key");
  });

  it("gen regenerates the import file after a catalogue file was renamed", async () => {
    const files = new Map(Object.entries(await generated(project(EN, CS))));
    files.set(`${LOCALES_DIR}/cs/commons.json`, files.get(`${LOCALES_DIR}/cs/common.json`) ?? "");
    files.delete(`${LOCALES_DIR}/cs/common.json`);
    const result = await run(Object.fromEntries(files), "gen");
    expect(result.code).toBe(0);
    expect(result.files.get(CATALOGUES_FILE)).toContain("cs: { commons: csCommons },");
  });

  it("reports problems in a stable order with a count", async () => {
    const files = await generated(project(EN, { ...CS, hello: undefined, app: undefined }));
    const result = await run(files, "check");
    const problems = result.output.slice(0, -1);
    expect(problems).toEqual([...problems].sort());
    expect(result.output.at(-1)).toBe(`i18n-codegen: ${String(problems.length)} problem(s)`);
  });

  it("does not compute the expected file when English is invalid", async () => {
    const result = await run(project("{broken", CS), "check");
    expect(result.code).toBe(1);
    expect(result.output.join("\n")).not.toContain("stale");
  });
});

describe("runCli usage", () => {
  it("exits with 2 and prints the usage without a command", async () => {
    const result = await run({});
    expect(result).toMatchObject({
      code: 2,
      output: ["i18n-codegen: Usage: i18n-codegen gen|check"],
    });
  });

  it("exits with 2 for an unknown command or extra arguments", async () => {
    expect((await run({}, "build")).code).toBe(2);
    expect((await run({}, "check", "extra")).code).toBe(2);
  });

  it("rethrows failures that are not usage errors", async () => {
    const failing: SystemAccess = {
      listFiles: (): readonly string[] => {
        throw new TypeError("disk failure");
      },
      readTextFile: (): undefined => undefined,
      writeTextFile: (): void => undefined,
    };
    await expect(
      runCli({
        args: ["check"],
        entryPlan: ENTRY_PLAN,
        keyUsage: undefined,
        system: failing,
        format: formatWithPrettier,
        writeOut: (): void => undefined,
      }),
    ).rejects.toThrow("disk failure");
  });
});
