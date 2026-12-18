import { z } from "zod";

import { fileExtension } from "./file-kinds.js";

/** A script of the root `package.json` that names a file the repository does not have. */
export interface ScriptFinding {
  readonly line: number;
  readonly message: string;
}

const PackageScripts = z.looseObject({ scripts: z.record(z.string(), z.string()).optional() });

/** Extensions that make a bare word of a script a file name. */
const FILE_EXTENSIONS: ReadonlySet<string> = new Set([
  "ts",
  "tsx",
  "js",
  "mjs",
  "cjs",
  "sh",
  "json",
  "yaml",
  "yml",
  "md",
]);

/** Folders that hold build output: git ignores them, so a script may name files in them. */
const OUTPUT_FOLDERS: readonly string[] = ["dist/", "build/", "node_modules/", "coverage/"];

function isOutputPath(path: string): boolean {
  return OUTPUT_FOLDERS.some((folder) => path.startsWith(folder));
}

/** The words of a script that name a repository path: no option, no scope, no glob, no address. */
function pathWords(script: string): readonly string[] {
  return script
    .split(/\s+/u)
    .map((word) => word.replace(/^["']|["']$/gu, ""))
    .filter(
      (word) =>
        word !== "" &&
        !word.startsWith("-") &&
        !word.startsWith("@") &&
        !word.includes("*") &&
        !word.includes("=") &&
        !word.includes("://") &&
        !word.startsWith("$"),
    )
    .filter((word) => word.includes("/") || FILE_EXTENSIONS.has(fileExtension(word)));
}

function isTracked(word: string, files: ReadonlySet<string>): boolean {
  const path = word.replace(/^\.\//u, "").replace(/\/$/u, "");
  if (files.has(path)) {
    return true;
  }
  return [...files].some((file) => file.startsWith(`${path}/`));
}

function readScripts(packageText: string): Readonly<Record<string, string>> | undefined {
  let json: unknown;
  try {
    json = JSON.parse(packageText);
  } catch (error: unknown) {
    // Text that is not JSON is reported as a finding of the rule, not as a crash of the check.
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
  const parsed = PackageScripts.safeParse(json);
  return parsed.success ? (parsed.data.scripts ?? {}) : undefined;
}

function lineOfScript(text: string, name: string): number {
  const index = text.split("\n").findIndex((line) => line.includes(`"${name}"`));
  return index === -1 ? 1 : index + 1;
}

/**
 * Checks the scripts of the root `package.json`: a file that a script names must be
 * tracked (build output folders excepted).
 *
 * @param packageText - Content of the root `package.json`.
 * @param files - Every tracked file.
 * @returns The scripts that name a file that is not there.
 */
export function findScriptProblems(
  packageText: string,
  files: ReadonlySet<string>,
): readonly ScriptFinding[] {
  const scripts = readScripts(packageText);
  if (scripts === undefined) {
    return [{ line: 1, message: "package.json is not a JSON object with a scripts table" }];
  }
  const findings: ScriptFinding[] = [];
  for (const [name, script] of Object.entries(scripts)) {
    for (const word of pathWords(script)) {
      if (!isOutputPath(word) && !isTracked(word, files)) {
        findings.push({
          line: lineOfScript(packageText, name),
          message: `the script ${name} names ${word}, which is not in the repository`,
        });
      }
    }
  }
  return findings;
}
