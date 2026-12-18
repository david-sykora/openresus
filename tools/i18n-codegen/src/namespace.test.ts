import { describe, expect, it } from "vitest";

import { namespaceFromFileName } from "./namespace.js";

describe("namespaceFromFileName", () => {
  it("maps a plain file name to one segment", () => {
    expect(namespaceFromFileName("common.json")).toEqual(["common"]);
  });

  it("camel-cases kebab segments", () => {
    expect(namespaceFromFileName("control-panel.json")).toEqual(["controlPanel"]);
  });

  it("splits dots into nested segments", () => {
    expect(namespaceFromFileName("device.monitor-l15.json")).toEqual(["device", "monitorL15"]);
  });

  it("rejects names that are not json files", () => {
    expect(namespaceFromFileName("common.txt")).toBeUndefined();
    expect(namespaceFromFileName("common")).toBeUndefined();
    expect(namespaceFromFileName(".json")).toBeUndefined();
  });

  it("rejects segments that are not lower-case kebab-case", () => {
    expect(namespaceFromFileName("Common.json")).toBeUndefined();
    expect(namespaceFromFileName("control_panel.json")).toBeUndefined();
    expect(namespaceFromFileName("a..b.json")).toBeUndefined();
    expect(namespaceFromFileName("1a.json")).toBeUndefined();
    expect(namespaceFromFileName("a-.json")).toBeUndefined();
  });
});
