import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { discardNotice } from "./draft-notice.js";

import type { DiscardReason } from "./draft-model.js";

const REASONS: readonly DiscardReason[] = ["phase", "rhythm", "ended"];

const TEXTS = {
  cs: [
    "Neodeslané změny zahozeny: změnila se fáze.",
    "Neodeslané změny zahozeny: změnil se rytmus.",
    "Neodeslané změny zahozeny: běh skončil.",
  ],
  en: [
    "Unsent changes discarded: the phase changed.",
    "Unsent changes discarded: the rhythm changed.",
    "Unsent changes discarded: the run ended.",
  ],
  uk: [
    "Невідправлені зміни скасовано: фаза змінилася.",
    "Невідправлені зміни скасовано: ритм змінився.",
    "Невідправлені зміни скасовано: прогін завершено.",
  ],
} as const;

describe("the notice of a discard of the drafts (MX-57)", () => {
  it.each([
    ["cs", TEXTS.cs],
    ["en", TEXTS.en],
    ["uk", TEXTS.uk],
  ] as const)(
    "MX-57 says why in %s: the phase, the rhythm, the end of the run",
    (locale, texts) => {
      const { t } = createTranslator({ locale, catalogues });
      expect(REASONS.map((reason) => discardNotice(t, reason))).toEqual(texts);
    },
  );
});
