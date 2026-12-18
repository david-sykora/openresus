import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LicenseCheckError } from "./errors.js";
import { createSystemAccess } from "./system.js";

/** Tests that start pnpm can be slow on a loaded machine (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

const EMPTY_LOCKFILE = `lockfileVersion: '9.0'

settings:
  autoInstallPeers: true
  excludeLinksFromLockfile: false

importers:

  .: {}
`;

describe("createSystemAccess (integration with pnpm)", { timeout: PROCESS_TIMEOUT_MS }, () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "license-check-"));
    writeFileSync(join(root, "package.json"), '{"name":"fixture","version":"1.0.0"}');
    writeFileSync(join(root, "tracked.txt"), "content");
  }, PROCESS_TIMEOUT_MS);

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  }, PROCESS_TIMEOUT_MS);

  it("exposes the repository root", () => {
    expect(createSystemAccess(root).repositoryRoot).toBe(root);
  });

  it("reads text files relative to the root and returns undefined when missing", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("tracked.txt")).toBe("content");
    expect(system.readTextFile("missing.txt")).toBeUndefined();
  });

  it("returns the output of pnpm licenses list", () => {
    writeFileSync(join(root, "pnpm-lock.yaml"), EMPTY_LOCKFILE);
    expect(createSystemAccess(root).listLicenses()).toContain("No licenses in packages found");
  });

  it("reports pnpm's own message when the lockfile is missing", () => {
    expect(() => createSystemAccess(root).listLicenses()).toThrow(LicenseCheckError);
    expect(() => createSystemAccess(root).listLicenses()).toThrow(/ERR_PNPM_LICENSES_NO_LOCKFILE/);
  });

  it("reports a failure to start pnpm in a missing directory", () => {
    const missing = join(root, "does-not-exist");
    expect(() => createSystemAccess(missing).listLicenses()).toThrow(/failed/);
  });
});
