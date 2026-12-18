import { describe, expect, it } from "vitest";

import { ENTRY_PLAN, checkEntryPlan, isEntryFile, isUnder } from "./entry-plan.js";
import { LOCALES_DIR, loadCatalogues } from "./load.js";

import type { EntryPlan } from "./entry-plan.js";
import type { SystemAccess } from "./system.js";

function loadedFrom(files: Readonly<Record<string, string>>): ReturnType<typeof loadCatalogues> {
  const system: SystemAccess = {
    listFiles: (): readonly string[] => Object.keys(files).map((name) => `${LOCALES_DIR}/${name}`),
    readTextFile: (path: string): string | undefined => files[path.slice(LOCALES_DIR.length + 1)],
    writeTextFile: (): void => {
      throw new Error("not expected");
    },
  };
  return loadCatalogues(system);
}

const FILES = {
  "en/common.json": '{"app":{"name":"x"}}',
  "en/device.monitor-l15.json": '{"name":"L"}',
};

describe("isUnder", () => {
  it("matches the key itself and the keys below it, not a key that only starts with its text", () => {
    expect(isUnder("a.b", "a.b")).toBe(true);
    expect(isUnder("a.b.c", "a.b")).toBe(true);
    expect(isUnder("a.bc", "a.b")).toBe(false);
    expect(isUnder("a", "a.b")).toBe(false);
  });
});

describe("isEntryFile", () => {
  const plan: EntryPlan = { namespaces: ["common", "device.monitorL15"], keys: [] };

  it("names the files of the planned namespaces, by the dotted namespace of the file name", () => {
    expect(isEntryFile(plan, "common.json")).toBe(true);
    expect(isEntryFile(plan, "device.monitor-l15.json")).toBe(true);
    expect(isEntryFile(plan, "control-panel.json")).toBe(false);
    expect(isEntryFile(plan, "device.json")).toBe(false);
    expect(isEntryFile(plan, "Bad.json")).toBe(false);
  });
});

describe("checkEntryPlan", () => {
  it("accepts a plan whose namespaces and keys exist in English", () => {
    const plan: EntryPlan = { namespaces: ["common"], keys: ["device.monitorL15.name"] };
    expect(checkEntryPlan(loadedFrom(FILES), plan)).toEqual([]);
  });

  it("reports a namespace without a file and a key that does not exist", () => {
    const plan: EntryPlan = { namespaces: ["landing"], keys: ["device.monitorC3.name"] };
    expect(checkEntryPlan(loadedFrom(FILES), plan).map((problem) => problem.message)).toEqual([
      'entry namespace "landing" has no catalogue file in en',
      'entry key "device.monitorC3.name" does not exist in en',
    ]);
  });

  it("has nothing to check without an English catalogue", () => {
    expect(checkEntryPlan(loadedFrom({ "cs/common.json": "{}" }), ENTRY_PLAN)).toEqual([]);
  });
});

describe("ENTRY_PLAN", () => {
  it("holds the namespaces of the landing page and the names of the five monitors", () => {
    expect(ENTRY_PLAN.namespaces).toEqual(["common", "landing"]);
    expect(ENTRY_PLAN.keys).toEqual([
      "device.monitorB8.name",
      "device.monitorC3.name",
      "device.monitorD3.name",
      "device.monitorG1.name",
      "device.monitorL15.name",
    ]);
  });
});
