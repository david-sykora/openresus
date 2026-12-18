import type { EventCatalogueItem } from "@openresus/protocol";
import { BUILTIN_EVENT_CATALOGUE } from "@openresus/timeline";

/** How many drug items have a row of their own in the sheet: the first four of the catalogue. */
export const QUICK_DRUG_COUNT = 4;

/** The calls in the 2 x 2 grid, row by row. */
const CALL_GRID_IDS: readonly string[] = [
  "ems-called",
  "ems-arrived",
  "hems-called",
  "hems-arrived",
];

/** The procedures and states that have a tile of their own; the rest is behind "More procedures…". */
const PROCEDURE_GRID_IDS: readonly string[] = [
  "supraglottic-airway",
  "intubation",
  "bag-mask-ventilation",
  "iv-access",
  "io-access",
  "rosc",
];

/** What the sheet offers, taken from the event catalogue. */
export interface SheetLayout {
  /** A row each: the first four drugs of the catalogue. */
  readonly quickDrugs: readonly EventCatalogueItem[];
  /** The further drugs, offered in the catalogue dialog. */
  readonly furtherDrugs: readonly EventCatalogueItem[];
  /** The drug that needs a name of its own, `other-drug`. */
  readonly customDrug: EventCatalogueItem | undefined;
  /** The four calls of the 2 x 2 grid. */
  readonly callGrid: readonly EventCatalogueItem[];
  /** The calls under the grid, a full-width tile each. */
  readonly wideCalls: readonly EventCatalogueItem[];
  /** The procedures and states with a tile of their own. */
  readonly procedures: readonly EventCatalogueItem[];
  /** The other procedures and states, behind "More procedures…". */
  readonly furtherProcedures: readonly EventCatalogueItem[];
}

function present(ids: readonly string[]): readonly EventCatalogueItem[] {
  return ids.flatMap((id) => BUILTIN_EVENT_CATALOGUE.items.filter((item) => item.id === id));
}

/**
 * Sorts the built-in event catalogue into the places of the sheet. The first four drug items (not
 * the one that needs a name) get a row; the other drugs are in the catalogue dialog; calls and
 * procedures follow the layout of the sheet; every procedure and state item that has no tile is
 * behind "More procedures…", so nothing the catalogue can record is out of reach.
 */
export function sheetLayout(): SheetLayout {
  const items = BUILTIN_EVENT_CATALOGUE.items;
  const drugs = items.filter((item) => item.category === "drug" && item.freeText !== true);
  const calls = items.filter((item) => item.category === "call");
  return {
    quickDrugs: drugs.slice(0, QUICK_DRUG_COUNT),
    furtherDrugs: drugs.slice(QUICK_DRUG_COUNT),
    customDrug: items.find((item) => item.freeText === true),
    callGrid: present(CALL_GRID_IDS),
    wideCalls: calls.filter((item) => !CALL_GRID_IDS.includes(item.id)),
    procedures: present(PROCEDURE_GRID_IDS),
    furtherProcedures: items.filter(
      (item) =>
        (item.category === "procedure" || item.category === "state") &&
        !PROCEDURE_GRID_IDS.includes(item.id),
    ),
  };
}
