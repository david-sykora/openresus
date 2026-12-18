import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { z } from "zod";

import { LicenseCheckError } from "../errors.js";
import { parseJsonWithSchema } from "../json-file.js";

/** A third-party package whose code is in a bundle. */
export interface BundledPackage {
  readonly name: string;
  readonly version: string;
  /** The `license` field of its `package.json`, empty when it has none. */
  readonly licence: string;
  /** Its installed folder. */
  readonly directory: string;
  /**
   * The package that carries this one inside its own published file, as `name version`;
   * `undefined` for a package the bundler resolved itself.
   */
  readonly inlinedInto: string | undefined;
}

const MODULES_FOLDER = "node_modules";

/** The package a file belongs to, read from its path. */
interface PackagePath {
  readonly name: string;
  /** The path up to and with the package folder. */
  readonly directory: string;
}

const ManifestSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  license: z.string().default(""),
  dependencies: z.record(z.string(), z.string()).default({}),
});

type Manifest = z.infer<typeof ManifestSchema>;

const SourceMapSchema = z.object({ sources: z.array(z.string().nullable()) });

/** Splits a path at its last `node_modules` folder; `undefined` for a file outside of one. */
function packagePath(path: string): PackagePath | undefined {
  const parts = path.split("/");
  const start = parts.lastIndexOf(MODULES_FOLDER) + 1;
  const first = parts.at(start);
  if (start === 0 || first === undefined) {
    return undefined;
  }
  const end = start + (first.startsWith("@") ? 2 : 1);
  return { name: parts.slice(start, end).join("/"), directory: parts.slice(0, end).join("/") };
}

/** Reads the `package.json` of an installed package. */
function readManifest(directory: string): Manifest {
  const path = join(directory, "package.json");
  return parseJsonWithSchema(path, readFileSync(path, "utf8"), ManifestSchema);
}

/** The folder of `name` as Node.js finds it from `from`, or `undefined` when it is not installed. */
function installedDirectory(from: string, name: string): string | undefined {
  for (let folder = from; ; folder = dirname(folder)) {
    const candidate = join(folder, MODULES_FOLDER, name);
    if (existsSync(join(candidate, "package.json"))) {
      return realpathSync(candidate);
    }
    if (folder === dirname(folder)) {
      return undefined;
    }
  }
}

/** Finds `name` among the direct and indirect dependencies of the package in `root`, nearest first. */
function dependencyDirectory(root: string, name: string): string | undefined {
  const queue = [root];
  const seen = new Set(queue);
  for (const directory of queue) {
    for (const dependency of Object.keys(readManifest(directory).dependencies).sort()) {
      const found = installedDirectory(directory, dependency);
      if (found !== undefined && dependency === name) {
        return found;
      }
      if (found !== undefined && !seen.has(found)) {
        seen.add(found);
        queue.push(found);
      }
    }
  }
  return undefined;
}

/** The names of the packages that the source map beside `file` names as parts of it. */
function inlinedNames(file: string): readonly string[] {
  const mapPath = `${file}.map`;
  if (!existsSync(mapPath)) {
    return [];
  }
  const { sources } = parseJsonWithSchema(mapPath, readFileSync(mapPath, "utf8"), SourceMapSchema);
  return sources.flatMap((source) => packagePath(source ?? "")?.name ?? []);
}

/** Describes the installed package in `directory`. */
function describePackage(directory: string, inlinedInto: string | undefined): BundledPackage {
  const { name, version, license } = readManifest(directory);
  return { name, version, licence: license, directory, inlinedInto };
}

/** The packages that `file` of `owner` carries in itself. */
function inlinedPackages(owner: BundledPackage, file: string): readonly BundledPackage[] {
  const label = `${owner.name} ${owner.version}`;
  return inlinedNames(file)
    .filter((name) => name !== owner.name)
    .map((name) => {
      const directory = dependencyDirectory(owner.directory, name);
      if (directory === undefined) {
        throw new LicenseCheckError(
          `${label} contains code of ${name}, which is not among its installed dependencies`,
        );
      }
      return describePackage(directory, label);
    });
}

function packageKey(item: BundledPackage): string {
  return [item.name, item.version, item.inlinedInto ?? ""].join("\n");
}

/** Compares by code units, so the order does not depend on the locale of the machine. */
function compareKeys(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/**
 * Finds the third-party packages whose code is in a bundle. Workspace packages are left out: they
 * are the project's own code. A package that publishes one prebuilt file with other packages inside
 * (seen in the source map beside the file) adds those packages too.
 *
 * @param files - The source files the bundler put into the bundle, absolute or relative to `root`.
 * @param root - The folder that relative paths start from.
 * @returns The packages in a fixed order, each name and version once per carrier.
 */
export function findBundledPackages(
  files: readonly string[],
  root: string,
): readonly BundledPackage[] {
  const found = new Map<string, BundledPackage>();
  for (const file of files) {
    const path = resolve(root, file);
    const directory = packagePath(path)?.directory;
    if (directory === undefined) {
      continue;
    }
    const owner = describePackage(directory, undefined);
    for (const item of [owner, ...inlinedPackages(owner, path)]) {
      found.set(packageKey(item), item);
    }
  }
  return [...found.entries()]
    .sort(([left], [right]) => compareKeys(left, right))
    .map(([, item]) => item);
}
