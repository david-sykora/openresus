import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { LicenseCheckError } from "../errors.js";

import type { BundledPackage } from "./bundled-packages.js";
import type { LicenceFallback } from "./licence-fallbacks.js";

/** `LICENSE`, `license.md`, `LICENCE-MIT.txt`, `COPYING`, `NOTICE` and the like, but no source files. */
const LICENCE_FILE = /^(?:licen[cs]e|copying|notice)(?:$|[-_.])/iu;
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|json|map)$/iu;

const RULE = "=".repeat(80);

const INTRODUCTION = `THIRD-PARTY NOTICES OF THE OPENRESUS SERVER

The server bundle (server/bin/main.mjs) contains the packages below. Each entry names the package,
its version and its licence, and gives the licence text of the package. OpenResus itself is licensed
under GPL-3.0-only; the text is in the file LICENSE. The web app has its own notices in its folder.`;

/** The text of a licence file with `\n` line ends and without outer blank lines. */
function readText(path: string): string {
  return readFileSync(path, "utf8")
    .replace(/^\uFEFF/u, "")
    .replaceAll("\r\n", "\n")
    .replace(/^\n+/u, "")
    .trimEnd();
}

/** The licence and notice files of a package, joined; empty when it has none. */
function licenceFilesText(directory: string): string {
  return readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && LICENCE_FILE.test(entry.name) && !SOURCE_FILE.test(entry.name),
    )
    .map((entry) => entry.name)
    .sort()
    .map((name) => readText(join(directory, name)))
    .filter((text) => text !== "")
    .join("\n\n");
}

function covers(fallback: LicenceFallback, item: BundledPackage): boolean {
  return (
    fallback.name === item.name &&
    fallback.version === item.version &&
    fallback.licence === item.licence
  );
}

function entryText(item: BundledPackage, text: string): string {
  const carrier = item.inlinedInto === undefined ? "" : ` (included in ${item.inlinedInto})`;
  const licence = item.licence === "" ? "see the text" : item.licence;
  return `${RULE}\n${item.name} ${item.version}${carrier}\nLicence: ${licence}\n\n${text}`;
}

/**
 * Writes the text of `THIRD-PARTY-NOTICES.txt` for the server bundle. The same packages always give
 * the same text: it holds no date and no path.
 *
 * @param packages - The packages of the bundle, in the order of the file.
 * @param fallbacks - The approved texts for packages without a licence file.
 * @returns The file text.
 * @throws LicenseCheckError when a package has neither a licence file nor a fallback, or when a fallback
 *   covers no package that needs it.
 */
export function formatServerNotices(
  packages: readonly BundledPackage[],
  fallbacks: readonly LicenceFallback[],
): string {
  const used = new Set<LicenceFallback>();
  const missing: string[] = [];
  const entries = packages.map((item) => {
    const own = licenceFilesText(item.directory);
    if (own !== "") {
      return entryText(item, own);
    }
    const fallback = fallbacks.find((candidate) => covers(candidate, item));
    if (fallback === undefined) {
      missing.push(`${item.name} ${item.version} (${item.licence})`);
      return "";
    }
    used.add(fallback);
    return entryText(item, fallback.text);
  });
  if (missing.length > 0) {
    throw new LicenseCheckError(
      `bundled packages without a licence file and without an approved fallback (licence-fallbacks.ts): ${missing.join(", ")}`,
    );
  }
  const unused = fallbacks.filter((fallback) => !used.has(fallback));
  if (unused.length > 0) {
    throw new LicenseCheckError(
      `licence fallbacks that no bundled package needs: ${unused.map((item) => `${item.name} ${item.version}`).join(", ")}`,
    );
  }
  return `${[INTRODUCTION, ...entries].join("\n\n")}\n`;
}
