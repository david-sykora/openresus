import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RotaryControl } from "./RotaryControl.js";

import type { LayoutElement } from "../layout.js";

const DIAL: LayoutElement = {
  id: "speed_dial_outline",
  x: 10,
  y: 20,
  width: 200,
  height: 200,
  shape: "ellipse",
};

const LABEL = "Speed Dial";

/** The dial as it appears on screen: 200 px square, centre at (100, 100), press area radius 50. */
const BOX = { left: 0, top: 0, width: 200, height: 200 };

const setPointerCapture = vi.fn<(pointerId: number) => void>();

/** Optional settings of the dial under test. */
interface DialSettings {
  readonly centreRatio?: number;
  readonly debug?: boolean;
  readonly element?: LayoutElement;
}

/** A position in client px. */
interface ClientPosition {
  readonly clientX: number;
  readonly clientY: number;
}

/** Records what a dial reports, in order: `r+1`, `r-3`, `press`. */
function renderRecorded(props: DialSettings = {}): string[] {
  const events: string[] = [];
  render(() => (
    <RotaryControl
      element={props.element ?? DIAL}
      label={LABEL}
      {...(props.centreRatio === undefined ? {} : { centreRatio: props.centreRatio })}
      {...(props.debug === undefined ? {} : { debug: props.debug })}
      onRotate={(delta) => events.push(`r${delta > 0 ? "+" : ""}${String(delta)}`)}
      onPress={() => events.push("press")}
    />
  ));
  return events;
}

function dial(): HTMLElement {
  return screen.getByRole("button", { name: LABEL });
}

/** Client position at an angle (clockwise degrees from the right) and distance from the centre. */
function at(angleDegrees: number, distance = 80): ClientPosition {
  const radians = (angleDegrees * Math.PI) / 180;
  return {
    clientX: 100 + distance * Math.cos(radians),
    clientY: 100 + distance * Math.sin(radians),
  };
}

function down(angle: number, pointerId = 1, distance = 80): void {
  fireEvent.pointerDown(dial(), { pointerId, button: 0, ...at(angle, distance) });
}

function move(angle: number, pointerId = 1): void {
  fireEvent.pointerMove(dial(), { pointerId, ...at(angle) });
}

beforeEach(() => {
  setPointerCapture.mockClear();
  // jsdom has no layout and no pointer capture; these are boundary stubs.
  HTMLElement.prototype.setPointerCapture = setPointerCapture;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    ...BOX,
    right: BOX.left + BOX.width,
    bottom: BOX.top + BOX.height,
    x: BOX.left,
    y: BOX.top,
    toJSON: () => BOX,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("RotaryControl rendering", () => {
  it("is a button with the accessible name from the label", () => {
    renderRecorded();
    expect(dial().tagName).toBe("BUTTON");
    expect(dial().getAttribute("data-element-id")).toBe("speed_dial_outline");
  });

  it("is placed from the layout element in px with an elliptical outline", () => {
    renderRecorded();
    expect(dial().style.left).toBe("10px");
    expect(dial().style.top).toBe("20px");
    expect(dial().style.width).toBe("200px");
    expect(dial().style.height).toBe("200px");
    expect(dial().style.borderRadius).toBe("100px / 100px");
  });

  it("has a plain box for a rect element", () => {
    renderRecorded({ element: { ...DIAL, shape: "rect" } });
    expect(dial().style.borderRadius).toBe("");
  });

  it("draws the element id in debug mode only", () => {
    renderRecorded({ debug: true });
    expect(screen.getByText("speed_dial_outline")).toBeTruthy();
    expect(dial().getAttribute("aria-label")).toBe(LABEL);
    cleanup();
    renderRecorded();
    expect(screen.queryByText("speed_dial_outline")).toBeNull();
  });

  it("can be focused with the keyboard", () => {
    renderRecorded();
    dial().focus();
    expect(document.activeElement).toBe(dial());
  });

  it("works without callbacks", () => {
    render(() => <RotaryControl element={DIAL} label={LABEL} />);
    fireEvent.wheel(dial(), { deltaY: 1 });
    fireEvent.keyDown(dial(), { key: "Enter" });
    fireEvent.click(dial(), { detail: 0 });
    down(0);
    move(90);
    expect(dial()).toBeTruthy();
  });
});

describe("RotaryControl mouse wheel", () => {
  it("L15-CTL-050 makes one detent per wheel event, down is clockwise (+1)", () => {
    const events = renderRecorded();
    fireEvent.wheel(dial(), { deltaY: 100 });
    fireEvent.wheel(dial(), { deltaY: -100 });
    expect(events).toEqual(["r+1", "r-1"]);
  });

  it("L15-CTL-050 makes one detent whatever the size of the wheel step", () => {
    const events = renderRecorded();
    fireEvent.wheel(dial(), { deltaY: 1 });
    fireEvent.wheel(dial(), { deltaY: 1200 });
    fireEvent.wheel(dial(), { deltaY: -0.5 });
    expect(events).toEqual(["r+1", "r+1", "r-1"]);
  });

  it("L15-CTL-050 ignores a wheel event without vertical movement and lets the page scroll", () => {
    const events = renderRecorded();
    const allowed = fireEvent.wheel(dial(), { deltaX: 40, deltaY: 0 });
    expect(events).toEqual([]);
    expect(allowed).toBe(true);
  });

  it("L15-CTL-050 stops the page from scrolling when the wheel turns the dial", () => {
    renderRecorded();
    expect(fireEvent.wheel(dial(), { deltaY: 100 })).toBe(false);
  });
});

describe("RotaryControl drag", () => {
  it("L15-CTL-050 makes one detent per 30 degrees of drag around the centre", () => {
    const events = renderRecorded();
    down(0);
    move(29);
    expect(events).toEqual([]);
    move(30.5);
    expect(events).toEqual(["r+1"]);
    move(90.5);
    expect(events).toEqual(["r+1", "r+2"]);
  });

  it("L15-CTL-050 turns counter-clockwise for a drag against the clock", () => {
    const events = renderRecorded();
    down(0);
    move(-30.5);
    move(-60.5);
    expect(events).toEqual(["r-1", "r-1"]);
  });

  it("L15-CTL-050 captures the pointer so the drag goes on outside the dial", () => {
    renderRecorded();
    down(0, 7);
    expect(setPointerCapture).toHaveBeenCalledWith(7);
  });

  it("L15-CTL-050 stops the drag on release, cancel and lost capture", () => {
    const endings: readonly (() => void)[] = [
      (): void => {
        fireEvent.pointerUp(dial(), { pointerId: 1 });
      },
      (): void => {
        fireEvent.pointerCancel(dial(), { pointerId: 1 });
      },
      (): void => {
        fireEvent.lostPointerCapture(dial(), { pointerId: 1 });
      },
    ];
    for (const end of endings) {
      const events = renderRecorded();
      down(0);
      end();
      move(90);
      expect(events).toEqual([]);
      cleanup();
    }
  });

  it("L15-CTL-050 allows a new drag after the previous one ended", () => {
    const events = renderRecorded();
    down(0);
    fireEvent.pointerUp(dial(), { pointerId: 1 });
    down(0, 2);
    move(30.5, 2);
    expect(events).toEqual(["r+1"]);
  });

  it("L15-CTL-050 ignores moves of another pointer and a second pointer going down", () => {
    const events = renderRecorded();
    down(0, 1);
    down(90, 2);
    move(60, 2);
    expect(events).toEqual([]);
    move(30.5, 1);
    expect(events).toEqual(["r+1"]);
  });

  it("L15-CTL-050 ignores pointer moves without a drag", () => {
    const events = renderRecorded();
    move(90);
    expect(events).toEqual([]);
  });

  it("L15-CTL-050 ignores the secondary mouse button", () => {
    const events = renderRecorded();
    fireEvent.pointerDown(dial(), { pointerId: 1, button: 2, ...at(0) });
    move(90);
    expect(events).toEqual([]);
    expect(setPointerCapture).not.toHaveBeenCalled();
  });

  it("L15-CTL-050 does not drag from a press in the centre", () => {
    const events = renderRecorded();
    down(0, 1, 10);
    move(90);
    expect(events).toEqual([]);
    expect(setPointerCapture).not.toHaveBeenCalled();
  });
});

describe("RotaryControl press", () => {
  it("L15-CTL-051 presses on a click in the centre", () => {
    const events = renderRecorded();
    down(0, 1, 10);
    fireEvent.pointerUp(dial(), { pointerId: 1 });
    fireEvent.click(dial(), { detail: 1, ...at(0, 10) });
    expect(events).toEqual(["press"]);
  });

  it("L15-CTL-051 includes the edge of the press area and excludes beyond it (radius 50 at ratio 0.5)", () => {
    const events = renderRecorded();
    fireEvent.click(dial(), { detail: 1, ...at(0, 50) });
    expect(events).toEqual(["press"]);
    fireEvent.click(dial(), { detail: 1, ...at(0, 50.5) });
    expect(events).toEqual(["press"]);
  });

  it("L15-CTL-051 makes the press area follow the centre ratio of the props", () => {
    const events = renderRecorded({ centreRatio: 0.8 });
    fireEvent.click(dial(), { detail: 1, ...at(0, 70) });
    expect(events).toEqual(["press"]);
  });

  it("L15-CTL-051 does not press when the tap lands on the ring", () => {
    const events = renderRecorded();
    down(0);
    fireEvent.pointerUp(dial(), { pointerId: 1 });
    fireEvent.click(dial(), { detail: 1, ...at(0) });
    expect(events).toEqual([]);
  });

  it("L15-CTL-051 does not press when a drag ends with a click in the centre", () => {
    const events = renderRecorded();
    down(0);
    move(60.5);
    fireEvent.pointerUp(dial(), { pointerId: 1 });
    fireEvent.click(dial(), { detail: 1, ...at(0, 10) });
    expect(events).toEqual(["r+2"]);
  });

  it("L15-CTL-051 presses again after a drag when the next press starts in the centre", () => {
    const events = renderRecorded();
    down(0);
    fireEvent.pointerUp(dial(), { pointerId: 1 });
    fireEvent.click(dial(), { detail: 1, ...at(0) });
    down(0, 2, 10);
    fireEvent.pointerUp(dial(), { pointerId: 2 });
    fireEvent.click(dial(), { detail: 1, ...at(0, 10) });
    expect(events).toEqual(["press"]);
  });

  it("L15-CTL-051 presses on a click from assistive technology, which has no pointer position", () => {
    const events = renderRecorded();
    fireEvent.click(dial(), { detail: 0 });
    expect(events).toEqual(["press"]);
  });
});

describe("RotaryControl keyboard", () => {
  it("L15-CTL-052 rotates with Arrow Up (-1) and Arrow Down (+1) when focused", () => {
    const events = renderRecorded();
    fireEvent.keyDown(dial(), { key: "ArrowUp" });
    fireEvent.keyDown(dial(), { key: "ArrowDown" });
    fireEvent.keyDown(dial(), { key: "ArrowDown", repeat: true });
    expect(events).toEqual(["r-1", "r+1", "r+1"]);
  });

  it("L15-CTL-052 presses with Enter and ignores the repeat of a held key", () => {
    const events = renderRecorded();
    fireEvent.keyDown(dial(), { key: "Enter" });
    fireEvent.keyDown(dial(), { key: "Enter", repeat: true });
    expect(events).toEqual(["press"]);
  });

  it("L15-CTL-052 keeps the browser from scrolling or clicking for the keys it handles", () => {
    renderRecorded();
    expect(fireEvent.keyDown(dial(), { key: "ArrowUp" })).toBe(false);
    expect(fireEvent.keyDown(dial(), { key: "ArrowDown" })).toBe(false);
    expect(fireEvent.keyDown(dial(), { key: "Enter" })).toBe(false);
  });

  it("L15-CTL-052 leaves other keys alone", () => {
    const events = renderRecorded();
    expect(fireEvent.keyDown(dial(), { key: "a" })).toBe(true);
    expect(fireEvent.keyDown(dial(), { key: "Escape" })).toBe(true);
    expect(events).toEqual([]);
  });
});
