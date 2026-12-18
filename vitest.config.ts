import { existsSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";

import { configDefaults, defineConfig } from "vitest/config";

/** Folders of dependencies, output and local files: what stands in them is no project of this tree. */
const SKIPPED_FOLDERS: ReadonlySet<string> = new Set([
  "node_modules",
  "build",
  "dist",
  "coverage",
  "test-results",
  "playwright-report",
  "reference",
  "assets-src",
]);
const MIN_COVERAGE_PERCENT = 80;
/** The device template runs its tests but is not measured: it is example code that is never shipped. */
const TEMPLATE_DIR_NAME = "_template";
/** Test-only modules (`*.test-support.ts(x)`, docs/standards/testing.md) are not measured. */
const TEST_SUPPORT_GLOB = "**/*.test-support.{ts,tsx}";

interface CoverageThreshold {
  readonly lines: number;
  readonly functions: number;
  readonly branches: number;
  readonly statements: number;
}

const threshold: CoverageThreshold = {
  lines: MIN_COVERAGE_PERCENT,
  functions: MIN_COVERAGE_PERCENT,
  branches: MIN_COVERAGE_PERCENT,
  statements: MIN_COVERAGE_PERCENT,
};

function listFolders(parent: string): readonly string[] {
  return readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name);
}

/**
 * Every folder `<group>/<name>` with its own `vitest.config.ts`, for example `packages/kernel`.
 *
 * @throws {Error} If a package has no `vitest.config.ts`: its tests would be left out silently.
 */
function listProjects(): readonly string[] {
  const folders = listFolders(".")
    .filter((group) => !SKIPPED_FOLDERS.has(group))
    .flatMap((group) => listFolders(group).map((name) => join(group, name)));
  const isProject = (path: string): boolean => existsSync(join(path, "vitest.config.ts"));
  const missing = folders.filter(
    (path) => existsSync(join(path, "package.json")) && !isProject(path),
  );
  if (missing.length > 0) {
    throw new Error(`A package needs its own vitest.config.ts: ${missing.join(", ")}`);
  }
  return folders.filter(isProject);
}

const packageDirs = listProjects();
const measuredDirs = packageDirs.filter((dir) => basename(dir) !== TEMPLATE_DIR_NAME);

const perPackageThresholds = Object.fromEntries(
  measuredDirs.map((dir) => [`${dir}/src/**`, threshold]),
);

export default defineConfig({
  test: {
    projects: packageDirs.map((dir) => `${dir}/vitest.config.ts`),
    passWithNoTests: true,
    // A committed `.only` fails the run, also outside CI. Vitest gives this root value to the
    // root only; the package projects get it from `--allowOnly=false` in the `test` scripts.
    allowOnly: false,
    // Playwright journeys run with `pnpm e2e`, never under Vitest.
    exclude: [...configDefaults.exclude, "e2e/**"],
    coverage: {
      provider: "v8",
      include: measuredDirs.map((dir) => `${dir}/src/**/*.{ts,tsx}`),
      exclude: [
        "**/*.test.{ts,tsx}",
        TEST_SUPPORT_GLOB,
        "**/*.generated.ts",
        "**/index.ts",
        "**/*.d.ts",
      ],
      reporter: ["text-summary", "lcov"],
      thresholds: {
        ...threshold,
        ...perPackageThresholds,
      },
    },
  },
});
