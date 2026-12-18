import { describe, expect, it } from "vitest";

/**
 * The sources of `ui/` and its sub-folders as text, keyed by their path from this folder (`./Button.tsx`,
 * `./gallery/Gallery.tsx`). Vite reads them at build time, so the test needs no Node module (the web app's
 * dependency rules forbid them).
 */
const SOURCES = import.meta.glob<string>("./**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The areas of the app that the shared components must not depend on (LL-40), as folders next to `ui/`. */
const FORBIDDEN_AREAS = ["landing", "control-panel", "device-host"] as const;

/** Module specifiers: `from "x"`, a bare `import "x"` and a dynamic `import("x")`. */
const SPECIFIER_PATTERN = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;

/** A test or a test-only module, which production code does not import (TE-14). */
const TEST_FILE_PATTERN = /\.test(?:-support)?\.tsx?$/;

/** One import of a production module of `ui/` that reaches into a forbidden area. */
interface BoundaryViolation {
  readonly file: string;
  readonly specifier: string;
}

/** The module specifiers of a source text, in order. */
function specifiersOf(source: string): readonly string[] {
  return Array.from(source.matchAll(SPECIFIER_PATTERN), (match) => match[1] ?? "");
}

/**
 * Resolves a relative specifier written in `file` (a path from `ui/`) to a path from `ui/`: a leading
 * `..` is a step out of `ui/` into `src/`, so `../landing/links.js` becomes `../landing/links.js` and
 * `./Button.js` becomes `Button.js`.
 */
function resolveFrom(file: string, specifier: string): readonly string[] {
  const resolved = file
    .split("/")
    .slice(0, -1)
    .filter((part) => part !== ".");
  for (const part of specifier.split("/")) {
    if (part === "..") {
      if (resolved.length > 0 && resolved.at(-1) !== "..") {
        resolved.pop();
      } else {
        resolved.push("..");
      }
    } else if (part !== "." && part !== "") {
      resolved.push(part);
    }
  }
  return resolved;
}

/** Whether a resolved path is inside one of the forbidden folders next to `ui/`. */
function isForbidden(resolved: readonly string[]): boolean {
  const [out, area] = resolved;
  return out === ".." && FORBIDDEN_AREAS.some((forbidden) => forbidden === area);
}

/** The imports of `source`, written in `file` (a path from `ui/`), that point into a forbidden area. */
function violationsIn(file: string, source: string): readonly BoundaryViolation[] {
  return specifiersOf(source)
    .filter((specifier) => specifier.startsWith("."))
    .filter((specifier) => isForbidden(resolveFrom(file, specifier)))
    .map((specifier) => ({ file, specifier }));
}

describe("the shared components do not depend on an area of the app", () => {
  it("LL-40 no production module of ui/ imports landing/, control-panel/ or device-host/", () => {
    const entries = Object.entries(SOURCES).filter(([file]) => !TEST_FILE_PATTERN.test(file));
    const files = entries.map(([file]) => file);
    // The scan reads the folder: it must see the dialog and the gallery, or it would pass by reading nothing.
    expect(files.length).toBeGreaterThan(40);
    expect(files).toContain("./AboutDialog.tsx");
    expect(files.some((file) => file.startsWith("./gallery/"))).toBe(true);
    const violations = entries.flatMap(([file, source]) => violationsIn(file, source));
    expect(violations).toEqual([]);
  });

  it("LL-40 the scan finds a planted import of each area, in every import form", () => {
    const file = "./Planted.tsx";
    const source = [
      'import { a } from "../landing/links.js";',
      'import type { B } from "../control-panel/preparation/x.js";',
      'import "../device-host/services.js";',
      'const lazy = import("../landing/other.js");',
      'import { ok } from "./repository-link.js";',
      'import { solid } from "solid-js";',
    ].join("\n");
    expect(violationsIn(file, source).map((violation) => violation.specifier)).toEqual([
      "../landing/links.js",
      "../control-panel/preparation/x.js",
      "../device-host/services.js",
      "../landing/other.js",
    ]);
  });

  it("LL-40 a test or a test-only module is not scanned, and a nested import is resolved", () => {
    const nested = "./gallery/Sample.tsx";
    expect(violationsIn(nested, 'import { x } from "../../landing/links.js";')).toHaveLength(1);
    expect(violationsIn(nested, 'import { x } from "../Button.js";')).toHaveLength(0);
    expect(TEST_FILE_PATTERN.test("Button.test.tsx")).toBe(true);
    expect(TEST_FILE_PATTERN.test("contrast.test-support.ts")).toBe(true);
    expect(TEST_FILE_PATTERN.test("Button.tsx")).toBe(false);
  });
});
