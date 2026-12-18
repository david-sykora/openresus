import { createMemo, createSignal } from "solid-js";

import type { DeviceId } from "@openresus/protocol";
import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import {
  groupScenarios,
  modelReasonOf,
  searchScenarios,
  splitByAvailability,
} from "./scenario-list-model.js";

import type {
  LockedScenario,
  ModelReason,
  ScenarioCategory,
  ScenarioGroup,
  ScenarioSplit,
} from "./scenario-list-model.js";
import type { ScenarioListState } from "./use-scenario-list.js";
import type { Accessor } from "solid-js";

/** What {@link createScenarioPageState} reads. */
export interface ScenarioPageInput {
  readonly list: ScenarioListState;
  /** The models of the connected monitors. */
  readonly models: Accessor<readonly DeviceId[]>;
}

/** The search and the folding of the inline list (SX-21, SX-64). */
export interface ScenarioPageState {
  readonly query: Accessor<string>;
  readonly setQuery: (query: string) => void;
  /** The categories with a match that a connected monitor can run, in list order. */
  readonly groups: Accessor<readonly ScenarioGroup[]>;
  /** The imported scenarios the search leaves and a connected monitor can run, newest first (SI-67). */
  readonly imported: Accessor<readonly ScenarioListItem[]>;
  readonly importedOpen: Accessor<boolean>;
  readonly toggleImported: () => void;
  /** The matching scenarios that no connected monitor can run, imported ones too (SI-67). */
  readonly locked: Accessor<readonly LockedScenario[]>;
  /** One reason for each connected model, in join order, from every locked scenario of the list. */
  readonly reasons: Accessor<readonly ModelReason[]>;
  /** The search is not empty and nothing matches (SX-21). */
  readonly noMatch: Accessor<boolean>;
  readonly isOpen: (category: ScenarioCategory) => boolean;
  readonly toggle: (category: ScenarioCategory) => void;
  readonly lockedOpen: Accessor<boolean>;
  readonly toggleLocked: () => void;
}

/** The set of the categories that stand open without a search. */
type OpenSet = ReadonlySet<ScenarioCategory>;

const NONE_CLOSED: ReadonlySet<string> = new Set();

/** The key of the locked group among the folds of a search. */
const LOCKED_KEY = "locked";

/** The key of the group "Uploaded from a file" among the folds of a search. */
const IMPORTED_KEY = "imported";

/** What the search leaves of the list, split into the cards of the page (SX-62, SX-64, SI-67). */
interface ScenarioLists {
  readonly whole: Accessor<ScenarioSplit>;
  readonly groups: Accessor<readonly ScenarioGroup[]>;
  readonly imported: Accessor<readonly ScenarioListItem[]>;
  readonly locked: Accessor<readonly LockedScenario[]>;
  /** The category that is open without a search: the first one with a scenario a connected device can run. */
  readonly firstCategory: Accessor<ScenarioCategory | undefined>;
}

/**
 * The built-in scenarios and the imports as the cards show them. The imports are rows like the
 * built-in ones; the group "Uploaded from a file" is not a category, so they leave the category
 * cards, and a locked one stands in the locked group (SI-67).
 */
function createScenarioLists(input: ScenarioPageInput, query: Accessor<string>): ScenarioLists {
  const importedIds = createMemo(() => new Set(input.list.imported().map(({ item }) => item.id)));
  const everything = createMemo(() => [
    ...input.list.items(),
    ...input.list.imported().map(({ item }) => item),
  ]);
  const whole = createMemo(() => splitByAvailability(everything(), input.models()));
  const matches = createMemo(() =>
    splitByAvailability(searchScenarios(everything(), query()), input.models()),
  );
  const builtin = (items: readonly ScenarioListItem[]): readonly ScenarioListItem[] =>
    items.filter((item) => !importedIds().has(item.id));
  return {
    whole,
    groups: createMemo(() => groupScenarios(builtin(matches().available))),
    imported: createMemo(() => matches().available.filter((item) => importedIds().has(item.id))),
    locked: () => matches().locked,
    firstCategory: () => groupScenarios(builtin(whole().available))[0]?.category,
  };
}

/** The fold of a card that is not a category: open or closed by the user, or by a search. */
interface Fold {
  readonly isOpen: Accessor<boolean>;
  readonly toggle: () => void;
}

/** What {@link createFold} reads and sets. */
interface FoldInput {
  /** The key of the card among the folds of a search. */
  readonly key: string;
  /** Whether the card is open without a search and before the user touched it. */
  readonly openByDefault: boolean;
  readonly searching: Accessor<boolean>;
  readonly searchClosed: Accessor<ReadonlySet<string>>;
  readonly setSearchClosed: (closed: ReadonlySet<string>) => void;
}

function createFold(input: FoldInput): Fold {
  const [user, setUser] = createSignal<boolean | undefined>(undefined);
  return {
    isOpen: () =>
      input.searching() ? !input.searchClosed().has(input.key) : (user() ?? input.openByDefault),
    toggle: (): void => {
      if (input.searching()) {
        input.setSearchClosed(flipped(input.searchClosed(), input.key));
      } else {
        setUser(!(user() ?? input.openByDefault));
      }
    },
  };
}

/**
 * The search text and the folding of the cards of the inline list. Without a search the group
 * "Uploaded from a file" is open, then the first category that has a scenario a connected device
 * can run is open and the locked group is folded, at every width; a search opens every card with a
 * match, and clearing it restores the cards the user had open.
 *
 * @param input - The list and the models of the connected devices.
 */
export function createScenarioPageState(input: ScenarioPageInput): ScenarioPageState {
  const [query, rawSetQuery] = createSignal("");
  const [userOpen, setUserOpen] = createSignal<OpenSet | undefined>(undefined);
  const [searchClosed, setSearchClosed] = createSignal<ReadonlySet<string>>(NONE_CLOSED);
  const searching = (): boolean => query().trim() !== "";
  const lists = createScenarioLists(input, query);
  const fold = (key: string, openByDefault: boolean): Fold =>
    createFold({ key, openByDefault, searching, searchClosed, setSearchClosed });
  const locked = fold(LOCKED_KEY, false);
  const importedFold = fold(IMPORTED_KEY, true);
  const reasons = createMemo(() =>
    input.models().map((model) => modelReasonOf(lists.whole().locked, model)),
  );
  const defaultOpen = (): OpenSet => {
    const first = lists.firstCategory();
    return new Set(first === undefined ? [] : [first]);
  };
  return {
    query,
    setQuery: (text): void => {
      rawSetQuery(text);
      if (text.trim() === "") {
        setSearchClosed(NONE_CLOSED);
      }
    },
    groups: lists.groups,
    imported: lists.imported,
    importedOpen: importedFold.isOpen,
    toggleImported: importedFold.toggle,
    locked: lists.locked,
    reasons,
    noMatch: () =>
      searching() &&
      lists.groups().length === 0 &&
      lists.imported().length === 0 &&
      lists.locked().length === 0,
    isOpen: (category): boolean =>
      searching() ? !searchClosed().has(category) : (userOpen() ?? defaultOpen()).has(category),
    toggle: (category): void => {
      if (searching()) {
        setSearchClosed(flipped(searchClosed(), category));
      } else {
        setUserOpen(flipped(userOpen() ?? defaultOpen(), category));
      }
    },
    lockedOpen: locked.isOpen,
    toggleLocked: locked.toggle,
  };
}

/** A copy of a set with one member added or, when it was in, removed. */
function flipped<TKey>(set: ReadonlySet<TKey>, key: TKey): ReadonlySet<TKey> {
  const next = new Set(set);
  if (!next.delete(key)) {
    next.add(key);
  }
  return next;
}
