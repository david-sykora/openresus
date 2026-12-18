import { describe, expect, it } from "vitest";

import { parseSetupView, setupViewQuery } from "./setup-view.js";

describe("SX-56 setup view query", () => {
  it("SX-56 shows the page without a query", () => {
    expect(parseSetupView({})).toEqual({ kind: "main" });
  });

  it("SX-56 reads More from view=more and nothing else", () => {
    expect(parseSetupView({ view: "more" })).toEqual({ kind: "more" });
  });

  it("SX-56 shows the page, without an error, for `view=scenario` and `view=preview`", () => {
    expect(parseSetupView({ view: "scenario" })).toEqual({ kind: "main" });
    expect(parseSetupView({ view: "preview" })).toEqual({ kind: "main" });
    expect(parseSetupView({ view: "preview", scenario: "als-adult" })).toEqual({ kind: "main" });
    expect(parseSetupView({ view: "preview", scenario: ["a", "b"] })).toEqual({ kind: "main" });
  });

  it("SX-56 falls back to the page for an unknown view, without an error", () => {
    expect(parseSetupView({ view: "settings" })).toEqual({ kind: "main" });
    expect(parseSetupView({ view: "" })).toEqual({ kind: "main" });
    expect(parseSetupView({ view: "MORE" })).toEqual({ kind: "main" });
    expect(parseSetupView({ view: "more " })).toEqual({ kind: "main" });
  });

  it("SX-56 falls back to the page for a repeated view parameter, also when one of them is more", () => {
    expect(parseSetupView({ view: ["more", "more"] })).toEqual({ kind: "main" });
    expect(parseSetupView({ view: ["scenario", "more"] })).toEqual({ kind: "main" });
  });

  it("SX-56 ignores unrelated parameters", () => {
    expect(parseSetupView({ view: "more", scenario: "als-adult", other: "1" })).toEqual({
      kind: "more",
    });
    expect(parseSetupView({ other: "more" })).toEqual({ kind: "main" });
  });

  it("SX-56 writes the query of each view so that it reads back as the same view", () => {
    const views = [{ kind: "main" }, { kind: "more" }] as const;
    expect(views.map((view) => setupViewQuery(view))).toEqual(["", "?view=more"]);
    for (const view of views) {
      const params = Object.fromEntries(new URLSearchParams(setupViewQuery(view)));
      expect(parseSetupView(params)).toEqual(view);
    }
  });
});
