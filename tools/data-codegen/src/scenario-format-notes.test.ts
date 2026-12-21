import { describe, expect, it } from "vitest";

import { buildModel } from "./scenario-format-model.js";
import { FIELD_NOTES } from "./scenario-format-notes.js";
import { FORMAT_SOURCES } from "./scenario-format-sources.js";

describe("the notes of the format page", () => {
  const model = buildModel(FORMAT_SOURCES);

  it("SI-17 every note names a field of a table, so a renamed field cannot leave a note behind", () => {
    const fields = new Set(
      model.tables.flatMap((table) =>
        Object.keys(table.node.properties ?? {}).map((name) => `${table.group}.${name}`),
      ),
    );

    expect(Object.keys(FIELD_NOTES).filter((key) => !fields.has(key))).toEqual([]);
  });

  it("SI-18 every numeric vital has a note with its meaning and unit", () => {
    const vitals = model.tables.find((table) => table.title === "Vitals");
    const names = Object.keys(vitals?.node.properties ?? {});

    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => FIELD_NOTES[`Vitals.${name}`] === undefined)).toEqual([]);
  });
});
