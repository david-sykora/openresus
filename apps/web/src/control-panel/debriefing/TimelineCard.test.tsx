import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { TranslatorContext } from "../../i18n/translator-context.js";
import { TimelineCard } from "./TimelineCard.js";

import type { TimelineModel } from "./timeline-model.js";

afterEach(() => {
  cleanup();
});

const MODEL: TimelineModel = {
  lengthMs: 150_000,
  rhythms: [
    { startMs: 0, endMs: 60_000, name: "Asystole", perfusing: false },
    { startMs: 60_000, endMs: 150_000, name: "Sinus rhythm", perfusing: true },
  ],
  cpr: [{ startMs: 10_000, endMs: 90_000 }],
  shocks: [{ atMs: 30_000, name: "" }],
  drugs: [{ atMs: 40_000, name: "Adrenaline" }],
  roscMs: 80_000,
  phases: [],
  overrides: [],
};

function card(model: TimelineModel | undefined, locale: "en" | "cs" = "en"): void {
  const translator = createTranslator({ locale, catalogues });
  render(() => (
    <TranslatorContext.Provider value={translator}>
      <TimelineCard model={model} />
    </TranslatorContext.Provider>
  ));
}

describe("CR-26 the timeline card", () => {
  it("CR-26 draws the four lanes, named rhythm spans, shock bolts, drug names and ROSC", () => {
    card(MODEL);
    expect(screen.getByRole("region", { name: "Run timeline" })).toBeTruthy();
    const drawing = screen.getByRole("img", {
      name: /^Run timeline: rhythm, CPR, shocks and drugs/u,
    });
    for (const lane of ["Rhythm", "CPR", "Shocks", "Drugs"]) {
      expect(drawing.textContent).toContain(lane);
    }
    expect(drawing.textContent).toContain("Asystole");
    expect(drawing.textContent).toContain("Sinus rhythm");
    expect(drawing.textContent).toContain("Adrenaline");
    expect(drawing.textContent).toContain("ROSC");
    expect(drawing.querySelectorAll("path[class*='bolt']")).toHaveLength(1);
    expect(drawing.querySelectorAll("rect[class*='rhythmOk']")).toHaveLength(1);
    expect(drawing.querySelectorAll("rect[class*='rhythmNo']")).toHaveLength(1);
    expect(drawing.querySelectorAll("rect[class*='cprBar']")).toHaveLength(1);
  });

  it("CR-26 labels the minute axis from 0:00 and scrolls sideways in a focusable group", () => {
    card(MODEL);
    const drawing = screen.getByRole("img");
    expect(drawing.textContent).toContain("0:00");
    expect(drawing.textContent).toContain("2:00");
    expect(screen.getByRole("group", { name: "Run timeline, scrolls sideways" }).tabIndex).toBe(0);
  });

  it("CR-26 says the run has not started without a model", () => {
    card(undefined);
    expect(screen.getByText("The run has not started yet.")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("CR-26 reads Czech", () => {
    card(MODEL, "cs");
    expect(screen.getByRole("region", { name: "Časová osa běhu" })).toBeTruthy();
    expect(screen.getByRole("img").textContent).toContain("Výboje");
  });
});
