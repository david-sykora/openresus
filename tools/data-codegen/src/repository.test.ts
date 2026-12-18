import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { format, resolveConfig } from "prettier";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { runCli } from "./cli.js";
import { LOCALES_DIR } from "./label-keys.js";
import { createSystemAccess } from "./system.js";
import { parseYamlDocument } from "./yaml-document.js";

const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
  .toString("utf8")
  .trim();

async function runInRepository(command: string): Promise<readonly string[]> {
  const options =
    (await resolveConfig(`${repositoryRoot}/package.json`, { editorconfig: true })) ?? {};
  const output: string[] = [];
  const code = await runCli({
    args: [command],
    system: createSystemAccess(repositoryRoot),
    format: (source: string): Promise<string> =>
      format(source, { ...options, parser: "typescript" }),
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return [String(code), ...output];
}

/** The number of scenario files, so the check line follows the library without a hand-written count. */
function scenarioFileCount(): number {
  return readdirSync(join(repositoryRoot, "scenarios")).filter((name) => name.endsWith(".yaml"))
    .length;
}

const MessagesSchema = z.record(z.string(), z.record(z.string(), z.string()));

function messages(locale: string): z.infer<typeof MessagesSchema> {
  const text = readFileSync(join(repositoryRoot, LOCALES_DIR, locale, "physiology.json"), "utf8");
  return MessagesSchema.parse(JSON.parse(text));
}

describe("the catalogue of this repository", () => {
  it("has generated modules that are current, data that is valid and a scenario file without errors or warnings", async () => {
    expect(await runInRepository("check")).toEqual([
      "0",
      `data-codegen: clean (23 rhythm(s), 8 preset(s), ${String(scenarioFileCount())} scenario(s))`,
    ]);
  });

  it("has the Czech medical terms", () => {
    const rhythm = messages("cs")["rhythm"];

    expect(rhythm?.["vf"]).toBe("Fibrilace komor");
    expect(rhythm?.["asystole"]).toBe("Asystolie");
    expect(rhythm?.["avBlock3"]).toBe("AV blokáda III. stupně");
  });

  it("has English and Czech messages under the same keys", () => {
    const en = messages("en");
    const cs = messages("cs");

    expect(Object.keys(cs["rhythm"] ?? {}).sort()).toEqual(Object.keys(en["rhythm"] ?? {}).sort());
    expect(Object.keys(cs["preset"] ?? {}).sort()).toEqual(Object.keys(en["preset"] ?? {}).sort());
  });

  it("the README of the scenario files links to the library page, which exists, and names the languages", () => {
    const readme = readFileSync(join(repositoryRoot, "scenarios", "README.md"), "utf8");

    expect(readme).toContain("(../docs/scenarios/library.md)");
    expect(existsSync(join(repositoryRoot, "docs", "scenarios", "library.md"))).toBe(true);
    expect(readme).toContain("write `en` first");
    expect(readme).toContain("TEXT_LOCALES");
  });

  it("SI-06 no scenario file has an id that starts with import-, the namespace of imported scenarios", () => {
    const dir = join(repositoryRoot, "scenarios");
    const names = readdirSync(dir).filter((name) => name.endsWith(".yaml"));

    const ids = names.map((name) => {
      const parsed = parseYamlDocument(readFileSync(join(dir, name), "utf8"), name);
      const id = "value" in parsed ? z.object({ id: z.string() }).parse(parsed.value).id : name;
      return { name, id };
    });

    expect(names.length).toBeGreaterThan(0);
    expect(ids.filter(({ id }) => id.startsWith("import-"))).toEqual([]);
  });
});
