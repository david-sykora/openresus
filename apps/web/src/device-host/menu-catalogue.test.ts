import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

/** The keys of the menu that have no placeholder; `confirmText` has `{code}` and is tested on its own. */
type PlainMenuKey =
  | "button"
  | "title"
  | "close"
  | "sound"
  | "soundOn"
  | "soundOff"
  | "changeDevice"
  | "home"
  | "leave"
  | "homeTitle"
  | "leaveTitle"
  | "back"
  | "homeConfirm"
  | "leaveConfirm"
  | "leftTitle"
  | "rejoin";

/** The full key of a menu text. */
function menuKey(name: PlainMenuKey): `common.deviceHost.menu.${PlainMenuKey}` {
  return `common.deviceHost.menu.${name}`;
}

/** The texts of the menu per language (DM-14). */
const MENU_TEXTS = {
  cs: [
    ["button", "Menu"],
    ["title", "Menu"],
    ["close", "Zavřít"],
    ["sound", "Zvuk"],
    ["soundOn", "Zapnuto"],
    ["soundOff", "Vypnuto"],
    ["changeDevice", "Změnit zařízení"],
    ["home", "Hlavní stránka"],
    ["leave", "Opustit trénink"],
    ["homeTitle", "Odejít na hlavní stránku?"],
    ["leaveTitle", "Opustit trénink?"],
    ["back", "Zpět"],
    ["homeConfirm", "Odejít"],
    ["leaveConfirm", "Opustit"],
    ["leftTitle", "Odpojeno od tréninku"],
    ["rejoin", "Připojit znovu"],
  ],
  en: [
    ["button", "Menu"],
    ["title", "Menu"],
    ["close", "Close"],
    ["sound", "Sound"],
    ["soundOn", "On"],
    ["soundOff", "Off"],
    ["changeDevice", "Change device"],
    ["home", "Home page"],
    ["leave", "Leave training"],
    ["homeTitle", "Go to the home page?"],
    ["leaveTitle", "Leave the training?"],
    ["back", "Back"],
    ["homeConfirm", "Leave"],
    ["leaveConfirm", "Leave"],
    ["leftTitle", "Disconnected from the training"],
    ["rejoin", "Join again"],
  ],
  uk: [
    ["button", "Меню"],
    ["title", "Меню"],
    ["close", "Закрити"],
    ["sound", "Звук"],
    ["soundOn", "Увімкнено"],
    ["soundOff", "Вимкнено"],
    ["changeDevice", "Змінити пристрій"],
    ["home", "Головна сторінка"],
    ["leave", "Вийти з тренування"],
    ["homeTitle", "Перейти на головну сторінку?"],
    ["leaveTitle", "Вийти з тренування?"],
    ["back", "Назад"],
    ["homeConfirm", "Вийти"],
    ["leaveConfirm", "Вийти"],
    ["leftTitle", "Від’єднано від тренування"],
    ["rejoin", "Під’єднатися знову"],
  ],
} as const;

/** The sentence with the code, per language (DM-14). */
const CONFIRM_TEXTS = {
  cs: "Tento monitor se od tréninku odpojí. Vrátit se můžete kódem AB3K9Q.",
  en: "This monitor will disconnect from the training. You can come back with the code AB3K9Q.",
  uk: "Цей монітор від’єднається від тренування. Повернутися можна з кодом AB3K9Q.",
} as const;

describe("the device menu catalogue", () => {
  for (const [locale, entries] of Object.entries(MENU_TEXTS)) {
    it(`DM-14 has every text of the menu in ${locale}`, () => {
      const translator = createTranslator({ locale, catalogues });
      const found = entries.map(([key]) => translator.t(menuKey(key)));
      expect(found).toEqual(entries.map(([, text]) => text));
    });
  }

  for (const [locale, sentence] of Object.entries(CONFIRM_TEXTS)) {
    it(`DM-14 has the confirmation sentence with the code in ${locale}`, () => {
      const translator = createTranslator({ locale, catalogues });
      expect(translator.t("common.deviceHost.menu.confirmText", { code: "AB3K9Q" })).toBe(sentence);
    });
  }
});
