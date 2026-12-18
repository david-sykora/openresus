import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { deviceLayout } from "../layout.generated.js";
import { MODE_KNOB_DETENT_DEGREES } from "./mode-knob-input.js";
import { ModeKnob } from "./ModeKnob.js";

import type { MonitorD3Event } from "../machine/index.js";

/** The centre and size of the knob body in the fake layout of the page: a 100 px square at the origin. */
const BOX = { left: 0, top: 0, width: 100, height: 100 } as const;
const CENTRE = 50;

beforeEach(() => {
  // jsdom does not implement pointer capture or layout; these boundary stubs give the knob a box and accept the capture.
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
  HTMLElement.prototype.getBoundingClientRect = (): DOMRect =>
    new DOMRect(BOX.left, BOX.top, BOX.width, BOX.height);
});

afterEach(cleanup);

/** The knob body with the events it sent recorded. */
interface RenderedKnob {
  readonly body: HTMLElement;
  readonly sent: MonitorD3Event[];
}

/** A client point of a pointer event. */
interface ClientPoint {
  readonly clientX: number;
  readonly clientY: number;
}

function renderKnob(): RenderedKnob {
  const sent: MonitorD3Event[] = [];
  const view = render(() => (
    <ModeKnob
      element={deviceLayout.elements.modeKnob}
      label="Mode Select knob"
      send={(event) => sent.push(event)}
    />
  ));
  return { body: view.getByRole("button", { name: "Mode Select knob" }), sent };
}

/** The client point at an angle (degrees, clockwise from east) on a circle around the centre of the box. */
function pointAt(angle: number): ClientPoint {
  const radians = (angle * Math.PI) / 180;
  return { clientX: CENTRE + 40 * Math.cos(radians), clientY: CENTRE + 40 * Math.sin(radians) };
}

/** Drags the pointer from one angle to the others in order. */
function drag(body: HTMLElement, angles: readonly number[]): void {
  const [first, ...rest] = angles;
  fireEvent.pointerDown(body, { pointerId: 1, button: 0, ...pointAt(first ?? 0) });
  for (const angle of rest) {
    fireEvent.pointerMove(body, { pointerId: 1, ...pointAt(angle) });
  }
  fireEvent.pointerUp(body, { pointerId: 1 });
}

const CW: MonitorD3Event = { type: "modeKnob.rotate", delta: 1 };
const CCW: MonitorD3Event = { type: "modeKnob.rotate", delta: -1 };

describe("MonitorD3 mode knob body: wheel", () => {
  it("D3-CTL-061 one wheel event is one detent, wheel down clockwise and wheel up counter-clockwise", () => {
    const { body, sent } = renderKnob();
    fireEvent.wheel(body, { deltaY: 100 });
    fireEvent.wheel(body, { deltaY: -3 });
    fireEvent.wheel(body, { deltaY: 1 });
    expect(sent).toEqual([CW, CCW, CW]);
  });

  it("D3-CTL-061 a wheel event without vertical movement sends nothing", () => {
    const { body, sent } = renderKnob();
    fireEvent.wheel(body, { deltaX: 40, deltaY: 0 });
    expect(sent).toEqual([]);
  });
});

describe("MonitorD3 mode knob body: drag", () => {
  it("D3-CTL-061 a drag of 45 degrees is one detent: 44 degrees nothing, 45 degrees one", () => {
    expect(MODE_KNOB_DETENT_DEGREES).toBe(45);
    const first = renderKnob();
    drag(first.body, [0, 44]);
    expect(first.sent).toEqual([]);
    cleanup();
    const second = renderKnob();
    drag(second.body, [0, 45]);
    expect(second.sent).toEqual([CW]);
  });

  it("D3-CTL-061 a drag counter-clockwise gives counter-clockwise detents, and 100 degrees in one move are two detents", () => {
    const first = renderKnob();
    drag(first.body, [90, 45]);
    expect(first.sent).toEqual([CCW]);
    cleanup();
    const second = renderKnob();
    drag(second.body, [0, 100]);
    expect(second.sent).toEqual([CW, CW]);
  });

  it("D3-CTL-061 the partial turn is kept between moves and turning back reduces it", () => {
    const first = renderKnob();
    drag(first.body, [0, 30, 60]);
    expect(first.sent).toEqual([CW]);
    cleanup();
    const second = renderKnob();
    drag(second.body, [0, 40, 20, 60]);
    expect(second.sent).toEqual([CW]);
  });

  it("D3-CTL-061 a move across the -180 and 180 degree boundary is a small turn, not a nearly full one", () => {
    const { body, sent } = renderKnob();
    drag(body, [170, -170]);
    expect(sent).toEqual([]);
    cleanup();
    const second = renderKnob();
    drag(second.body, [150, -150]);
    expect(second.sent).toEqual([CW]);
  });

  it("D3-CTL-061 only the primary button starts a drag, a second pointer is ignored while one drags, and a move without a drag sends nothing", () => {
    const { body, sent } = renderKnob();
    fireEvent.pointerMove(body, { pointerId: 1, ...pointAt(90) });
    fireEvent.pointerDown(body, { pointerId: 1, button: 2, ...pointAt(0) });
    fireEvent.pointerMove(body, { pointerId: 1, ...pointAt(90) });
    expect(sent).toEqual([]);
    fireEvent.pointerDown(body, { pointerId: 1, button: 0, ...pointAt(0) });
    fireEvent.pointerDown(body, { pointerId: 2, button: 0, ...pointAt(0) });
    fireEvent.pointerMove(body, { pointerId: 2, ...pointAt(90) });
    expect(sent).toEqual([]);
    fireEvent.pointerMove(body, { pointerId: 1, ...pointAt(50) });
    expect(sent).toEqual([CW]);
  });

  it("D3-CTL-061 a drag ends at the pointer up, at a cancel and when the capture is lost: the next move sends nothing", () => {
    for (const end of [
      fireEvent.pointerUp,
      fireEvent.pointerCancel,
      fireEvent.lostPointerCapture,
    ]) {
      cleanup();
      const { body, sent } = renderKnob();
      fireEvent.pointerDown(body, { pointerId: 1, button: 0, ...pointAt(0) });
      end(body, { pointerId: 1 });
      fireEvent.pointerMove(body, { pointerId: 1, ...pointAt(90) });
      expect(sent).toEqual([]);
    }
  });
});

describe("MonitorD3 mode knob body: keyboard and click", () => {
  it("D3-CTL-062 Arrow Right and Arrow Down turn one detent clockwise, Arrow Left and Arrow Up one detent counter-clockwise", () => {
    const { body, sent } = renderKnob();
    for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
      fireEvent.keyDown(body, { key });
    }
    expect(sent).toEqual([CW, CW, CCW, CCW]);
  });

  it("D3-CTL-062 other keys send nothing: Enter and Space do not press the knob body", () => {
    const { body, sent } = renderKnob();
    for (const key of ["Enter", " ", "a", "Tab"]) {
      fireEvent.keyDown(body, { key });
    }
    expect(sent).toEqual([]);
  });

  it("D3-CTL-064 a click on the knob body sends nothing: the knob cannot be pressed", () => {
    const { body, sent } = renderKnob();
    fireEvent.pointerDown(body, { pointerId: 1, button: 0, ...pointAt(0) });
    fireEvent.pointerUp(body, { pointerId: 1 });
    fireEvent.click(body);
    expect(sent).toEqual([]);
  });

  it("D3-CTL-014 the knob body is a button with the name from the catalogue over the layout element of the modeKnob", () => {
    const { body } = renderKnob();
    expect(body.getAttribute("data-element-id")).toBe("modeKnob");
    expect(body.style.width).toBe(`${String(deviceLayout.elements.modeKnob.width)}px`);
    expect(body.style.borderRadius).toContain("/");
  });
});
