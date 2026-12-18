import { catalogues, createTranslator } from "@openresus/i18n";
import type { Translator } from "@openresus/i18n";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { initialCo2Settings } from "../monitoring/co2-settings.js";
import { initialEcgSettings } from "../monitoring/ecg-settings.js";
import { initialSpo2Settings } from "../monitoring/spo2-settings.js";
import { SCREEN_THEME } from "./theme.js";

import type { EcgBlockContent } from "../machine/ecg-selectors.js";
import type { Box } from "./layout.js";
import type { PaletteColours } from "./palette.js";
import type { RowsInput } from "./wave-rows.js";

/** The full-colour palette and the high-contrast palette of the screen. */
export const FULL: PaletteColours = SCREEN_THEME.palettes.fullColour;
export const HIGH: PaletteColours = SCREEN_THEME.palettes.highContrast;

/** The translator of a locale of the catalogues. */
export function translator(locale: "en" | "cs" | "uk" = "en"): Translator {
  return createTranslator({ locale, catalogues });
}

/** A number attribute of an element; a missing attribute fails the test. */
export function numberAttribute(element: Element, name: string): number {
  const value = element.getAttribute(name);
  if (value === null) {
    throw new Error(`The element has no attribute ${name}`);
  }
  return Number(value);
}

/** The pixels a `rect` covers, both edges included, as `Box`. */
export function boxOfRect(element: Element): Box {
  const left = numberAttribute(element, "x");
  const top = numberAttribute(element, "y");
  return {
    left,
    top,
    right: left + numberAttribute(element, "width") - 1,
    bottom: top + numberAttribute(element, "height") - 1,
  };
}

/** The pixels the outer edge of a stroked `rect` covers (the stroke lies inside the box it was built from). */
export function outerBoxOfStroked(element: Element): Box {
  const half = numberAttribute(element, "stroke-width") / 2;
  const box = boxOfRect(element);
  return {
    left: box.left - half,
    top: box.top - half,
    right: box.right + half,
    bottom: box.bottom + half,
  };
}

/** The elements of a container by test id. */
export function allByTestId(container: Element, testId: string): readonly Element[] {
  return [...container.querySelectorAll(`[data-testid="${testId}"]`)];
}

/** The one element of a container by test id; none or several fail the test. */
export function byTestId(container: Element, testId: string): Element {
  const found = allByTestId(container, testId);
  if (found.length !== 1) {
    throw new Error(`Expected one element ${testId}, found ${String(found.length)}`);
  }
  const [only] = found;
  if (only === undefined) {
    throw new Error(`No element ${testId}`);
  }
  return only;
}

/** The one HTML element of a container by test id (a sweep layer, the overlay, the surface). */
export function htmlByTestId(container: Element, testId: string): HTMLElement {
  const element = byTestId(container, testId);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`The element ${testId} is not an HTML element`);
  }
  return element;
}

/** The element at an index of a list; a missing one fails the test. */
export function nthOf<TItem>(list: readonly TItem[], index: number): TItem {
  const item = list.at(index);
  if (item === undefined) {
    throw new Error(`No item at index ${String(index)}`);
  }
  return item;
}

/** The markup of an element as text, to compare two draws of the same view. */
export function markupOf(element: Element): string {
  return new XMLSerializer().serializeToString(element);
}

/** The HTML elements of a container by test id (the sweep canvases). */
export function allHtmlByTestId(container: Element, testId: string): readonly HTMLElement[] {
  return allByTestId(container, testId).filter(
    (element): element is HTMLElement => element instanceof HTMLElement,
  );
}

/** The ECG block of a device that has seen no beat and shows no `PVCs` line. */
export const NO_ECG_BLOCK: EcgBlockContent = { hr: undefined, heart: false, pvcs: undefined };

/**
 * What the rows read of the settings at a switch-on with a profile: its ECG, SpO2 and CO2 settings,
 * its notch frequency and no gain picked by `Auto` yet.
 *
 * @param profile - The profile in force.
 * @returns The input of `rowViewsOf`.
 */
export function ecgRowsOf(profile: MonitorD3SetupProfile): RowsInput {
  return {
    settings: initialEcgSettings(profile),
    spo2: initialSpo2Settings(profile),
    co2: initialCo2Settings(profile),
    notchHz: profile.ecg.notchHz,
    auto1: undefined,
    auto2: undefined,
  };
}
