import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const SERVER_ROOT = fileURLToPath(new URL("..", import.meta.url));
const README = readFileSync(`${SERVER_ROOT}README.md`, "utf8");

describe("apps/server/README.md", () => {
  it.each([
    "src/config",
    "src/http",
    "src/domain",
    "src/security",
    "src/storage",
    "src/realtime",
    "src/runtime",
  ])("documents the folder %s", (folder) => {
    const name = folder.replace("src/", "");
    const listed = README.split("\n").some((line) => line.trimStart().startsWith(`${name}/`));
    expect(listed).toBe(true);
  });

  it.each([
    "src/config",
    "src/http",
    "src/domain",
    "src/security",
    "src/storage",
    "src/realtime",
    "src/runtime",
  ])("describes a folder that exists: %s", (folder) => {
    expect(existsSync(`${SERVER_ROOT}${folder}`)).toBe(true);
  });

  it("explains how to start the server", () => {
    expect(README).toContain("pnpm dev:server");
    expect(README).toContain("/api/health");
  });

  it.each([
    "POST /api/sessions",
    "GET /api/sessions/:code/public",
    "GET /api/sessions/:id",
    "SESSION_RETENTION_DAYS",
  ])("documents the sessions behaviour: %s", (text) => {
    expect(README).toContain(text);
  });
});
