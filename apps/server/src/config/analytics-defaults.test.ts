import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** The root of the repository, three folders above `apps/server/src/config`. */
const ROOT = join(import.meta.dirname, "..", "..", "..", "..");

function textOf(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

/** The lines of a file that are not comments and name an analytics variable. */
function activeAnalyticsLines(path: string): readonly string[] {
  return textOf(path)
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#") && line.includes("ANALYTICS_"));
}

describe("analytics is off by default everywhere (AN-12)", () => {
  it("AN-12 the Raspberry Pi environment file holds no ANALYTICS_ variable, not even in a comment", () => {
    expect(textOf("rpi/files/openresus/server.env")).not.toContain("ANALYTICS_");
  });

  it("AN-12 the container image sets no ANALYTICS_ variable", () => {
    expect(textOf("docker/Dockerfile")).not.toContain("ANALYTICS_");
  });

  it("AN-12 .env.example lists the three variables, each on one line and commented out", () => {
    const text = textOf(".env.example");
    for (const name of ["ANALYTICS_SCRIPT_URL", "ANALYTICS_WEBSITE_ID", "ANALYTICS_RECORDER_URL"]) {
      expect(text.split("\n").filter((line) => line.startsWith(`# ${name}=`))).toHaveLength(1);
    }
    expect(activeAnalyticsLines(".env.example")).toEqual([]);
  });

  it("AN-12 the Compose example mentions the variables only in a comment", () => {
    expect(textOf("docker/compose.example.yaml")).toContain("ANALYTICS_SCRIPT_URL");
    expect(activeAnalyticsLines("docker/compose.example.yaml")).toEqual([]);
  });

  it("AN-12 no other file of the image sources names an ANALYTICS_ variable", () => {
    for (const path of ["rpi/files/openresus/kiosk.env", "docker/Dockerfile"]) {
      expect(textOf(path)).not.toContain("ANALYTICS_");
    }
  });
});
