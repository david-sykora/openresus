import { ScenarioListItemSchema } from "@openresus/scenario-engine/authoring";
import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { ScenarioDetailSchema } from "../client/scenario-catalogue.js";

import type { ScenarioCatalogue, ScenarioDetail } from "../client/scenario-catalogue.js";

/** One scenario of the list of `GET /api/scenarios`; fields can be replaced. */
export function listItemOf(
  id: string,
  overrides: Readonly<Record<string, unknown>> = {},
): ScenarioListItem {
  return ScenarioListItemSchema.parse({
    id,
    version: 1,
    title: id,
    summary: "Příběh pacienta.",
    category: "arrest",
    patientGroup: "adult",
    patient: { sex: "male", ageYears: 62, weightKg: 80 },
    estimatedMinutes: 25,
    phaseCount: 3,
    taskCount: 9,
    autoTaskCount: 3,
    phaseTitles: ["VF – 1. cyklus", "ROSC", "Asystolie"],
    deteriorationPhaseTitles: ["Asystolie"],
    deviceActions: [],
    ...overrides,
  });
}

/** A scenario of `GET /api/scenarios/:id`: three phases, the last a branch; fields can be replaced. */
export function detailOf(
  id: string,
  overrides: Readonly<Record<string, unknown>> = {},
): ScenarioDetail {
  return ScenarioDetailSchema.parse({
    id,
    version: 1,
    title: id,
    summary: "Příběh pacienta.",
    briefing: "Muž se zhroutil, svědci volají 155.",
    category: "arrest",
    patientGroup: "adult",
    patient: { sex: "male", ageYears: 62, weightKg: 80 },
    clock: "od kolapsu",
    transitionMode: "auto",
    estimatedMinutes: 25,
    keyTasks: ["first-shock", "twelve-lead"],
    phases: [
      {
        id: "vf-first-cycle",
        title: "VF – 1. cyklus",
        description: "Fibrilace komor.",
        deterioration: false,
        rhythmId: "vf-coarse",
        tasks: [{ id: "first-shock", label: "První výboj" }],
        transitions: [{ to: "rosc", label: "Výboj", source: "monitor", deterioration: false }],
      },
      {
        id: "rosc",
        title: "ROSC",
        description: "Obnovený oběh.",
        deterioration: false,
        rhythmId: "sinus",
        tasks: [],
        transitions: [],
      },
      {
        id: "asystole",
        title: "Asystolie",
        description: "Bez výboje.",
        deterioration: true,
        rhythmId: "asystole",
        tasks: [],
        transitions: [],
      },
    ],
    extraTasks: [
      {
        id: "communication",
        title: "Komunikace",
        tasks: [{ id: "twelve-lead", label: "12svodové EKG" }],
      },
    ],
    ...overrides,
  });
}

/** The catalogue of a test: the scenarios it lists, with a detail for each. */
export function catalogueOf(
  items: readonly ScenarioListItem[],
  details: readonly ScenarioDetail[] = items.map((item) => detailOf(item.id)),
): ScenarioCatalogue {
  return {
    list: () => Promise.resolve(items),
    detail: (scenarioId) => Promise.resolve(details.find((detail) => detail.id === scenarioId)),
  };
}

/** The scenarios of the setup tests: two adult ones, a child and one in a category of its own. */
export const SETUP_ITEMS: readonly ScenarioListItem[] = [
  listItemOf("als-adult", {
    title: "ALS dospělý",
    summary: "Muž (62) se zhroutil při námaze. Fibrilace komor, ROSC a předání.",
  }),
  listItemOf("post-rosc-adult", {
    title: "Po ROSC dospělý",
    summary: "Péče po obnovení oběhu.",
    category: "postRosc",
    taskCount: 6,
    autoTaskCount: 1,
    phaseCount: 3,
    estimatedMinutes: 20,
  }),
  listItemOf("als-child", {
    title: "ALS dítě",
    summary: "Dívka (6) bez pulzu.",
    category: "child",
    patientGroup: "child",
    patient: { sex: "female", ageYears: 6, weightKg: 20 },
  }),
];
