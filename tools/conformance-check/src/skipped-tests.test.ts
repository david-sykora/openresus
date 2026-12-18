import { describe, expect, it } from "vitest";

import { blankSkippedTestTitles } from "./skipped-tests.js";

/** Builds a test call without writing the call syntax literally in this file. */
function call(name: string, title: string, body = "() => {}"): string {
  return `${name}("${title}", ${body});`;
}

const ID = "L15-AED-001";

describe("blankSkippedTestTitles", () => {
  it("keeps the title of a test that runs", () => {
    const text = [call("it", `${ID} runs`), call("test.only", `${ID} focused`)].join("\n");
    expect(blankSkippedTestTitles(text)).toBe(text);
  });

  it("blanks the title of a skipped test and keeps the layout of the file", () => {
    const text = `before\n${call("it.skip", `${ID} skipped`)}\nafter`;
    const blanked = blankSkippedTestTitles(text);
    expect(blanked).not.toContain(ID);
    expect(blanked).toHaveLength(text.length);
    expect(blanked.split("\n")).toHaveLength(3);
    expect(blanked).toContain("before");
    expect(blanked).toContain("after");
  });

  it("blanks todo and fixme tests and the skipped spellings of the test functions", () => {
    for (const name of ["it.todo", "test.todo", "test.fixme", "xit", "xtest", "xdescribe"]) {
      expect(blankSkippedTestTitles(call(name, `${ID} not run`))).not.toContain(ID);
    }
  });

  it("blanks a test that has a title and no callback, which Vitest treats as todo", () => {
    const text = `it("${ID} pending");\nit(\n  "${ID} also pending",\n);`;
    expect(blankSkippedTestTitles(text)).not.toContain(ID);
  });

  it("blanks the tests nested in a skipped suite but not the suite's sibling", () => {
    const inner = call("it", `${ID} inside`);
    const suite = `describe.skip("suite", () => {\n  ${inner}\n});`;
    const sibling = call("it", `${ID} outside`);
    const blanked = blankSkippedTestTitles(`${suite}\n${sibling}`);
    expect(blanked.split(ID)).toHaveLength(2);
    expect(blanked).toContain(`${ID} outside`);
    expect(blanked).not.toContain(`${ID} inside`);
  });

  it("blanks the title of a skipped each call and of a nested each call", () => {
    const skippedEach = `it.skip.each([1, 2])("${ID} %s", () => {});`;
    const nested = `describe.skip.each([1])("suite %s", () => {\n  it("${ID} nested", () => {});\n});`;
    expect(blankSkippedTestTitles(`${skippedEach}\n${nested}`)).not.toContain(ID);
  });

  it("keeps a running test next to skipped ones in the same suite", () => {
    const text = [
      'describe("suite", () => {',
      `  ${call("it.skip", `${ID} one`)}`,
      `  ${call("it", `${ID} two`)}`,
      "});",
    ].join("\n");
    const blanked = blankSkippedTestTitles(text);
    expect(blanked).toContain(`${ID} two`);
    expect(blanked).not.toContain(`${ID} one`);
  });

  it("leaves text without test calls alone", () => {
    const text = `// ${ID}\nconst a = "${ID}";`;
    expect(blankSkippedTestTitles(text)).toBe(text);
  });
});
