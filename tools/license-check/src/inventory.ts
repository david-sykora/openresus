import { z } from "zod";

import { parseJsonWithSchema } from "./json-file.js";

/** One installed package version as reported by `pnpm licenses list --json`. */
export interface InstalledPackage {
  readonly name: string;
  readonly version: string;
  /** The licence string of the package; `Unknown` when the package declares none. */
  readonly license: string;
  /** Install location relative to the repository root, when pnpm reports one. */
  readonly path: string | undefined;
}

// The keys of the output are licence strings; every value lists the packages
// with that licence. pnpm adds fields (author, homepage, description) that
// this check does not use, so unknown fields are ignored here on purpose.
const entrySchema = z.object({
  name: z.string().min(1),
  versions: z.array(z.string().min(1)).min(1),
  paths: z.array(z.string()),
  license: z.string().optional(),
});

const inventorySchema = z.record(z.string(), z.array(entrySchema));

const UNKNOWN_LICENSE = "Unknown";

function relativePath(path: string, repositoryRoot: string): string {
  const prefix = repositoryRoot.endsWith("/") ? repositoryRoot : `${repositoryRoot}/`;
  return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

interface InventoryEntry {
  readonly versions: readonly string[];
  readonly paths: readonly string[];
}

function pathOf(entry: InventoryEntry, index: number, repositoryRoot: string): string | undefined {
  if (entry.paths.length !== entry.versions.length) {
    return undefined;
  }
  const path = entry.paths.at(index);
  return path === undefined ? undefined : relativePath(path, repositoryRoot);
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function comparePackages(left: InstalledPackage, right: InstalledPackage): number {
  const byName = compareText(left.name, right.name);
  return byName === 0 ? compareText(left.version, right.version) : byName;
}

function normaliseLicense(license: string): string {
  const trimmed = license.trim();
  return trimmed.length === 0 ? UNKNOWN_LICENSE : trimmed;
}

/**
 * Parses and validates the JSON printed by `pnpm licenses list --json` and
 * flattens it to one entry per installed version, sorted by name and version.
 * Paths are paired with versions by position and omitted when pnpm reports a
 * different number of paths than versions.
 */
export function parseInventory(
  source: string,
  text: string,
  repositoryRoot: string,
): readonly InstalledPackage[] {
  const groups = parseJsonWithSchema(source, text, inventorySchema);
  const packages = Object.entries(groups).flatMap(([groupLicense, entries]) =>
    entries.flatMap((entry) =>
      entry.versions.map((version, index): InstalledPackage => ({
        name: entry.name,
        version,
        license: normaliseLicense(entry.license ?? groupLicense),
        path: pathOf(entry, index, repositoryRoot),
      })),
    ),
  );
  return packages.sort(comparePackages);
}
