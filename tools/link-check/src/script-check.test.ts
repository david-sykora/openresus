import { describe, expect, it } from "vitest";

import { findScriptProblems } from "./script-check.js";

const TRACKED: ReadonlySet<string> = new Set([
  "tools/verify-runner/src/main.ts",
  "e2e/docker/visual.sh",
  "e2e/journeys/a.spec.ts",
  "tools/landing-pictures/playwright.config.ts",
]);

function packageText(scripts: Readonly<Record<string, string>>): string {
  return JSON.stringify({ name: "x", scripts }, null, 2);
}

function messages(scripts: Readonly<Record<string, string>>): readonly string[] {
  return findScriptProblems(packageText(scripts), TRACKED).map((finding) => finding.message);
}

describe("findScriptProblems", () => {
  it("accepts scripts that name files and folders of the repository", () => {
    expect(
      messages({
        verify: "tsx tools/verify-runner/src/main.ts",
        visual: "bash e2e/docker/visual.sh --update-snapshots=all",
        e2e: "playwright test e2e/journeys",
        pictures: "playwright test -c tools/landing-pictures/playwright.config.ts",
        dev: "pnpm --filter @openresus/web dev",
        css: 'stylelint "**/*.css" --cache-location node_modules/.cache/x/',
        start: "node --env-file-if-exists=.env dist/server/bin/main.mjs",
      }),
    ).toEqual([]);
  });

  it("reports a script that names a file that is not in the repository", () => {
    expect(
      messages({ gone: "tsx tools/missing/src/main.ts", config: "prettier --config x.json ." }),
    ).toEqual([
      "the script gone names tools/missing/src/main.ts, which is not in the repository",
      "the script config names x.json, which is not in the repository",
    ]);
  });

  it("gives the line of the script", () => {
    const finding = findScriptProblems(packageText({ a: "echo", b: "tsx gone.ts" }), TRACKED)[0];
    expect(finding?.line).toBe(5);
  });

  it("reports a package.json that is not JSON or has no scripts table", () => {
    expect(findScriptProblems("{", TRACKED)).toHaveLength(1);
    expect(findScriptProblems('{"scripts": 3}', TRACKED)).toHaveLength(1);
    expect(findScriptProblems("{}", TRACKED)).toEqual([]);
  });
});
