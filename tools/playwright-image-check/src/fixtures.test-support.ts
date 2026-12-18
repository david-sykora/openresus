/**
 * A workflow with a `visual` job that runs in the given image (tests only).
 *
 * @param image - Value of the `image:` key, for example `mcr.microsoft.com/playwright:v1.64.0-noble`.
 * @returns The workflow text.
 */
export function workflowWithImage(image: string): string {
  return [
    "jobs:",
    "  visual:",
    "    runs-on: ubuntu-latest",
    "    container:",
    `      image: ${image}`,
    "      options: --ipc=host",
    "",
  ].join("\n");
}

/**
 * A root package file that pins `@playwright/test` (tests only).
 *
 * @param version - The version text to write, for example `1.64.0` or `^1.64.0`.
 * @returns The package file text.
 */
export function packageWithPlaywright(version: string): string {
  return JSON.stringify({ name: "root", devDependencies: { "@playwright/test": version } });
}

/** Workflow and package that agree (tests only). */
export const MATCHING_WORKFLOW = workflowWithImage("mcr.microsoft.com/playwright:v1.64.0-noble");
export const MATCHING_PACKAGE = packageWithPlaywright("1.64.0");
