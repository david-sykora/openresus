import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** A package to write into a temporary `node_modules` tree. */
export interface TestPackage {
  readonly name: string;
  readonly version?: string;
  readonly license?: string;
  readonly dependencies?: readonly string[];
  /** File names with their contents. */
  readonly files?: Readonly<Record<string, string>>;
}

/** Writes a file and the folders above it. */
export function writeTestFile(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/**
 * Writes a package into `<root>/node_modules` and returns its folder.
 *
 * @param root - The folder that gets the `node_modules` folder.
 * @param item - The package.
 */
export function writeTestPackage(root: string, item: TestPackage): string {
  const directory = join(root, "node_modules", item.name);
  const dependencies = Object.fromEntries((item.dependencies ?? []).map((name) => [name, "*"]));
  const manifest = {
    name: item.name,
    version: item.version ?? "1.0.0",
    ...(item.license === undefined ? {} : { license: item.license }),
    dependencies,
  };
  writeTestFile(join(directory, "package.json"), JSON.stringify(manifest));
  for (const [name, text] of Object.entries(item.files ?? {})) {
    writeTestFile(join(directory, name), text);
  }
  return directory;
}
