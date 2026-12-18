import { describe, expect, it } from "vitest";

import { schemaChoiceValues } from "@openresus/device-sdk";
import { catalogues } from "@openresus/i18n";
import type { MessageTree, TranslationKey } from "@openresus/i18n";
import { MONITOR_L15_LANGUAGES } from "@openresus/protocol";

import {
  monitorL15SetupLabels,
  setupDerivedResultLabelKey,
  setupGroupLabelKey,
  setupOptionLabelKey,
} from "./setup-choice-labels.js";
import { monitorL15DerivedSetupValues } from "./setup-derived.js";
import { monitorL15SetupFields } from "./setup-fields.js";
import { SetupProfileSchema, factoryProfile } from "./setup-profile.js";

function textOf(tree: MessageTree, path: readonly string[]): string | undefined {
  const [head, ...rest] = path;
  if (head === undefined) {
    return undefined;
  }
  const child = new Map(Object.entries(tree)).get(head);
  if (typeof child === "string") {
    return rest.length === 0 ? child : undefined;
  }
  return child === undefined ? undefined : textOf(child, rest);
}

/** Whether the key has a text in both the English and the Czech catalogue. */
function isTranslated(key: TranslationKey | undefined): boolean {
  if (key === undefined) {
    return false;
  }
  const locales = new Map(Object.entries(catalogues));
  return MONITOR_L15_LANGUAGES.every((locale) => {
    const tree = locales.get(locale);
    return tree !== undefined && textOf(tree, key.split(".")) !== undefined;
  });
}

describe("MonitorL15 setup label lookups", () => {
  it("labels every group of the field descriptors in both languages", () => {
    const groups = new Set(monitorL15SetupFields.map((field) => field.group));
    expect(groups.size).toBe(14);
    for (const group of groups) {
      expect(isTranslated(setupGroupLabelKey(group)), group).toBe(true);
    }
    expect(setupGroupLabelKey("unknown")).toBeUndefined();
  });

  it("labels every result of the derived values in both languages", () => {
    for (const derived of monitorL15DerivedSetupValues) {
      const results = derived.shortcuts(factoryProfile).map((shortcut) => shortcut.value);
      expect(results.length).toBeGreaterThan(0);
      for (const result of results) {
        expect(isTranslated(setupDerivedResultLabelKey(derived.id, result)), result).toBe(true);
      }
      expect(isTranslated(derived.labelKey)).toBe(true);
    }
    expect(setupDerivedResultLabelKey("startMode", "unknown")).toBeUndefined();
    expect(setupDerivedResultLabelKey("other", "manual")).toBeUndefined();
  });

  it("labels the choices of every select and segmented field and the list items", () => {
    for (const field of monitorL15SetupFields) {
      for (const choice of schemaChoiceValues(SetupProfileSchema, field.path)) {
        expect(isTranslated(setupOptionLabelKey(field.path, choice)), field.path).toBe(true);
      }
    }
    for (const energy of factoryProfile.aed.energyProtocolJ) {
      expect(isTranslated(setupOptionLabelKey("aed.energyProtocolJ", energy))).toBe(true);
    }
    for (const eventKey of factoryProfile.events.eventKeys) {
      expect(isTranslated(setupOptionLabelKey("events.eventKeys", eventKey)), eventKey).toBe(true);
    }
    expect(setupOptionLabelKey("events.eventKeys", "notAnEvent")).toBeUndefined();
  });

  it("exposes the three lookups as one object for the device definition", () => {
    expect(monitorL15SetupLabels.option).toBe(setupOptionLabelKey);
    expect(monitorL15SetupLabels.group).toBe(setupGroupLabelKey);
    expect(monitorL15SetupLabels.derivedResult).toBe(setupDerivedResultLabelKey);
  });
});
