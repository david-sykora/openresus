import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SetupFieldControl } from "@openresus/device-sdk";

import { renderWithCatalogues } from "../../../i18n/catalogues.test-support.js";
import { SettingsError } from "./field-control-input.js";
import { FieldControl, controlComponentOf } from "./FieldControl.js";
import { listItems, moveItem, removeAt, replaceAt } from "./list-edit.js";

import type { JsonValue } from "../json-value.js";
import type { FieldControlInput } from "./field-control-input.js";

afterEach(() => {
  cleanup();
});

const ALL_KINDS: readonly SetupFieldControl[] = [
  "toggle",
  "segmented",
  "select",
  "number",
  "text",
  "pin",
  "energyList",
  "orderedKeyList",
  "siteList",
  "battery",
];

interface Mounted {
  readonly onChange: ReturnType<typeof vi.fn<(value: JsonValue) => void>>;
}

function mount(kind: string, overrides: Partial<FieldControlInput> = {}): Mounted {
  const onChange = vi.fn<(value: JsonValue) => void>();
  const input: FieldControlInput = {
    id: "field",
    label: "Field label",
    describedBy: undefined,
    disabled: false,
    invalid: false,
    value: undefined,
    choices: [],
    itemChoices: [],
    bounds: { min: 0, max: 10, step: 1 },
    acceptsOff: false,
    listBounds: { minItems: 0, maxItems: 5 },
    nullable: false,
    itemLabel: (position, value) =>
      `Item ${String(position + 1)} ${typeof value === "string" ? value : ""}`,
    onChange,
    ...overrides,
  };
  renderWithCatalogues(() => <FieldControl kind={kind} {...input} />);
  return { onChange };
}

const CHOICES = [
  { value: 1, label: "One" },
  { value: 2, label: "Two" },
  { value: 3, label: "Three" },
];

describe("generated field controls", () => {
  it("has a component for every control kind of the device SDK", () => {
    for (const kind of ALL_KINDS) {
      expect(controlComponentOf(kind), kind).toBeTypeOf("function");
    }
  });

  it("fails for a control kind it cannot draw", () => {
    expect(() => controlComponentOf("hologram")).toThrow(SettingsError);
    expect(() => mount("hologram")).toThrow(SettingsError);
    try {
      controlComponentOf("hologram");
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(SettingsError);
      expect(error instanceof SettingsError ? error.code : "").toBe("UNKNOWN_CONTROL");
    }
  });

  it("toggle shows its state as a word, reports the opposite and can be disabled", () => {
    const { onChange } = mount("toggle", { value: true, describedBy: "hint" });
    const button = screen.getByRole("button", { name: "Field label On" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("aria-describedby")).toBe("hint");
    fireEvent.click(button);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("toggle that is off turns on, and a disabled toggle does nothing", () => {
    const first = mount("toggle", { value: false });
    fireEvent.click(screen.getByRole("button", { name: "Field label Off" }));
    expect(first.onChange).toHaveBeenCalledWith(true);
    cleanup();
    const second = mount("toggle", { value: false, disabled: true });
    const disabled = screen.getByRole("button", { name: "Field label Off" });
    expect(disabled.hasAttribute("disabled")).toBe(true);
    fireEvent.click(disabled);
    expect(second.onChange).not.toHaveBeenCalled();
  });

  it("segmented control selects a choice and keeps a number a number", () => {
    const { onChange } = mount("segmented", { value: 1, choices: CHOICES });
    expect(screen.getByRole("radio", { name: "One" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Two" }));
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.getByRole("radiogroup", { name: "Field label" })).toBeTruthy();
  });

  it("segmented control ignores an unknown option and is disabled with the field", () => {
    const { onChange } = mount("segmented", { value: 1, choices: CHOICES, disabled: true });
    const option = screen.getByRole("radio", { name: "Two" });
    expect(option.hasAttribute("disabled")).toBe(true);
    fireEvent.click(option);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("select shows the chosen label and reports the typed value", () => {
    const { onChange } = mount("select", { value: 2, choices: CHOICES });
    const select = screen.getByRole("combobox", { name: "Field label" });
    expect(select instanceof HTMLSelectElement ? select.value : "").toBe("2");
    fireEvent.change(select, { target: { value: "3" } });
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it("select is disabled with the field", () => {
    mount("select", { value: 2, choices: CHOICES, disabled: true });
    expect(screen.getByRole("combobox", { name: "Field label" }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  it("number steps within the bounds of the schema", () => {
    const { onChange } = mount("number", { value: 10, bounds: { min: 1, max: 10, step: 1 } });
    expect(screen.getByRole("button", { name: "Increase" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Decrease" }));
    expect(onChange).toHaveBeenCalledWith(9);
  });

  it("number is disabled with the field and falls back to the minimum without a value", () => {
    mount("number", { value: undefined, bounds: { min: 40, max: 170, step: 1 }, disabled: true });
    expect(screen.getByRole("button", { name: "Value 40" }).hasAttribute("disabled")).toBe(true);
  });

  it("text reports what is typed, and an empty text as null only when the field accepts null", () => {
    const plain = mount("text", { value: "abc" });
    const input = screen.getByRole("textbox", { name: "Field label" });
    fireEvent.input(input, { target: { value: "" } });
    expect(plain.onChange).toHaveBeenCalledWith("");
    fireEvent.input(input, { target: { value: "xy" } });
    expect(plain.onChange).toHaveBeenLastCalledWith("xy");
    cleanup();
    const nullable = mount("text", { value: null, nullable: true });
    const empty = screen.getByRole("textbox", { name: "Field label" });
    expect(empty instanceof HTMLInputElement ? empty.value : "x").toBe("");
    fireEvent.input(empty, { target: { value: "" } });
    expect(nullable.onChange).toHaveBeenCalledWith(null);
  });

  it("PIN shows dots, asks for a numeric keyboard and no autocomplete", () => {
    const { onChange } = mount("pin", { value: "1234", invalid: true });
    const field = document.querySelector("input[type='password']");
    if (field === null) {
      throw new Error("The PIN field is not a password input");
    }
    expect(field.getAttribute("inputmode")).toBe("numeric");
    expect(field.getAttribute("autocomplete")).toBe("off");
    expect(field.getAttribute("aria-label")).toBe("Field label");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    fireEvent.input(field, { target: { value: "4321" } });
    expect(onChange).toHaveBeenCalledWith("4321");
  });

  it("energy list of a fixed length has one select per position and no add or remove", () => {
    const { onChange } = mount("energyList", {
      value: [1, 2, 3],
      itemChoices: CHOICES,
      listBounds: { minItems: 3, maxItems: 3 },
    });
    const group = screen.getByRole("group", { name: "Field label" });
    expect(within(group).getAllByRole("combobox")).toHaveLength(3);
    expect(within(group).queryByRole("button")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: /Item 2/u }), { target: { value: "3" } });
    expect(onChange).toHaveBeenCalledWith([1, 3, 3]);
  });

  it("energy list of a variable length adds, removes and can be cleared", () => {
    const { onChange } = mount("energyList", {
      value: [1, 2],
      itemChoices: CHOICES,
      listBounds: { minItems: 1, maxItems: 3 },
      nullable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(onChange).toHaveBeenLastCalledWith([1, 2, 2]);
    fireEvent.click(screen.getByRole("button", { name: /Remove Item 1/u }));
    expect(onChange).toHaveBeenLastCalledWith([2]);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("energy list at its limits offers neither add nor remove, and an unset one can be set", () => {
    const full = mount("energyList", {
      value: [1],
      itemChoices: CHOICES,
      listBounds: { minItems: 1, maxItems: 1 },
    });
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove/u })).toBeNull();
    expect(full.onChange).not.toHaveBeenCalled();
    cleanup();
    const unset = mount("energyList", {
      value: null,
      itemChoices: CHOICES,
      listBounds: { minItems: 1, maxItems: 3 },
      nullable: true,
    });
    expect(screen.getByText("Not set")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    expect(unset.onChange).toHaveBeenCalledWith([1]);
  });

  it("energy list without choices cannot be set", () => {
    mount("energyList", { value: null, itemChoices: [], nullable: true });
    expect(screen.getByRole("button", { name: "Set" }).hasAttribute("disabled")).toBe(true);
  });

  it("ordered key list moves an item up or down by one place", () => {
    const { onChange } = mount("orderedKeyList", { value: ["a", "b", "c"] });
    const list = screen.getByRole("list", { name: "Field label" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Move Item 2 b up" }));
    expect(onChange).toHaveBeenLastCalledWith(["b", "a", "c"]);
    fireEvent.click(screen.getByRole("button", { name: "Move Item 2 b down" }));
    expect(onChange).toHaveBeenLastCalledWith(["a", "c", "b"]);
    expect(screen.getByRole("button", { name: "Move Item 1 a up" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(
      screen.getByRole("button", { name: "Move Item 3 c down" }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("site list edits, removes and adds a site", () => {
    const { onChange } = mount("siteList", {
      value: ["A", "B"],
      listBounds: { minItems: 0, maxItems: 3 },
    });
    const group = screen.getByRole("group", { name: "Field label" });
    fireEvent.input(within(group).getByRole("textbox", { name: "Item 1" }), {
      target: { value: "AA" },
    });
    expect(onChange).toHaveBeenLastCalledWith(["AA", "B"]);
    fireEvent.click(within(group).getByRole("button", { name: "Remove B" }));
    expect(onChange).toHaveBeenLastCalledWith(["A"]);
    const add = within(group).getByRole("button", { name: "Add site" });
    expect(add.hasAttribute("disabled")).toBe(true);
    const name = within(group).getByRole("textbox", { name: "New site name" });
    fireEvent.input(name, { target: { value: "  C  " } });
    fireEvent.click(add);
    expect(onChange).toHaveBeenLastCalledWith(["A", "B", "C"]);
    expect(name instanceof HTMLInputElement ? name.value : "x").toBe("");
  });

  it("site list adds with Enter, stops at its limit and says when it is empty", () => {
    const { onChange } = mount("siteList", {
      value: ["A"],
      listBounds: { minItems: 0, maxItems: 1 },
    });
    const name = screen.getByRole("textbox", { name: "New site name" });
    fireEvent.input(name, { target: { value: "B" } });
    expect(screen.getByRole("button", { name: "Add site" }).hasAttribute("disabled")).toBe(true);
    fireEvent.keyDown(name, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    cleanup();
    const second = mount("siteList", { value: [], listBounds: { minItems: 0, maxItems: 2 } });
    expect(screen.getByText("No sites")).toBeTruthy();
    const entry = screen.getByRole("textbox", { name: "New site name" });
    fireEvent.input(entry, { target: { value: "X" } });
    fireEvent.keyDown(entry, { key: "Enter" });
    expect(second.onChange).toHaveBeenCalledWith(["X"]);
  });

  it("C3-SET-156 a disabled site list shows the names of its entries read-only and has no add row", () => {
    const { onChange } = mount("siteList", {
      value: [
        { name: "Cardiac centre", kind: "server" },
        { name: "Dispatch", kind: "fax" },
      ],
      disabled: true,
    });
    const group = screen.getByRole("group", { name: "Field label" });
    expect(within(group).getByRole("textbox", { name: "Item 1" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(within(group).getByDisplayValue("Cardiac centre")).toBeTruthy();
    expect(within(group).getByDisplayValue("Dispatch")).toBeTruthy();
    expect(within(group).queryByRole("textbox", { name: "New site name" })).toBeNull();
    expect(within(group).queryByRole("button", { name: "Add site" })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("a disabled site list of texts keeps its texts, disables them and shows no add row", () => {
    const { onChange } = mount("siteList", { value: ["A", "B"], disabled: true });
    const group = screen.getByRole("group", { name: "Field label" });
    expect(within(group).getByRole("textbox", { name: "Item 1" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(within(group).getByDisplayValue("B")).toBeTruthy();
    expect(within(group).queryByRole("button", { name: "Add site" })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("battery changes its state and shows the charge only while charged", () => {
    const { onChange } = mount("battery", { value: { kind: "charged", chargePercent: 80 } });
    const group = screen.getByRole("group", { name: "Field label" });
    expect(within(group).getByRole("button", { name: "Value 80" })).toBeTruthy();
    fireEvent.click(within(group).getByRole("button", { name: "Decrease" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "charged", chargePercent: 79 });
    fireEvent.change(within(group).getByRole("combobox", { name: "Battery state" }), {
      target: { value: "faulty" },
    });
    expect(onChange).toHaveBeenLastCalledWith({ kind: "faulty" });
  });

  it("battery that is not charged has no charge and charges back to full", () => {
    const { onChange } = mount("battery", { value: { kind: "absent" } });
    expect(screen.queryByRole("button", { name: "Decrease" })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Battery state" }), {
      target: { value: "charged" },
    });
    expect(onChange).toHaveBeenLastCalledWith({ kind: "charged", chargePercent: 100 });
    fireEvent.change(screen.getByRole("combobox", { name: "Battery state" }), {
      target: { value: "unrecognised" },
    });
    expect(onChange).toHaveBeenLastCalledWith({ kind: "unrecognised" });
  });

  it("battery with an unreadable value shows an absent battery", () => {
    mount("battery", { value: "nonsense" });
    const select = screen.getByRole("combobox", { name: "Battery state" });
    expect(select instanceof HTMLSelectElement ? select.value : "").toBe("absent");
  });
});

describe("number and battery fields of a model with limits and kinds", () => {
  it("CC-10 shows no Off switch for a plain number", () => {
    mount("number", { value: 5 });
    expect(screen.queryByRole("button", { name: /Off$/u })).toBeNull();
  });

  it("CC-10 shows an Off switch beside the stepper for a number that also accepts off", () => {
    const { onChange } = mount("number", { value: 40, acceptsOff: true });
    const off = screen.getByRole("button", { name: "Field label: Off" });
    expect(off.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Value 40" })).toBeTruthy();
    fireEvent.click(off);
    expect(onChange).toHaveBeenLastCalledWith("off");
  });

  it("CC-10 shows a field that is off with the switch pressed and the stepper disabled", () => {
    const { onChange } = mount("number", { value: "off", acceptsOff: true });
    const off = screen.getByRole("button", { name: "Field label: Off" });
    expect(off.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Increase" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Decrease" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(off);
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it("CC-10 steps by the step of the schema", () => {
    const { onChange } = mount("number", { value: 120, bounds: { min: 120, max: 280, step: 10 } });
    fireEvent.click(screen.getByRole("button", { name: "Increase" }));
    expect(onChange).toHaveBeenLastCalledWith(130);
  });

  it("CC-10 disables the Off switch with the field", () => {
    mount("number", { value: 3, acceptsOff: true, disabled: true });
    expect(screen.getByRole("button", { name: "Field label: Off" }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  it("CC-10 offers only the battery kinds the schema allows", () => {
    mount("battery", {
      value: { kind: "charged", chargePercent: 50 },
      choices: [
        { value: "charged", label: "charged" },
        { value: "absent", label: "absent" },
      ],
    });
    const select = screen.getByRole("combobox", { name: "Battery state" });
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Charged", "Absent"]);
  });
});

describe("list edits", () => {
  it("replaces, removes and moves items without changing the list they came from", () => {
    const items: JsonValue[] = ["a", "b", "c"];
    expect(replaceAt(items, 1, "x")).toEqual(["a", "x", "c"]);
    expect(removeAt(items, 0)).toEqual(["b", "c"]);
    expect(moveItem(items, 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(items, 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveItem(items, 0, -1)).toEqual(["a", "b", "c"]);
    expect(moveItem(items, 2, 1)).toEqual(["a", "b", "c"]);
    expect(items).toEqual(["a", "b", "c"]);
    expect(listItems(null)).toEqual([]);
    expect(listItems("text")).toEqual([]);
  });
});
