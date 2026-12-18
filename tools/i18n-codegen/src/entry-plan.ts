import { REFERENCE_LOCALE } from "./load.js";
import { namespaceFromFileName } from "./namespace.js";

import type { LoadedCatalogues } from "./load.js";
import type { Problem } from "./problem.js";

/**
 * What the landing page (the entry of the web app) needs from the catalogues. Everything else is
 * loaded with the first route that needs it.
 */
export interface EntryPlan {
  /** Namespaces whose files are part of the entry, dotted as in a key (`common`, `landing`). */
  readonly namespaces: readonly string[];
  /**
   * Keys or groups of keys of other namespaces that the entry needs (`controlPanel.ui.copy`,
   * `device.monitorL15.name`). The entry holds a copy of just these texts.
   */
  readonly keys: readonly string[];
}

/** The plan of this repository: the landing page uses `common`, `landing` and the names of the five monitors. */
export const ENTRY_PLAN: EntryPlan = {
  namespaces: ["common", "landing"],
  keys: [
    "device.monitorB8.name",
    "device.monitorC3.name",
    "device.monitorD3.name",
    "device.monitorG1.name",
    "device.monitorL15.name",
  ],
};

/** Whether `key` is `pick` or lies below it. */
export function isUnder(key: string, pick: string): boolean {
  return key === pick || key.startsWith(`${pick}.`);
}

/** Whether the catalogue file `fileName` belongs to the entry. */
export function isEntryFile(plan: EntryPlan, fileName: string): boolean {
  const namespace = namespaceFromFileName(fileName);
  return namespace !== undefined && plan.namespaces.includes(namespace.join("."));
}

/**
 * Reports the parts of the plan that name nothing in the reference catalogue, so a renamed or removed
 * key cannot silently leave the entry without it.
 */
export function checkEntryPlan(loaded: LoadedCatalogues, plan: EntryPlan): readonly Problem[] {
  const reference = loaded.locales.get(REFERENCE_LOCALE);
  if (reference === undefined) {
    return [];
  }
  const keys = [...reference.entries.keys()];
  const referenceFiles = loaded.files.filter((file) => file.locale === REFERENCE_LOCALE);
  const problems: Problem[] = [];
  for (const namespace of plan.namespaces) {
    if (
      !referenceFiles.some((file) =>
        isEntryFile({ namespaces: [namespace], keys: [] }, file.fileName),
      )
    ) {
      problems.push({
        path: "tools/i18n-codegen/src/entry-plan.ts",
        message: `entry namespace "${namespace}" has no catalogue file in ${REFERENCE_LOCALE}`,
      });
    }
  }
  for (const pick of plan.keys) {
    if (!keys.some((key) => isUnder(key, pick))) {
      problems.push({
        path: "tools/i18n-codegen/src/entry-plan.ts",
        message: `entry key "${pick}" does not exist in ${REFERENCE_LOCALE}`,
      });
    }
  }
  return problems;
}
