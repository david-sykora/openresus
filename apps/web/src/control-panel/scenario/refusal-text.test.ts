import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { refusalText } from "./refusal-text.js";

import type { CommandRefused } from "../client/instructor-session-client.js";

const UNSUPPORTED: CommandRefused = { ok: false, error: "conflict", message: "unsupportedMonitor" };

describe("refusalText (NT-13)", () => {
  it.each([
    ["en", "The monitor model of this training cannot run this scenario."],
    ["cs", "Model monitoru tohoto tréninku tento scénář nezvládne."],
    ["uk", "Модель монітора цього тренування не може виконати цей сценарій."],
  ] as const)("NT-13 says in %s that the monitor model cannot run the scenario", (locale, text) => {
    const { t } = createTranslator({ locale, catalogues });

    expect(refusalText(t, UNSUPPORTED, "select")).toBe(text);
    expect(refusalText(t, UNSUPPORTED, "other")).toBe(text);
  });

  it("NT-13 keeps the words of the other reasons", () => {
    const { t } = createTranslator({ locale: "en", catalogues });

    expect(refusalText(t, { ok: false, error: "conflict", message: "wrongPhase" }, "select")).toBe(
      "A scenario can be chosen only before the run starts.",
    );
    expect(
      refusalText(t, { ok: false, error: "conflict", message: "scenarioEnded" }, "other"),
    ).toBe("The scenario has already ended.");
  });
});
