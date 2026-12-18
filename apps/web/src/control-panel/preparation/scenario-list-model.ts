import type { DeviceActionType, DeviceId } from "@openresus/protocol";
import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { missingActionsOf, missingWordsOf } from "./scenario-availability.js";

import type { MissingWord, RequiredActions } from "./scenario-availability.js";

/** The categories of the list in the order they are shown. */
export const CATEGORY_ORDER = [
  "arrest",
  "rhythm",
  "postRosc",
  "trauma",
  "child",
  "newborn",
  "breathing",
  "neuro",
] as const satisfies readonly ScenarioListItem["category"][];

/** A category of the list. */
export type ScenarioCategory = (typeof CATEGORY_ORDER)[number];

/** The scenarios of one category that the search leaves and a connected monitor can run, in file order. */
export interface ScenarioGroup {
  readonly category: ScenarioCategory;
  readonly items: readonly ScenarioListItem[];
}

/** What one connected monitor cannot do for a scenario. */
export interface MonitorShortfall {
  readonly deviceId: DeviceId;
  /** The actions the scenario waits for that this model cannot send, in the order of the scenario. */
  readonly missing: readonly DeviceActionType[];
}

/** A scenario that no connected monitor can run, with the reasons. */
export interface LockedScenario {
  readonly item: ScenarioListItem;
  /** The actions no connected monitor can send: the reason of the lock. */
  readonly missing: readonly DeviceActionType[];
  /** One entry per connected model that cannot run the scenario by itself, in join order. */
  readonly shortfalls: readonly MonitorShortfall[];
}

/** The scenarios of the list split by what the connected monitors can run. */
export interface ScenarioSplit {
  readonly available: readonly ScenarioListItem[];
  readonly locked: readonly LockedScenario[];
}

/** Removes the accents and the case, so that "ROSC" finds "rosc" and a word typed without accents finds the one with them. */
export function foldText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * The scenarios the search text leaves, in file order (SX-21): the title and the summary, accent
 * and case insensitive; an empty search leaves every scenario.
 *
 * @param items - The list of `GET /api/scenarios`.
 * @param query - The search text.
 */
export function searchScenarios(
  items: readonly ScenarioListItem[],
  query: string,
): readonly ScenarioListItem[] {
  const needle = foldText(query.trim());
  return needle === ""
    ? items
    : items.filter(
        (item) => foldText(item.title).includes(needle) || foldText(item.summary).includes(needle),
      );
}

/**
 * The categories in the list order that have at least one of the scenarios; a category without one
 * is not listed.
 *
 * @param items - Scenarios to group, for example the result of {@link searchScenarios}.
 */
export function groupScenarios(items: readonly ScenarioListItem[]): readonly ScenarioGroup[] {
  return CATEGORY_ORDER.flatMap((category) => {
    const inCategory = items.filter((item) => item.category === category);
    return inCategory.length === 0 ? [] : [{ category, items: inCategory }];
  });
}

/**
 * Why no connected monitor can run a scenario, or `undefined` when one can. The rule is the
 * server's: an action counts as missing only when no connected model can send it, and with no
 * monitor connected nothing is missing.
 *
 * @param item - A scenario of the list.
 * @param models - The models of the connected monitors.
 */
export function lockOf(
  item: ScenarioListItem,
  models: readonly DeviceId[],
): LockedScenario | undefined {
  const missing = missingActionsOf(item, models);
  if (missing.length === 0) {
    return undefined;
  }
  const shortfalls = models.flatMap((deviceId) => {
    const own = missingActionsOf(item, [deviceId]);
    return own.length === 0 ? [] : [{ deviceId, missing: own }];
  });
  return { item, missing, shortfalls };
}

/**
 * Splits the scenarios into those a connected monitor can run and those none can; each part keeps
 * the order of the list.
 *
 * @param items - Scenarios to split.
 * @param models - The models of the connected monitors.
 */
export function splitByAvailability(
  items: readonly ScenarioListItem[],
  models: readonly DeviceId[],
): ScenarioSplit {
  const locked = items.flatMap((item) => {
    const lock = lockOf(item, models);
    return lock === undefined ? [] : [lock];
  });
  const lockedIds = new Set(locked.map((lock) => lock.item.id));
  return { available: items.filter((item) => !lockedIds.has(item.id)), locked };
}

/** What a model lacks for the locked scenarios of the list (SX-64). */
export interface ModelReason {
  readonly deviceId: DeviceId;
  /**
   * The actions the model lacks: those of every locked scenario when they all lack the same words,
   * else the union of what the scenarios lack, in the order of the words.
   */
  readonly missing: readonly DeviceActionType[];
  /** Every locked scenario lacks the same words on this model, so the words are listed with commas. */
  readonly same: boolean;
}

/**
 * The reason line of one connected model under the heading of the locked group: when every locked
 * scenario lacks the same words on the model they are said as a plain list, else the union of the
 * words is said as a disjunction ("defibrillation, pacing, or 12-lead ECG").
 *
 * @param locked - The locked scenarios of the list.
 * @param deviceId - A connected model.
 */
export function modelReasonOf(locked: readonly LockedScenario[], deviceId: DeviceId): ModelReason {
  const lacks = locked.map(
    (lock) => lock.shortfalls.find((shortfall) => shortfall.deviceId === deviceId)?.missing ?? [],
  );
  const [first, ...rest] = lacks;
  const words = (actions: readonly DeviceActionType[]): string => missingWordsOf(actions).join();
  const same = first !== undefined && rest.every((actions) => words(actions) === words(first));
  return { deviceId, missing: same ? first : lacks.flat(), same };
}

/**
 * The words of what a scenario needs from the monitor, in the order of the locked group's lists
 * (SI-43): the same words as the group names when a model lacks them, without a repeat.
 *
 * @param item - A scenario of the list.
 */
export function requiredWordsOf(item: RequiredActions): readonly MissingWord[] {
  return missingWordsOf(item.deviceActions);
}
