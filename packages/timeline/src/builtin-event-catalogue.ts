import { EventCatalogueSchema } from "@openresus/protocol";
import type { EventCatalogue } from "@openresus/protocol";

const IV_AND_IO = ["iv", "io"];

/**
 * The built-in event catalogue (id `builtin`): what an instructor can record with `recordEvent`.
 * Items are append-only: new items get a new id and raise the version, none is removed or
 * renamed (a test compares the ids with a reviewed list). The labels are the message keys
 * `controlPanel.events.item.<camelCaseId>` in the `control-panel` catalogues.
 *
 * - Drugs offer doses as a number and a unit (the first is the default; `formatDose` writes them
 *   in a language) and the routes `iv` and `io`; adrenaline also `im`, by which its dose of 0.5 mg
 *   is always recorded (anaphylaxis), and another drug also `im` and `in`. Recording a drug changes
 *   nothing on the patient: the run record only notes it.
 * - Calls: `ems-called` and `hems-called` are paired with the item that completes them.
 * - `other-drug` needs a name in `text`.
 */
export const BUILTIN_EVENT_CATALOGUE: EventCatalogue = EventCatalogueSchema.parse({
  id: "builtin",
  version: 2,
  items: [
    {
      id: "adrenaline",
      category: "drug",
      labelKey: "controlPanel.events.item.adrenaline",
      doses: [
        { amount: 1, unit: "mg" },
        { amount: 0.5, unit: "mg", route: "im" },
      ],
      routes: ["iv", "io", "im"],
    },
    {
      id: "amiodarone",
      category: "drug",
      labelKey: "controlPanel.events.item.amiodarone",
      doses: [
        { amount: 300, unit: "mg" },
        { amount: 150, unit: "mg" },
      ],
      routes: IV_AND_IO,
    },
    {
      id: "magnesium-sulfate",
      category: "drug",
      labelKey: "controlPanel.events.item.magnesiumSulfate",
      doses: [{ amount: 2, unit: "g" }],
      routes: IV_AND_IO,
    },
    {
      id: "crystalloid",
      category: "drug",
      labelKey: "controlPanel.events.item.crystalloid",
      doses: [
        { amount: 250, unit: "ml" },
        { amount: 500, unit: "ml" },
      ],
      routes: IV_AND_IO,
    },
    {
      id: "lidocaine",
      category: "drug",
      labelKey: "controlPanel.events.item.lidocaine",
      doses: [
        { amount: 100, unit: "mg" },
        { amount: 50, unit: "mg" },
      ],
      routes: IV_AND_IO,
    },
    {
      id: "atropine",
      category: "drug",
      labelKey: "controlPanel.events.item.atropine",
      doses: [
        { amount: 0.5, unit: "mg" },
        { amount: 1, unit: "mg" },
      ],
      routes: IV_AND_IO,
    },
    {
      id: "calcium-chloride",
      category: "drug",
      labelKey: "controlPanel.events.item.calciumChloride",
      doses: [{ amount: 10, unit: "ml", concentrationPercent: 10 }],
      routes: IV_AND_IO,
    },
    {
      id: "sodium-bicarbonate",
      category: "drug",
      labelKey: "controlPanel.events.item.sodiumBicarbonate",
      doses: [
        { amount: 50, unit: "ml", concentrationPercent: 8.4 },
        { amount: 100, unit: "ml", concentrationPercent: 8.4 },
      ],
      routes: IV_AND_IO,
    },
    {
      id: "other-drug",
      category: "drug",
      labelKey: "controlPanel.events.item.otherDrug",
      doses: [],
      routes: ["iv", "io", "im", "in"],
      freeText: true,
    },
    {
      id: "ems-called",
      category: "call",
      labelKey: "controlPanel.events.item.emsCalled",
      doses: [],
      routes: [],
      pairWith: "ems-arrived",
    },
    {
      id: "ems-arrived",
      category: "call",
      labelKey: "controlPanel.events.item.emsArrived",
      doses: [],
      routes: [],
    },
    {
      id: "hems-called",
      category: "call",
      labelKey: "controlPanel.events.item.hemsCalled",
      doses: [],
      routes: [],
      pairWith: "hems-arrived",
    },
    {
      id: "hems-arrived",
      category: "call",
      labelKey: "controlPanel.events.item.hemsArrived",
      doses: [],
      routes: [],
    },
    {
      id: "resus-team-called",
      category: "call",
      labelKey: "controlPanel.events.item.resusTeamCalled",
      doses: [],
      routes: [],
    },
    {
      id: "supraglottic-airway",
      category: "procedure",
      labelKey: "controlPanel.events.item.supraglotticAirway",
      doses: [],
      routes: [],
    },
    {
      id: "intubation",
      category: "procedure",
      labelKey: "controlPanel.events.item.intubation",
      doses: [],
      routes: [],
    },
    {
      id: "bag-mask-ventilation",
      category: "procedure",
      labelKey: "controlPanel.events.item.bagMaskVentilation",
      doses: [],
      routes: [],
    },
    {
      id: "iv-access",
      category: "procedure",
      labelKey: "controlPanel.events.item.ivAccess",
      doses: [],
      routes: [],
    },
    {
      id: "io-access",
      category: "procedure",
      labelKey: "controlPanel.events.item.ioAccess",
      doses: [],
      routes: [],
    },
    {
      id: "rosc",
      category: "state",
      labelKey: "controlPanel.events.item.rosc",
      doses: [],
      routes: [],
    },
    {
      id: "rhythm-check",
      category: "state",
      labelKey: "controlPanel.events.item.rhythmCheck",
      doses: [],
      routes: [],
    },
    {
      id: "pulse-check",
      category: "state",
      labelKey: "controlPanel.events.item.pulseCheck",
      doses: [],
      routes: [],
    },
    {
      id: "cpr-ended",
      category: "state",
      labelKey: "controlPanel.events.item.cprEnded",
      doses: [],
      routes: [],
    },
  ],
});
