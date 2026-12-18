import { describe, expect, it } from "vitest";

import { checkKeyUsage, isKeySource } from "./key-usage.js";
import { LOCALES_DIR, loadCatalogues } from "./load.js";

import type { KeyUsagePlan } from "./key-usage.js";
import type { Problem } from "./problem.js";
import type { SystemAccess } from "./system.js";

const PLAN_FILE = "tools/plan.ts";

const EN_COMMON = JSON.stringify({
  app: { name: "OpenResus" },
  shown: "Shown",
  unused: "Unused",
  items: { one: "{count} item", other: "{count} items" },
  rhythm: { sinusRhythm: "Sinus rhythm", atrialFibrillation: "Atrial fibrillation" },
});

function systemOf(files: Readonly<Record<string, string>>): SystemAccess {
  const all = new Map(Object.entries(files));
  return {
    listFiles: (directory: string): readonly string[] =>
      [...all.keys()].filter((path) => path.startsWith(`${directory}/`)).sort(),
    readTextFile: (path: string): string | undefined => all.get(path),
    writeTextFile: (): void => {
      throw new Error("not expected");
    },
  };
}

function check(
  sources: Readonly<Record<string, string>>,
  plan: Partial<KeyUsagePlan> = {},
): readonly Problem[] {
  const system = systemOf({ [`${LOCALES_DIR}/en/common.json`]: EN_COMMON, ...sources });
  return checkKeyUsage({
    loaded: loadCatalogues(system),
    plan: {
      planFile: PLAN_FILE,
      sourceDirectories: ["apps"],
      dynamicPrefixes: [{ prefix: "common.rhythm.", reason: "built from the rhythm id" }],
      ...plan,
    },
    system,
  });
}

function unreadKeys(problems: readonly Problem[]): readonly string[] {
  return problems
    .filter((problem) => problem.message.includes("no source file reads this key"))
    .map((problem) => problem.message.slice(0, problem.message.indexOf(":")));
}

const READS_ALL = {
  "apps/web/src/a.ts": 't("common.app.name"); t("common.shown"); t("common.unused");',
  "apps/web/src/b.tsx": "<p>{t('common.items', { count })}</p>",
};

describe("checkKeyUsage", () => {
  it("is clean when every key is named in full or lies below a dynamic prefix", () => {
    expect(check(READS_ALL)).toEqual([]);
  });

  it("reports a key that no source file names, in the English file, with what to do", () => {
    const problems = check({ "apps/web/src/a.ts": 't("common.app.name"); t("common.items");' });
    expect(unreadKeys(problems)).toEqual(["common.shown", "common.unused"]);
    expect(problems[0]).toEqual({
      path: `${LOCALES_DIR}/en/common.json`,
      message: `common.shown: no source file reads this key; delete it, or list the prefix the code builds in ${PLAN_FILE}`,
    });
  });

  it("counts a plural message as read by its key, and a YAML data file as a reader", () => {
    const problems = check({
      "apps/web/src/a.ts": 't("common.app.name"); t("common.shown"); t("common.unused");',
      "apps/data/presets.yaml": "labelKey: common.items\n",
    });
    expect(problems).toEqual([]);
  });

  it("finds a key with dots around it, as at the end of a sentence in a comment", () => {
    const problems = check({
      "apps/web/src/a.ts": "// Reads common.app.name. Then ..common.shown and common.unused.",
      "apps/data/presets.yaml": "labelKey: common.items\n",
    });
    expect(problems).toEqual([]);
  });

  it("does not take a longer name or the start of a key for the key", () => {
    const problems = check({
      "apps/web/src/a.ts":
        't("common.app.name.long"); t("common.shownAgain"); t("common.unused"); t("common.items");',
    });
    expect(unreadKeys(problems)).toEqual(["common.app.name", "common.shown"]);
  });

  it("does not count a test, a catalogue, a generated catalogue file or an installed package", () => {
    const problems = check({
      "apps/web/src/a.ts": 't("common.app.name"); t("common.items");',
      "apps/web/src/a.test.ts": 't("common.shown");',
      "apps/web/node_modules/x/index.ts": 't("common.shown");',
      "apps/web/dist/index.ts": 't("common.unused");',
    });
    expect(unreadKeys(problems)).toEqual(["common.shown", "common.unused"]);
  });

  it("reads only the source folders of the plan", () => {
    const problems = check({
      "tools/a.ts": READS_ALL["apps/web/src/a.ts"],
      "apps/web/src/b.tsx": "",
    });
    expect(unreadKeys(problems)).toEqual([
      "common.app.name",
      "common.shown",
      "common.unused",
      "common.items",
    ]);
  });

  it("reports every key below a prefix once the prefix is removed from the plan", () => {
    const problems = check(READS_ALL, { dynamicPrefixes: [] });
    expect(unreadKeys(problems)).toEqual([
      "common.rhythm.sinusRhythm",
      "common.rhythm.atrialFibrillation",
    ]);
  });

  it("reports a prefix that matches no key, lacks a trailing dot or has no reason", () => {
    const problems = check(READS_ALL, {
      dynamicPrefixes: [
        { prefix: "common.rhythm.", reason: "built from the rhythm id" },
        { prefix: "common.gone.", reason: "built from an old id" },
        { prefix: "common.rhythm", reason: "no dot" },
        { prefix: "common.app.", reason: " " },
      ],
    });
    expect(problems).toEqual([
      {
        path: PLAN_FILE,
        message: 'dynamic prefix "common.gone." matches no catalogue key; remove it',
      },
      {
        path: PLAN_FILE,
        message: 'dynamic prefix "common.rhythm" needs a trailing dot and a reason',
      },
      {
        path: PLAN_FILE,
        message: 'dynamic prefix "common.app." needs a trailing dot and a reason',
      },
    ]);
  });

  it("leaves the report of a missing English catalogue to the catalogue check", () => {
    const system = systemOf({ [`${LOCALES_DIR}/cs/common.json`]: EN_COMMON });
    expect(
      checkKeyUsage({
        loaded: loadCatalogues(system),
        plan: {
          planFile: PLAN_FILE,
          sourceDirectories: ["apps"],
          dynamicPrefixes: [],
        },
        system,
      }),
    ).toEqual([]);
  });
});

describe("isKeySource", () => {
  it.each([
    "apps/web/src/App.tsx",
    "packages/timeline/src/fold.ts",
    "packages/physiology/data/rhythms/01-sinus.yaml",
    "devices/monitor-c3/data/menus.yml",
  ])("reads %s", (path) => {
    expect(isKeySource(path)).toBe(true);
  });

  it.each([
    "apps/web/src/App.test.tsx",
    "packages/i18n/src/catalogues.test.ts",
    "packages/i18n/locales/en/common.json",
    "packages/i18n/src/keys.generated.ts",
    "packages/i18n/src/entry-catalogues.generated.ts",
    "apps/web/node_modules/solid-js/index.ts",
    "apps/web/dist/assets/index.ts",
    "apps/web/src/styles/tokens.css",
    "apps/web/package.json",
  ])("skips %s", (path) => {
    expect(isKeySource(path)).toBe(false);
  });

  it("reads a generated file outside the catalogue package, such as a device layout", () => {
    expect(isKeySource("devices/monitor-l15/src/layout.generated.ts")).toBe(true);
  });
});
