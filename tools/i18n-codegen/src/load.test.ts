import { describe, expect, it } from "vitest";

import { LOCALES_DIR, loadCatalogues } from "./load.js";

import type { SystemAccess } from "./system.js";

function fakeSystem(files: Readonly<Record<string, string>>): SystemAccess {
  return {
    listFiles: (): readonly string[] => Object.keys(files).map((name) => `${LOCALES_DIR}/${name}`),
    readTextFile: (path: string): string | undefined => files[path.slice(LOCALES_DIR.length + 1)],
    writeTextFile: (): void => {
      throw new Error("not expected");
    },
  };
}

const COMMON = '{"app":{"name":"x"}}';

describe("loadCatalogues", () => {
  it("loads every locale folder and names keys after the file namespace", () => {
    const loaded = loadCatalogues(
      fakeSystem({
        "en/common.json": COMMON,
        "en/device.monitor-l15.json": '{"screen":{"title":"T"}}',
        "cs/common.json": COMMON,
      }),
    );
    expect(loaded.problems).toEqual([]);
    expect([...loaded.locales.keys()].sort()).toEqual(["cs", "en"]);
    expect([...(loaded.locales.get("en")?.entries.keys() ?? [])].sort()).toEqual([
      "common.app.name",
      "device.monitorL15.screen.title",
    ]);
  });

  it("lists the valid catalogue files for the generated import file", () => {
    const loaded = loadCatalogues(
      fakeSystem({
        "en/common.json": COMMON,
        "cs/common.json": COMMON,
        "en/Bad.json": COMMON,
        "EN/common.json": COMMON,
      }),
    );
    expect(loaded.files.map((file) => file.path)).toEqual([
      `${LOCALES_DIR}/cs/common.json`,
      `${LOCALES_DIR}/en/common.json`,
    ]);
    expect(loaded.files[1]).toEqual({
      locale: "en",
      fileName: "common.json",
      path: `${LOCALES_DIR}/en/common.json`,
    });
  });

  it("reports files that are not in a locale folder", () => {
    const loaded = loadCatalogues(
      fakeSystem({ "common.json": COMMON, "en/sub/deep.json": COMMON, "en/common.json": COMMON }),
    );
    expect(loaded.problems.map((problem) => problem.path)).toEqual([
      `${LOCALES_DIR}/common.json`,
      `${LOCALES_DIR}/en/sub/deep.json`,
    ]);
  });

  it("reports a locale folder that is not a canonical locale tag once", () => {
    const loaded = loadCatalogues(
      fakeSystem({
        "EN/common.json": COMMON,
        "EN/other.json": COMMON,
        "not a locale/a.json": COMMON,
      }),
    );
    expect(loaded.problems.map((problem) => problem.path)).toEqual([
      `${LOCALES_DIR}/EN`,
      `${LOCALES_DIR}/not a locale`,
    ]);
    expect(loaded.locales.size).toBe(0);
  });

  it("reports file names that cannot form a namespace", () => {
    const loaded = loadCatalogues(
      fakeSystem({ "en/Common.json": COMMON, "en/notes.txt": "x", "en/common.json": COMMON }),
    );
    expect(loaded.problems.map((problem) => problem.path)).toEqual([
      `${LOCALES_DIR}/en/Common.json`,
      `${LOCALES_DIR}/en/notes.txt`,
    ]);
    expect(loaded.locales.get("en")?.entries.size).toBe(1);
  });

  it("reports an invalid file inside the locale", () => {
    const loaded = loadCatalogues(fakeSystem({ "en/common.json": "{broken" }));
    expect(loaded.locales.get("en")?.problems.map((problem) => problem.path)).toEqual([
      `${LOCALES_DIR}/en/common.json`,
    ]);
  });

  it("reports a file that disappears between listing and reading", () => {
    const system: SystemAccess = {
      ...fakeSystem({ "en/common.json": COMMON }),
      readTextFile: (): undefined => undefined,
    };
    expect(loadCatalogues(system).locales.get("en")?.problems).toEqual([
      { path: `${LOCALES_DIR}/en/common.json`, message: "cannot be read" },
    ]);
  });
});
