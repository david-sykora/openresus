import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Hotspot } from "./Hotspot.js";

import type { LayoutElement } from "../layout.js";

const RECT_ELEMENT: LayoutElement = {
  id: "power_button_outline",
  x: 10,
  y: 20,
  width: 100,
  height: 40,
  shape: "rect",
};

const ELLIPSE_ELEMENT: LayoutElement = {
  ...RECT_ELEMENT,
  id: "speed_dial_outline",
  shape: "ellipse",
};

const LABEL = "Power";

/** Records the order of the events a hotspot reports. */
function renderRecorded(element: LayoutElement = RECT_ELEMENT, debug = false): string[] {
  const events: string[] = [];
  render(() => (
    <Hotspot
      element={element}
      label={LABEL}
      debug={debug}
      onDown={() => events.push("down")}
      onUp={() => events.push("up")}
      onClick={() => events.push("click")}
    />
  ));
  return events;
}

function button(): HTMLElement {
  return screen.getByRole("button", { name: LABEL });
}

const setPointerCapture = vi.fn<(pointerId: number) => void>();

beforeEach(() => {
  setPointerCapture.mockClear();
  // jsdom does not implement pointer capture; this is a boundary stub that records the call.
  HTMLElement.prototype.setPointerCapture = setPointerCapture;
});

afterEach(() => {
  cleanup();
});

describe("Hotspot rendering", () => {
  it("is a button with the accessible name from the label", () => {
    renderRecorded();
    expect(button().tagName).toBe("BUTTON");
    expect(button().getAttribute("type")).toBe("button");
  });

  it("is positioned and sized from the layout element", () => {
    renderRecorded();
    const style = button().style;
    expect([style.left, style.top, style.width, style.height]).toEqual([
      "10px",
      "20px",
      "100px",
      "40px",
    ]);
    expect(style.borderRadius).toBe("");
  });

  it("gives an ellipse half the box as border radius on each axis", () => {
    renderRecorded(ELLIPSE_ELEMENT);
    expect(button().style.getPropertyValue("border-radius")).toBe("50px / 20px");
  });

  it("draws the element ID only in debug mode", () => {
    renderRecorded();
    expect(screen.queryByText("power_button_outline")).toBeNull();
    expect(button().dataset["debug"]).toBeUndefined();
    cleanup();
    renderRecorded(RECT_ELEMENT, true);
    expect(screen.getByText("power_button_outline")).toBeTruthy();
    expect(button().dataset["debug"]).toBe("true");
  });

  it("keeps its accessible name in debug mode", () => {
    renderRecorded(RECT_ELEMENT, true);
    expect(button().getAttribute("aria-label")).toBe(LABEL);
  });

  it("works without callbacks", () => {
    render(() => <Hotspot element={RECT_ELEMENT} label={LABEL} />);
    fireEvent.pointerDown(button(), { pointerId: 1, button: 0 });
    fireEvent.pointerUp(button(), { pointerId: 1, button: 0 });
    fireEvent.click(button(), { detail: 1 });
    fireEvent.keyDown(button(), { key: "Enter" });
    fireEvent.keyUp(button(), { key: "Enter" });
    expect(button()).toBeTruthy();
  });
});

describe("Hotspot pointer", () => {
  it("L15-CTL-060 reports separate down and up events for a pointer press", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 1, button: 0 });
    expect(events).toEqual(["down"]);
    fireEvent.pointerUp(button(), { pointerId: 1, button: 0 });
    expect(events).toEqual(["down", "up"]);
  });

  it("reports click after a completed pointer click", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 1, button: 0 });
    fireEvent.pointerUp(button(), { pointerId: 1, button: 0 });
    fireEvent.click(button(), { detail: 1 });
    expect(events).toEqual(["down", "up", "click"]);
  });

  it("captures the pointer on press so up still fires outside the button", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 7, button: 0 });
    expect(setPointerCapture).toHaveBeenCalledWith(7);
    // With capture the pointerup arrives at the button even when the pointer is elsewhere.
    fireEvent.pointerUp(button(), { pointerId: 7, button: 0, clientX: 9999, clientY: 9999 });
    expect(events).toEqual(["down", "up"]);
  });

  it("reports up when the pointer capture is lost", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 1, button: 0 });
    fireEvent.lostPointerCapture(button(), { pointerId: 1 });
    expect(events).toEqual(["down", "up"]);
  });

  it("reports up when the pointer is cancelled", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 1, button: 0 });
    fireEvent.pointerCancel(button(), { pointerId: 1 });
    expect(events).toEqual(["down", "up"]);
  });

  it("reports up only once when release and lost capture both arrive", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 1, button: 0 });
    fireEvent.pointerUp(button(), { pointerId: 1, button: 0 });
    fireEvent.lostPointerCapture(button(), { pointerId: 1 });
    expect(events).toEqual(["down", "up"]);
  });

  it("ignores a secondary mouse button", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 1, button: 2 });
    fireEvent.pointerUp(button(), { pointerId: 1, button: 2 });
    expect(events).toEqual([]);
    expect(setPointerCapture).not.toHaveBeenCalled();
  });

  it("ignores a second pointer while one press is in progress", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 1, button: 0 });
    fireEvent.pointerDown(button(), { pointerId: 2, button: 0 });
    fireEvent.pointerUp(button(), { pointerId: 2, button: 0 });
    expect(events).toEqual(["down"]);
    fireEvent.pointerUp(button(), { pointerId: 1, button: 0 });
    expect(events).toEqual(["down", "up"]);
  });

  it("ignores a pointer release without a press", () => {
    const events = renderRecorded();
    fireEvent.pointerUp(button(), { pointerId: 1, button: 0 });
    expect(events).toEqual([]);
  });

  it("allows a new press after the previous one ended", () => {
    const events = renderRecorded();
    for (const pointerId of [1, 2]) {
      fireEvent.pointerDown(button(), { pointerId, button: 0 });
      fireEvent.pointerUp(button(), { pointerId, button: 0 });
    }
    expect(events).toEqual(["down", "up", "down", "up"]);
  });
});

describe("Hotspot click without a press", () => {
  it("reports down, up and click for a click from assistive technology", () => {
    const events = renderRecorded();
    fireEvent.click(button(), { detail: 0 });
    expect(events).toEqual(["down", "up", "click"]);
  });
});

describe("Hotspot keyboard", () => {
  it.each([
    ["Enter", "Enter"],
    ["Space", " "],
  ])("%s produces down on key down and up then click on key up", (_name, key) => {
    const events = renderRecorded();
    fireEvent.keyDown(button(), { key });
    expect(events).toEqual(["down"]);
    fireEvent.keyUp(button(), { key });
    expect(events).toEqual(["down", "up", "click"]);
  });

  it("L15-CTL-060 produces separate down and up events for keyboard activation", () => {
    const events = renderRecorded();
    fireEvent.keyDown(button(), { key: " " });
    fireEvent.keyUp(button(), { key: " " });
    expect(events.slice(0, 2)).toEqual(["down", "up"]);
  });

  it("ignores key repeat while a key is held", () => {
    const events = renderRecorded();
    fireEvent.keyDown(button(), { key: "Enter" });
    fireEvent.keyDown(button(), { key: "Enter", repeat: true });
    fireEvent.keyDown(button(), { key: "Enter", repeat: true });
    expect(events).toEqual(["down"]);
  });

  it("prevents the browser's own click for the activation keys", () => {
    renderRecorded();
    const keyDownAllowed = fireEvent.keyDown(button(), { key: "Enter" });
    const keyUpAllowed = fireEvent.keyUp(button(), { key: "Enter" });
    expect(keyDownAllowed).toBe(false);
    expect(keyUpAllowed).toBe(false);
  });

  it("does not react to other keys", () => {
    const events = renderRecorded();
    const allowed = fireEvent.keyDown(button(), { key: "a" });
    fireEvent.keyUp(button(), { key: "a" });
    expect(events).toEqual([]);
    expect(allowed).toBe(true);
  });

  it("ignores a key up without a key down", () => {
    const events = renderRecorded();
    fireEvent.keyUp(button(), { key: "Enter" });
    expect(events).toEqual([]);
  });

  it("reports up without click when focus is lost while a key is held", () => {
    const events = renderRecorded();
    fireEvent.keyDown(button(), { key: "Enter" });
    fireEvent.blur(button());
    expect(events).toEqual(["down", "up"]);
    fireEvent.keyUp(button(), { key: "Enter" });
    expect(events).toEqual(["down", "up"]);
  });

  it("ignores blur when no key is held", () => {
    const events = renderRecorded();
    fireEvent.blur(button());
    expect(events).toEqual([]);
  });

  it("does not start a keyboard press while a pointer press is in progress", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(button(), { pointerId: 1, button: 0 });
    fireEvent.keyDown(button(), { key: "Enter" });
    fireEvent.keyUp(button(), { key: "Enter" });
    expect(events).toEqual(["down"]);
  });

  it("can be focused with the keyboard", () => {
    renderRecorded();
    button().focus();
    expect(document.activeElement).toBe(button());
  });
});
