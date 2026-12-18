import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { tasksButtonOf } from "./tasks-button-model.js";

import type { TaskGroupModel } from "./task-rows.js";

const cs = createTranslator({ locale: "cs", catalogues }).t;
const en = createTranslator({ locale: "en", catalogues }).t;
const uk = createTranslator({ locale: "uk", catalogues }).t;

function group(met: number, total: number): TaskGroupModel {
  return { met, total, rows: [] };
}

describe("MX-20 the model of the button Tasks m/n", () => {
  it("MX-20 counts the met and all tasks of the current phase in cs, en and uk", () => {
    expect(tasksButtonOf(cs, group(1, 4))).toEqual({
      label: "Úkoly",
      counts: "1/4",
      name: "Úkoly 1/4",
    });
    expect(tasksButtonOf(en, group(1, 4)).name).toBe("Tasks 1/4");
    expect(tasksButtonOf(uk, group(1, 4)).name).toBe("Завдання 1/4");
  });

  it("MX-20 shows the numbers at their limits: none met, all met, no task in the phase", () => {
    expect(tasksButtonOf(cs, group(0, 4)).counts).toBe("0/4");
    expect(tasksButtonOf(cs, group(4, 4)).counts).toBe("4/4");
    expect(tasksButtonOf(cs, group(0, 0)).counts).toBe("0/0");
  });

  it("MX-20 says only the word after the scenario ended", () => {
    expect(tasksButtonOf(cs, undefined)).toEqual({
      label: "Úkoly",
      counts: undefined,
      name: "Úkoly",
    });
    expect(tasksButtonOf(en, undefined).name).toBe("Tasks");
  });
});
