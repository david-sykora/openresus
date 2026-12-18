import { describe, expect, it } from "vitest";

import { parseLayoutConfig } from "./config.js";
import { LayoutCodegenError } from "./errors.js";

const VALID = {
  svg: "assets/layout.svg",
  output: "src/layout.generated.ts",
  stage: { x: 0, y: 21.6, width: 1920 },
  imageElementId: "image1",
  elements: ["a", "b"],
};

function parse(content: unknown): ReturnType<typeof parseLayoutConfig> {
  return parseLayoutConfig(JSON.stringify(content), "devices/x/layout.config.json");
}

function failure(content: unknown): string {
  try {
    parse(content);
  } catch (error: unknown) {
    // The test only needs the message of the expected configuration error.
    if (error instanceof LayoutCodegenError) {
      return error.message;
    }
    throw error;
  }
  return "no error";
}

describe("parseLayoutConfig", () => {
  it("accepts a complete configuration", () => {
    expect(parse(VALID)).toEqual(VALID);
  });

  it("accepts a reference viewport width and rejects a width that is not positive", () => {
    expect(parse({ ...VALID, centredInWidth: 1920 }).centredInWidth).toBe(1920);
    expect(failure({ ...VALID, centredInWidth: 0 })).toMatch(/centredInWidth/);
  });

  it("rejects text that is not JSON and names the file", () => {
    expect(() => parseLayoutConfig("{", "devices/x/layout.config.json")).toThrow(
      /^devices\/x\/layout\.config\.json: invalid JSON/,
    );
  });

  it("rejects a missing field and names it", () => {
    expect(failure({ ...VALID, svg: undefined })).toMatch(/svg:/);
    expect(failure({ ...VALID, elements: undefined })).toMatch(/elements:/);
  });

  it("rejects unknown fields", () => {
    expect(failure({ ...VALID, extra: 1 })).toMatch(/Unrecognized key/);
    expect(failure({ ...VALID, stage: { ...VALID.stage, height: 5 } })).toMatch(/stage/);
  });

  it("rejects a non-positive or non-numeric stage width", () => {
    expect(failure({ ...VALID, stage: { ...VALID.stage, width: 0 } })).toMatch(/stage\.width/);
    expect(failure({ ...VALID, stage: { ...VALID.stage, width: -1 } })).toMatch(/stage\.width/);
    expect(failure({ ...VALID, stage: { ...VALID.stage, x: "0" } })).toMatch(/stage\.x/);
  });

  it("rejects an empty element list and empty IDs", () => {
    expect(failure({ ...VALID, elements: [] })).toMatch(/elements/);
    expect(failure({ ...VALID, elements: [""] })).toMatch(/elements\.0/);
    expect(failure({ ...VALID, imageElementId: "" })).toMatch(/imageElementId/);
  });

  it("rejects duplicate declared IDs", () => {
    expect(failure({ ...VALID, elements: ["a", "b", "a"] })).toMatch(
      /elements\.2: duplicate ID "a"/,
    );
  });

  it("rejects the image element among the hotspot elements", () => {
    expect(failure({ ...VALID, elements: ["a", "image1"] })).toMatch(/image element/);
  });

  it("rejects paths that leave the device folder", () => {
    for (const path of ["/etc/x", "../x", "a/../../x", "a\\b", "a//b", ""]) {
      expect(failure({ ...VALID, svg: path }), path).toMatch(/svg:/);
      expect(failure({ ...VALID, output: path }), path).toMatch(/output:/);
    }
  });

  it("reports every problem at once", () => {
    const message = failure({ ...VALID, svg: "../x", stage: { x: 0, y: 0, width: 0 } });
    expect(message).toMatch(/svg:/);
    expect(message).toMatch(/stage\.width/);
  });
});
