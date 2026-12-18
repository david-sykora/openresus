import { describe, expect, it } from "vitest";

import { MenuError } from "./menu-error.js";
import { menuReducer } from "./menu-reducer.js";
import {
  createMenuState,
  currentLevel,
  highlightedItem,
  menuPath,
  menuTitlePath,
  menuValue,
} from "./menu-state.js";

import type { MenuEvent, MenuIntent, MenuReduction } from "./menu-reducer.js";
import type { MenuState } from "./menu-state.js";
import type {
  ActionMenuItem,
  MenuChoice,
  MenuDefinition,
  MenuItem,
  NumericRangeMenuItem,
  ValueChoiceMenuItem,
} from "./menu-types.js";

const KEY = "common.app.name";
const TITLE_KEY = "common.app.tagline";

function action(id: string, extra: Partial<ActionMenuItem> = {}): ActionMenuItem {
  return { kind: "action", id, labelKey: KEY, ...extra };
}

function choice(value: string, disabled = false): MenuChoice {
  return disabled ? { value, labelKey: KEY, disabled } : { value, labelKey: KEY };
}

function choiceItem(id: string, extra: Partial<ValueChoiceMenuItem> = {}): ValueChoiceMenuItem {
  return {
    kind: "valueChoice",
    id,
    labelKey: KEY,
    choices: [choice("a"), choice("b"), choice("c")],
    initialValue: "b",
    ...extra,
  };
}

function numericItem(id: string, extra: Partial<NumericRangeMenuItem> = {}): NumericRangeMenuItem {
  return {
    kind: "numericRange",
    id,
    labelKey: KEY,
    min: 0,
    max: 10,
    step: 5,
    initialValue: 5,
    ...extra,
  };
}

function menu(
  id: string,
  items: readonly MenuItem[],
  extra: Partial<MenuDefinition> = {},
): MenuDefinition {
  return { id, titleKey: TITLE_KEY, items, ...extra };
}

const ROTATE_DOWN: MenuEvent = { type: "rotate", delta: 1 };
const ROTATE_UP: MenuEvent = { type: "rotate", delta: -1 };
const PRESS: MenuEvent = { type: "press" };

/** Applies events in order and returns the last reduction plus all intents. */
function run(state: MenuState, ...events: readonly MenuEvent[]): MenuReduction {
  let current = state;
  const intents: MenuIntent[] = [];
  for (const event of events) {
    const reduction = menuReducer(current, event);
    current = reduction.state;
    intents.push(...reduction.intents);
  }
  return { state: current, intents };
}

function highlightedId(state: MenuState): string | undefined {
  return highlightedItem(state)?.id;
}

describe("menuReducer rotation in a list", () => {
  const list = menu("root", [action("one"), action("two"), action("three")]);

  it("moves the highlight one row per detent and starts on the first row", () => {
    const start = createMenuState(list);
    expect(highlightedId(start)).toBe("one");
    expect(highlightedId(run(start, ROTATE_DOWN).state)).toBe("two");
    expect(highlightedId(run(start, ROTATE_DOWN, ROTATE_DOWN).state)).toBe("three");
    expect(highlightedId(run(start, ROTATE_DOWN, ROTATE_UP).state)).toBe("one");
  });

  it("stops at the first and last row when the list does not wrap (drop-down lists, L15-SCR-123)", () => {
    const start = createMenuState(list);
    expect(highlightedId(run(start, ROTATE_UP).state)).toBe("one");
    expect(highlightedId(run(start, ROTATE_DOWN, ROTATE_DOWN, ROTATE_DOWN).state)).toBe("three");
    expect(run(start, ROTATE_UP).intents).toEqual([]);
  });

  it("wraps around at both ends when the list is configured to wrap", () => {
    const start = createMenuState(menu("root", list.items, { wrap: true }));
    expect(highlightedId(run(start, ROTATE_UP).state)).toBe("three");
    expect(highlightedId(run(start, ROTATE_UP, ROTATE_DOWN).state)).toBe("one");
  });

  it("moves several detents in one event, with the same end rules", () => {
    const start = createMenuState(list);
    expect(highlightedId(run(start, { type: "rotate", delta: 2 }).state)).toBe("three");
    expect(highlightedId(run(start, { type: "rotate", delta: 50 }).state)).toBe("three");
    const wrapping = createMenuState(menu("root", list.items, { wrap: true }));
    expect(highlightedId(run(wrapping, { type: "rotate", delta: 4 }).state)).toBe("two");
    expect(highlightedId(run(wrapping, { type: "rotate", delta: -4 }).state)).toBe("three");
  });

  it("does nothing for a delta of 0", () => {
    const start = createMenuState(list);
    const result = menuReducer(start, { type: "rotate", delta: 0 });
    expect(result.state).toBe(start);
    expect(result.intents).toEqual([]);
  });

  it.each([0.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects the rotate delta %s with INVALID_EVENT",
    (delta) => {
      expect(() => menuReducer(createMenuState(list), { type: "rotate", delta })).toThrow(
        expect.objectContaining({ code: "INVALID_EVENT" }),
      );
    },
  );

  it("skips disabled rows: they are shown but cannot be highlighted", () => {
    const start = createMenuState(
      menu("root", [action("one"), action("two", { disabled: true }), action("three")]),
    );
    expect(highlightedId(run(start, ROTATE_DOWN).state)).toBe("three");
    expect(highlightedId(run(start, ROTATE_DOWN, ROTATE_UP).state)).toBe("one");
  });

  it("skips disabled rows across the wrap and stops when only disabled rows remain", () => {
    const items = [
      action("one", { disabled: true }),
      action("two"),
      action("three", { disabled: true }),
    ];
    const noWrap = createMenuState(menu("root", items));
    expect(highlightedId(noWrap)).toBe("two");
    expect(highlightedId(run(noWrap, ROTATE_DOWN, ROTATE_UP).state)).toBe("two");
    const wrapping = createMenuState(menu("root", items, { wrap: true }));
    expect(highlightedId(run(wrapping, ROTATE_DOWN).state)).toBe("two");
  });

  it("starts on the initial row of the list (L15-SCR-121..123)", () => {
    const start = createMenuState(menu("root", list.items, { initialIndex: 2 }));
    expect(highlightedId(start)).toBe("three");
    expect(highlightedId(run(start, ROTATE_UP).state)).toBe("two");
  });

  it("starts on the first enabled row when the first rows are disabled", () => {
    const start = createMenuState(menu("root", [action("one", { disabled: true }), action("two")]));
    expect(highlightedId(start)).toBe("two");
  });

  it("ignores press-free events on a closed menu", () => {
    const closed = run(createMenuState(list), { type: "home" }).state;
    for (const event of [ROTATE_DOWN, PRESS, { type: "home" }, { type: "timeout" }] as const) {
      const result = menuReducer(closed, event);
      expect(result.state).toBe(closed);
      expect(result.intents).toEqual([]);
    }
  });

  it("does not change the previous state object", () => {
    const start = createMenuState(list);
    const before = highlightedId(start);
    run(start, ROTATE_DOWN, PRESS);
    expect(highlightedId(start)).toBe(before);
    expect(start.status).toBe("open");
  });
});

describe("menuReducer actions, home and timeout", () => {
  const list = menu("root", [action("one"), action("two", { closeOnSelect: true })]);

  it("emits a select intent with the item path when an action is pressed and keeps the menu open", () => {
    const result = run(createMenuState(list), PRESS);
    expect(result.intents).toEqual([
      { type: "select", path: ["one"], address: "one", value: undefined },
    ]);
    expect(result.state.status).toBe("open");
  });

  it("closes after an action that closes on select: select first, then close with reason select", () => {
    const result = run(createMenuState(list), ROTATE_DOWN, PRESS);
    expect(result.intents).toEqual([
      { type: "select", path: ["two"], address: "two", value: undefined },
      { type: "close", reason: "select" },
    ]);
    expect(result.state.status).toBe("closed");
  });

  it("closes at once on home from any depth and emits close with reason home", () => {
    const nested = menu("root", [
      { kind: "submenu", id: "sub", labelKey: KEY, menu: menu("sub", [action("leaf")]) },
    ]);
    const result = run(createMenuState(nested), PRESS, { type: "home" });
    expect(result.intents).toEqual([{ type: "close", reason: "home" }]);
    expect(result.state.status).toBe("closed");
  });

  it("closes on timeout and emits close with reason timeout", () => {
    const result = run(createMenuState(list), ROTATE_DOWN, { type: "timeout" });
    expect(result.intents).toEqual([{ type: "close", reason: "timeout" }]);
    expect(result.state.status).toBe("closed");
  });
});

describe("menuReducer nested menus", () => {
  const deep = menu("root", [
    action("top"),
    {
      kind: "submenu",
      id: "patient",
      labelKey: KEY,
      menu: menu(
        "patient",
        [
          action("name"),
          {
            kind: "submenu",
            id: "details",
            labelKey: KEY,
            menu: menu("details", [{ kind: "back", id: "back", labelKey: KEY }, action("leaf")], {
              titleKey: "common.language.cs",
              initialIndex: 1,
            }),
          },
          { kind: "back", id: "back", labelKey: KEY },
        ],
        { titleKey: "common.language.en" },
      ),
    },
  ]);

  function openDetails(): MenuState {
    return run(createMenuState(deep), ROTATE_DOWN, PRESS, ROTATE_DOWN, PRESS).state;
  }

  it("opens a submenu on press and tracks the path and the title of every level", () => {
    const patient = run(createMenuState(deep), ROTATE_DOWN, PRESS).state;
    expect(menuPath(patient)).toEqual(["patient"]);
    expect(menuTitlePath(patient)).toEqual([TITLE_KEY, "common.language.en"]);
    const details = openDetails();
    expect(menuPath(details)).toEqual(["patient", "details"]);
    expect(menuTitlePath(details)).toEqual([TITLE_KEY, "common.language.en", "common.language.cs"]);
  });

  it("highlights the initial row of the submenu that opens", () => {
    expect(highlightedId(openDetails())).toBe("leaf");
  });

  it("reports the path of a leaf in a nested menu", () => {
    const result = run(openDetails(), PRESS);
    expect(result.intents).toEqual([
      {
        type: "select",
        path: ["patient", "details", "leaf"],
        address: "patient/details/leaf",
        value: undefined,
      },
    ]);
  });

  it("leaves a submenu with a back row and restores the highlight of the parent", () => {
    const back = run(openDetails(), ROTATE_UP, PRESS);
    expect(menuPath(back.state)).toEqual(["patient"]);
    expect(highlightedId(back.state)).toBe("details");
    expect(back.intents).toEqual([]);
  });

  it("closes the menu with reason back when a back row is pressed at the root", () => {
    const rootBack = createMenuState(menu("root", [{ kind: "back", id: "back", labelKey: KEY }]));
    const result = run(rootBack, PRESS);
    expect(result.intents).toEqual([{ type: "close", reason: "back" }]);
    expect(result.state.status).toBe("closed");
  });

  it("keeps one level per open submenu and never an empty path", () => {
    const state = openDetails();
    expect(state.levels).toHaveLength(3);
    expect(currentLevel(state).viaItemId).toBe("details");
    expect(currentLevel(createMenuState(deep)).viaItemId).toBeUndefined();
  });
});

describe("menuReducer value choice editing", () => {
  const withChoice = (extra: Partial<ValueChoiceMenuItem> = {}): MenuState =>
    createMenuState(menu("root", [choiceItem("mode", extra), action("other")]));

  it("opens the drop-down on press with the current value highlighted", () => {
    const result = run(withChoice(), PRESS);
    expect(result.state.editing).toMatchObject({ kind: "choice", highlighted: 1 });
    expect(result.intents).toEqual([]);
  });

  it("moves the drop-down highlight with rotation and does not commit until press", () => {
    const state = run(withChoice(), PRESS, ROTATE_DOWN).state;
    expect(state.editing).toMatchObject({ highlighted: 2 });
    const item = highlightedItem(state);
    expect(item?.kind === "valueChoice" ? menuValue(state, item) : undefined).toBe("b");
  });

  it("commits the highlighted entry on press: select with the value, the menu stays open", () => {
    const result = run(withChoice(), PRESS, ROTATE_DOWN, PRESS);
    expect(result.intents).toEqual([
      { type: "select", path: ["mode"], address: "mode", value: "c" },
    ]);
    expect(result.state.editing).toBeUndefined();
    expect(result.state.status).toBe("open");
    const item = highlightedItem(result.state);
    expect(item?.kind === "valueChoice" ? menuValue(result.state, item) : undefined).toBe("c");
  });

  it("stops at the ends of the drop-down unless the choice list wraps", () => {
    expect(run(withChoice(), PRESS, ROTATE_DOWN, ROTATE_DOWN).state.editing).toMatchObject({
      highlighted: 2,
    });
    expect(
      run(withChoice({ wrap: true }), PRESS, ROTATE_DOWN, ROTATE_DOWN).state.editing,
    ).toMatchObject({
      highlighted: 0,
    });
  });

  it("skips disabled entries of the drop-down", () => {
    const state = withChoice({
      choices: [choice("a"), choice("b"), choice("c", true), choice("d")],
    });
    expect(run(state, PRESS, ROTATE_DOWN).state.editing).toMatchObject({ highlighted: 3 });
  });

  it("drops an uncommitted choice on home and on timeout", () => {
    for (const closing of [{ type: "home" }, { type: "timeout" }] as const) {
      const result = run(withChoice(), PRESS, ROTATE_DOWN, closing);
      expect(result.state.status).toBe("closed");
      expect(result.state.editing).toBeUndefined();
      expect(result.intents).toEqual([{ type: "close", reason: closing.type }]);
      expect([...result.state.values.entries()]).toEqual([["mode", "b"]]);
    }
  });

  it("applies a live choice at every move and ends editing on press without a further select", () => {
    const state = withChoice({ applyLive: true });
    const result = run(state, PRESS, ROTATE_DOWN, ROTATE_UP, ROTATE_UP, PRESS);
    expect(result.intents).toEqual([
      { type: "select", path: ["mode"], address: "mode", value: "c" },
      { type: "select", path: ["mode"], address: "mode", value: "b" },
      { type: "select", path: ["mode"], address: "mode", value: "a" },
    ]);
    expect(result.state.values.get("mode")).toBe("a");
    expect(result.state.editing).toBeUndefined();
  });

  it("emits no live select when the highlight cannot move", () => {
    const result = run(withChoice({ applyLive: true }), PRESS, ROTATE_DOWN, ROTATE_DOWN);
    expect(result.intents).toHaveLength(1);
  });

  it("reopens a drop-down on the committed value", () => {
    const committed = run(withChoice(), PRESS, ROTATE_DOWN, PRESS).state;
    expect(run(committed, PRESS).state.editing).toMatchObject({ highlighted: 2 });
  });

  it("keeps editing state separate from the list highlight", () => {
    const state = run(withChoice(), PRESS, ROTATE_DOWN).state;
    expect(highlightedId(state)).toBe("mode");
  });
});

describe("menuReducer numeric range editing", () => {
  const withNumber = (extra: Partial<NumericRangeMenuItem> = {}): MenuState =>
    createMenuState(menu("root", [numericItem("volume", extra)]));

  it("changes the number by the step per detent while editing and commits on press", () => {
    const result = run(withNumber(), PRESS, ROTATE_DOWN, PRESS);
    expect(result.intents).toEqual([
      { type: "select", path: ["volume"], address: "volume", value: 10 },
    ]);
    expect(result.state.values.get("volume")).toBe(10);
  });

  it("clamps the number at the range ends (min, max, one step beyond each)", () => {
    expect(run(withNumber(), PRESS, ROTATE_UP, ROTATE_UP).state.editing).toMatchObject({
      value: 0,
    });
    expect(run(withNumber(), PRESS, ROTATE_DOWN, ROTATE_DOWN).state.editing).toMatchObject({
      value: 10,
    });
    expect(
      run(withNumber({ step: 4 }), PRESS, { type: "rotate", delta: 5 }).state.editing,
    ).toMatchObject({
      value: 10,
    });
  });

  it("does not emit anything while the number does not change", () => {
    const result = run(withNumber({ initialValue: 10 }), PRESS, ROTATE_DOWN);
    expect(result.intents).toEqual([]);
  });

  it("does not commit an uncommitted number on home", () => {
    const result = run(withNumber(), PRESS, ROTATE_DOWN, { type: "home" });
    expect(result.state.values.get("volume")).toBe(5);
  });

  it("applies a live number at every change (value bars such as the QRS volume)", () => {
    const result = run(
      withNumber({ applyLive: true, step: 1, min: 0, max: 10 }),
      PRESS,
      ROTATE_DOWN,
      ROTATE_DOWN,
      PRESS,
    );
    expect(
      result.intents.map((intent) => (intent.type === "select" ? intent.value : "close")),
    ).toEqual([6, 7]);
    expect(result.state.values.get("volume")).toBe(7);
    expect(result.state.editing).toBeUndefined();
  });

  it("starts editing from the committed value", () => {
    const committed = run(withNumber(), PRESS, ROTATE_UP, PRESS).state;
    expect(run(committed, PRESS).state.editing).toMatchObject({ value: 0 });
  });
});

describe("menu values", () => {
  const tree = menu("root", [
    choiceItem("mode"),
    {
      kind: "submenu",
      id: "sub",
      labelKey: KEY,
      menu: menu("sub", [numericItem("level", { initialValue: 10 })]),
    },
  ]);

  it("takes the initial values of the items, nested ones by address", () => {
    const state = createMenuState(tree);
    expect([...state.values.entries()]).toEqual([
      ["mode", "b"],
      ["sub/level", 10],
    ]);
  });

  it("lets the caller override the values when the menu opens", () => {
    const state = createMenuState(
      tree,
      new Map<string, string | number>([
        ["mode", "c"],
        ["sub/level", 0],
      ]),
    );
    expect(state.values.get("mode")).toBe("c");
    expect(state.values.get("sub/level")).toBe(0);
  });

  it("stores the value of a nested item under its full address", () => {
    const result = run(createMenuState(tree), ROTATE_DOWN, PRESS, PRESS, ROTATE_UP, PRESS);
    expect(result.intents).toEqual([
      { type: "select", path: ["sub", "level"], address: "sub/level", value: 5 },
    ]);
    expect(result.state.values.get("sub/level")).toBe(5);
    expect(result.state.values.get("mode")).toBe("b");
  });

  it.each([
    ["an unknown address", new Map([["nothing", "x"]])],
    ["a choice that does not exist", new Map([["mode", "z"]])],
    ["a number for a choice item", new Map<string, string | number>([["mode", 1]])],
    ["a number above the range", new Map([["sub/level", 11]])],
    ["a number below the range", new Map([["sub/level", -1]])],
    ["a text for a numeric item", new Map([["sub/level", "5"]])],
  ] satisfies readonly (readonly [string, ReadonlyMap<string, string | number>])[])(
    "rejects %s with INVALID_VALUE",
    (_name, values) => {
      expect(() => createMenuState(tree, values)).toThrow(
        expect.objectContaining({ code: "INVALID_VALUE" }),
      );
    },
  );

  it("reports no value for an item of another list", () => {
    const state = createMenuState(tree);
    expect(menuValue(state, numericItem("level"))).toBeUndefined();
  });

  it("reads the committed value of an item in the current list", () => {
    const state = createMenuState(tree);
    expect(menuValue(state, choiceItem("mode"))).toBe("b");
  });
});

describe("menu definition validation", () => {
  function codeOf(definition: MenuDefinition): string | undefined {
    try {
      createMenuState(definition);
    } catch (error: unknown) {
      // The test inspects the code of the typed error; any other error is a test failure.
      if (error instanceof MenuError) {
        return error.code;
      }
      throw error;
    }
    return undefined;
  }

  it.each([
    ["no items", menu("root", [])],
    ["only disabled items", menu("root", [action("a", { disabled: true })])],
    ["an empty menu id", menu("", [action("a")])],
    ["a menu id with a slash", menu("a/b", [action("a")])],
    ["an empty item id", menu("root", [action("")])],
    ["an item id with a slash", menu("root", [action("a/b")])],
    ["a repeated item id", menu("root", [action("a"), action("a")])],
    ["an initial row below the list", menu("root", [action("a")], { initialIndex: -1 })],
    ["an initial row beyond the list", menu("root", [action("a")], { initialIndex: 1 })],
    [
      "a disabled initial row",
      menu("root", [action("a"), action("b", { disabled: true })], { initialIndex: 1 }),
    ],
    ["a choice list without entries", menu("root", [choiceItem("c", { choices: [] })])],
    [
      "repeated choice values",
      menu("root", [choiceItem("c", { choices: [choice("a"), choice("a")], initialValue: "a" })]),
    ],
    ["an initial value that is no choice", menu("root", [choiceItem("c", { initialValue: "z" })])],
    ["a step of 0", menu("root", [numericItem("n", { step: 0 })])],
    ["a negative step", menu("root", [numericItem("n", { step: -1 })])],
    [
      "a minimum above the maximum",
      menu("root", [numericItem("n", { min: 5, max: 4, initialValue: 5 })]),
    ],
    ["an initial number above the range", menu("root", [numericItem("n", { initialValue: 11 })])],
    ["an initial number below the range", menu("root", [numericItem("n", { initialValue: -1 })])],
    ["a non-finite maximum", menu("root", [numericItem("n", { max: Number.POSITIVE_INFINITY })])],
    [
      "an invalid nested submenu",
      menu("root", [{ kind: "submenu", id: "s", labelKey: KEY, menu: menu("s", []) }]),
    ],
  ])("rejects %s with INVALID_MENU", (_name, definition) => {
    expect(codeOf(definition)).toBe("INVALID_MENU");
  });

  it("accepts the boundaries: a one-value range, initial value at min and at max, initial row at the last row", () => {
    expect(
      codeOf(menu("root", [numericItem("n", { min: 3, max: 3, initialValue: 3 })])),
    ).toBeUndefined();
    expect(codeOf(menu("root", [numericItem("n", { initialValue: 0 })]))).toBeUndefined();
    expect(codeOf(menu("root", [numericItem("n", { initialValue: 10 })]))).toBeUndefined();
    expect(codeOf(menu("root", [action("a"), action("b")], { initialIndex: 1 }))).toBeUndefined();
  });

  it("accepts the same item id in different menus", () => {
    const definition = menu("root", [
      action("same"),
      { kind: "submenu", id: "s", labelKey: KEY, menu: menu("s", [action("same")]) },
    ]);
    expect(codeOf(definition)).toBeUndefined();
  });
});
