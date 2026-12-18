import { describe, expect, it } from "vitest";
import { z } from "zod";

import { loadEntries } from "./load-entries.js";
import { createMemorySystem } from "./memory-system.test-support.js";

const EntrySchema = z.strictObject({ id: z.string(), count: z.number().min(0) });

describe("loadEntries", () => {
  it("reads the YAML files of a folder in file name order, ignoring comments", () => {
    const system = createMemorySystem({
      "data/b.yaml": "- { id: third, count: 3 }\n",
      "data/a.yaml":
        "# Source: a reference.\n- { id: first, count: 1 }\n- { id: second, count: 2 }\n",
      "data/notes.txt": "not yaml",
    });

    const result = loadEntries(system, "data", EntrySchema);

    expect(result.problems).toEqual([]);
    expect(result.entries.map((entry) => entry.id)).toEqual(["first", "second", "third"]);
  });

  it("reports a folder without YAML files", () => {
    const system = createMemorySystem({ "data/notes.txt": "not yaml" });

    expect(loadEntries(system, "data", EntrySchema).problems).toEqual([
      "data: no .yaml files found",
    ]);
    expect(loadEntries(system, "missing", EntrySchema).problems).toEqual([
      "missing: no .yaml files found",
    ]);
  });

  it("reports invalid YAML with the file and the position, and goes on with the other files", () => {
    const system = createMemorySystem({
      "data/a.yaml": "- { id: first, count: [\n",
      "data/b.yaml": "- { id: second, count: 2 }\n",
    });

    const result = loadEntries(system, "data", EntrySchema);

    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatch(/^data\/a\.yaml: invalid YAML: .+line \d+/u);
    expect(result.entries.map((entry) => entry.id)).toEqual(["second"]);
  });

  it("reports a duplicate key as invalid YAML", () => {
    const system = createMemorySystem({ "data/a.yaml": "- id: first\n  id: again\n  count: 1\n" });

    expect(loadEntries(system, "data", EntrySchema).problems[0]).toMatch(
      /^data\/a\.yaml: invalid YAML: /u,
    );
  });

  it("reports a file that is not a list and an empty file", () => {
    const system = createMemorySystem({
      "data/a.yaml": "id: first\ncount: 1\n",
      "data/b.yaml": "",
    });

    const result = loadEntries(system, "data", EntrySchema);

    expect(result.problems).toEqual([
      "data/a.yaml: the file must be a list of entries",
      "data/b.yaml: the file must be a list of entries",
    ]);
    expect(result.entries).toEqual([]);
  });

  it("rejects a custom tag instead of constructing anything from it", () => {
    const system = createMemorySystem({ "data/a.yaml": "- !!js/function 'function () {}'\n" });

    const result = loadEntries(system, "data", EntrySchema);

    expect(result.problems[0]).toMatch(/^data\/a\.yaml: invalid YAML: Unresolved tag/u);
    expect(result.entries).toEqual([]);
  });

  it("names the entry and the field of a schema violation", () => {
    const system = createMemorySystem({
      "data/a.yaml":
        "- { id: first, count: -1 }\n- { count: 2 }\n- { id: third, count: 3, extra: 1 }\n",
    });

    const result = loadEntries(system, "data", EntrySchema);

    expect(result.problems[0]).toMatch(/^data\/a\.yaml: entry 1 \(first\): count: /u);
    expect(result.problems[1]).toMatch(/^data\/a\.yaml: entry 2: id: /u);
    expect(result.problems[2]).toMatch(/^data\/a\.yaml: entry 3 \(third\): /u);
    expect(result.entries).toEqual([]);
  });

  it("names an entry that is not a mapping by its number only", () => {
    const system = createMemorySystem({ "data/a.yaml": "- 5\n- [1, 2]\n" });

    const problems = loadEntries(system, "data", EntrySchema).problems;

    expect(problems[0]).toMatch(/^data\/a\.yaml: entry 1: /u);
    expect(problems[1]).toMatch(/^data\/a\.yaml: entry 2: /u);
  });
});
