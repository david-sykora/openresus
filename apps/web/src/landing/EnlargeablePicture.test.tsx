import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { createTranslator } from "@openresus/i18n";
import { entryCatalogues } from "@openresus/i18n/entry";

import { TranslatorContext } from "../i18n/translator-context.js";
import { EnlargeablePicture } from "./EnlargeablePicture.js";

import type { PictureSource } from "./pictures.js";

afterEach(() => {
  cleanup();
});

const SOURCE: PictureSource = {
  subject: "view",
  srcset: "/a-640.webp 640w, /a-1280.webp 1280w",
  src: "/a-640.webp",
  large: "/a-1800.webp",
  width: 1280,
  height: 800,
};

function renderPicture(locale = "en"): void {
  render(() => (
    <TranslatorContext.Provider value={createTranslator({ locale, catalogues: entryCatalogues })}>
      <EnlargeablePicture source={SOURCE} alt="Alt of the picture">
        <img src="/a-640.webp" alt="Alt of the picture" />
      </EnlargeablePicture>
    </TranslatorContext.Provider>
  ));
}

describe("EnlargeablePicture", () => {
  it("LL-31 LN-24 the picture is one button named Enlarge picture", () => {
    renderPicture();
    expect(screen.getByRole("button", { name: "Enlarge picture" })).toBeTruthy();
    cleanup();
    renderPicture("cs");
    expect(screen.getByRole("button", { name: "Zvětšit obrázek" })).toBeTruthy();
  });

  it("LL-31 LN-24 the alt text of the picture is the description of the button, which keeps the name of LN-24", () => {
    renderPicture();
    const button = screen.getByRole("button", { name: "Enlarge picture" });
    expect(button.getAttribute("aria-describedby")).not.toBeNull();
    const described = document.getElementById(button.getAttribute("aria-describedby") ?? "");
    expect(described?.textContent).toBe("Alt of the picture");
  });

  it("LL-31 LN-24 the 1800 px file is not in the page until the picture is activated", () => {
    renderPicture();
    expect(document.querySelector("[src*='1800']")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Enlarge picture" }));
    const dialog = screen.getByRole("dialog", { name: "Alt of the picture" });
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
    expect(dialog.querySelector("img")?.getAttribute("src")).toBe("/a-1800.webp");
  });

  it("LL-31 LN-24 Esc closes the dialog and the focus returns to the picture button", () => {
    renderPicture();
    const opener = screen.getByRole("button", { name: "Enlarge picture" });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.querySelector("[src*='1800']")).toBeNull();
  });

  it("LL-31 LN-24 the close button closes the dialog", () => {
    renderPicture("cs");
    fireEvent.click(screen.getByRole("button", { name: "Zvětšit obrázek" }));
    fireEvent.click(screen.getByRole("button", { name: "Zavřít" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("LL-24 the button carries a magnifier badge that is hidden from assistive technology and adds nothing to its name", () => {
    renderPicture();
    const button = screen.getByRole("button", { name: "Enlarge picture" });
    const badge = button.querySelector("[data-badge='magnifier']");
    expect(badge?.getAttribute("aria-hidden")).toBe("true");
    expect(badge?.querySelector("svg")).not.toBeNull();
    expect(badge?.textContent).toBe("");
  });
});
