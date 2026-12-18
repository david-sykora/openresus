import { describe, expect, it } from "vitest";

import { itemAt, moveRadioFocus, nextRovingIndex, parseStepperEntry } from "./roving-index.js";

describe("roving index", () => {
  it("moves with the arrows and Home and End, and wraps", () => {
    expect(nextRovingIndex(0, 3, "ArrowRight")).toBe(1);
    expect(nextRovingIndex(2, 3, "ArrowDown")).toBe(0);
    expect(nextRovingIndex(0, 3, "ArrowLeft")).toBe(2);
    expect(nextRovingIndex(1, 3, "ArrowUp")).toBe(0);
    expect(nextRovingIndex(2, 3, "Home")).toBe(0);
    expect(nextRovingIndex(0, 3, "End")).toBe(2);
    expect(nextRovingIndex(0, 3, "a")).toBeUndefined();
    expect(nextRovingIndex(0, 0, "Home")).toBeUndefined();
  });

  it("reads an item by walking the list", () => {
    expect(itemAt(["a", "b"], 1)).toBe("b");
    expect(itemAt(["a"], 3)).toBeUndefined();
  });

  it("moves the focus along the radios of a group and leaves Space and Enter alone", () => {
    const group = document.createElement("div");
    const radios = ["a", "b", "c"].map((name) => {
      const radio = document.createElement("button");
      radio.setAttribute("role", "radio");
      radio.textContent = name;
      group.append(radio);
      return radio;
    });
    document.body.append(group);
    group.addEventListener("keydown", moveRadioFocus);
    const press = (key: string): boolean =>
      group.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true }));
    itemAt(radios, 0)?.focus();
    expect(press("ArrowRight")).toBe(false);
    expect(document.activeElement).toBe(itemAt(radios, 1));
    expect(press("End")).toBe(false);
    expect(document.activeElement).toBe(itemAt(radios, 2));
    expect(press("Enter")).toBe(true);
    expect(document.activeElement).toBe(itemAt(radios, 2));
    group.remove();
  });

  it("accepts a stepper entry only inside the inclusive range", () => {
    expect(parseStepperEntry("0", 0, 10)).toBe(0);
    expect(parseStepperEntry("10", 0, 10)).toBe(10);
    expect(parseStepperEntry("-1", 0, 10)).toBeUndefined();
    expect(parseStepperEntry("11", 0, 10)).toBeUndefined();
    expect(parseStepperEntry("3.5", 0, 10)).toBeUndefined();
    expect(parseStepperEntry("x", 0, 10)).toBeUndefined();
  });

  it("accepts a typed decimal on the grid of a fractional step and rejects one off it", () => {
    expect(parseStepperEntry("36.5", 25, 45, 0.1)).toBe(36.5);
    expect(parseStepperEntry("37", 25, 45, 0.1)).toBe(37);
    expect(parseStepperEntry("25", 25, 45, 0.1)).toBe(25);
    expect(parseStepperEntry("25.0", 25, 45, 0.1)).toBe(25);
    expect(parseStepperEntry("45.0", 25, 45, 0.1)).toBe(45);
    expect(parseStepperEntry("25.1", 25, 45, 0.1)).toBe(25.1);
    expect(parseStepperEntry("44.9", 25, 45, 0.1)).toBe(44.9);
    expect(parseStepperEntry("24.9", 25, 45, 0.1)).toBeUndefined();
    expect(parseStepperEntry("45.1", 25, 45, 0.1)).toBeUndefined();
    expect(parseStepperEntry("36.55", 25, 45, 0.1)).toBeUndefined();
    expect(parseStepperEntry("36.", 25, 45, 0.1)).toBeUndefined();
    expect(parseStepperEntry("x", 25, 45, 0.1)).toBeUndefined();
  });

  it("counts a fractional step from the minimum and keeps the whole numbers of a whole step", () => {
    expect(parseStepperEntry("1.25", 1, 3, 0.25)).toBe(1.25);
    expect(parseStepperEntry("1.3", 1, 3, 0.25)).toBeUndefined();
    expect(parseStepperEntry("3.5", 0, 10, 1)).toBeUndefined();
    expect(parseStepperEntry("3.5", 0, 10, 5)).toBeUndefined();
    expect(parseStepperEntry("7", 0, 10, 5)).toBe(7);
  });
});
