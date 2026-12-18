import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DETENT_DEGREES } from "@openresus/device-sdk/controls";
import { catalogues, createTranslator } from "@openresus/i18n";

import { createTestHost } from "../host.test-support.js";
import { MonitorD3View } from "../MonitorD3View.js";
import { createMonitorD3Runtime } from "../runtime.js";
import { FRONT_CONTROLS } from "./controls.js";
import { FrontControlView } from "./FrontControlView.js";

import type { MonitorD3Event } from "../machine/index.js";
import type { MonitorD3Runtime } from "../runtime.js";

/** The centre and size of the knob in the fake layout of the page: a 100 px square at the origin. */
const BOX = { left: 0, top: 0, width: 100, height: 100 } as const;
const CENTRE = 50;

beforeEach(() => {
  // jsdom does not implement pointer capture or layout; these boundary stubs give the knob a box and accept the capture.
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
  HTMLElement.prototype.getBoundingClientRect = (): DOMRect =>
    new DOMRect(BOX.left, BOX.top, BOX.width, BOX.height);
});

const runtimes: MonitorD3Runtime[] = [];

afterEach(() => {
  cleanup();
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

const CW: MonitorD3Event = { type: "navKnob.rotateCw" };
const CCW: MonitorD3Event = { type: "navKnob.rotateCcw" };
const PRESS: MonitorD3Event = { type: "navKnob.press" };

/** The navigation knob with the events it sent recorded. */
interface RenderedKnob {
  readonly knob: HTMLElement;
  readonly sent: MonitorD3Event[];
}

function renderKnob(): RenderedKnob {
  const control = FRONT_CONTROLS.find((entry) => entry.element.id === "navKnob");
  if (control === undefined) {
    throw new Error("No navigation knob in the controls of the front");
  }
  const sent: MonitorD3Event[] = [];
  const view = render(() => (
    <FrontControlView
      control={control}
      label="Navigation knob"
      send={(event) => sent.push(event)}
    />
  ));
  return { knob: view.getByRole("button", { name: "Navigation knob" }), sent };
}

/** A client point of a pointer event. */
interface ClientPoint {
  readonly clientX: number;
  readonly clientY: number;
}

/** A client point at an angle (degrees, clockwise from east) on a circle of 40 px around the centre. */
function pointAt(angle: number, radius = 40): ClientPoint {
  const radians = (angle * Math.PI) / 180;
  return {
    clientX: CENTRE + radius * Math.cos(radians),
    clientY: CENTRE + radius * Math.sin(radians),
  };
}

/** Drags the pointer from one angle to the others in order, starting outside the centre. */
function drag(knob: HTMLElement, angles: readonly number[]): void {
  const [first, ...rest] = angles;
  fireEvent.pointerDown(knob, { pointerId: 1, button: 0, ...pointAt(first ?? 0) });
  for (const angle of rest) {
    fireEvent.pointerMove(knob, { pointerId: 1, ...pointAt(angle) });
  }
  fireEvent.pointerUp(knob, { pointerId: 1 });
}

describe("MonitorD3 navigation knob: wheel, drag and press", () => {
  it("D3-CTL-050 D3-CTL-057 one wheel event is one detent, wheel down clockwise and wheel up counter-clockwise, in order", () => {
    const { knob, sent } = renderKnob();
    fireEvent.wheel(knob, { deltaY: 100 });
    fireEvent.wheel(knob, { deltaY: -3 });
    fireEvent.wheel(knob, { deltaY: 1 });
    expect(sent).toEqual([CW, CCW, CW]);
  });

  it("D3-CTL-050 a wheel event without vertical movement sends nothing", () => {
    const { knob, sent } = renderKnob();
    fireEvent.wheel(knob, { deltaX: 40, deltaY: 0 });
    expect(sent).toEqual([]);
  });

  it("D3-CTL-050 a drag around the centre is one detent per 30 degrees: 29 degrees nothing, 31 degrees one, 61 degrees two", () => {
    expect(DETENT_DEGREES).toBe(30);
    const none = renderKnob();
    drag(none.knob, [0, 29]);
    expect(none.sent).toEqual([]);
    cleanup();
    const one = renderKnob();
    drag(one.knob, [0, 31]);
    expect(one.sent).toEqual([CW]);
    cleanup();
    const two = renderKnob();
    drag(two.knob, [0, 61]);
    expect(two.sent).toEqual([CW, CW]);
  });

  it("D3-CTL-050 clockwise is Cw and counter-clockwise Ccw: a drag from 90 to 60 degrees is one counter-clockwise detent", () => {
    const { knob, sent } = renderKnob();
    drag(knob, [90, 60]);
    expect(sent).toEqual([CCW]);
  });

  it("D3-CTL-051 a click or tap on the centre of the knob sends navKnob.press, and a drag does not press", () => {
    const { knob, sent } = renderKnob();
    fireEvent.pointerDown(knob, { pointerId: 1, button: 0, clientX: CENTRE, clientY: CENTRE });
    fireEvent.pointerUp(knob, { pointerId: 1, button: 0, clientX: CENTRE, clientY: CENTRE });
    fireEvent.click(knob, { clientX: CENTRE, clientY: CENTRE, detail: 1 });
    expect(sent).toEqual([PRESS]);
    drag(knob, [0, 31]);
    fireEvent.click(knob, {
      clientX: pointAt(31).clientX,
      clientY: pointAt(31).clientY,
      detail: 1,
    });
    expect(sent).toEqual([PRESS, CW]);
  });

  it("D3-CTL-051 a click without a pointer position, as assistive technology makes it, presses the knob", () => {
    const { knob, sent } = renderKnob();
    fireEvent.click(knob);
    expect(sent).toEqual([PRESS]);
  });
});

/** The device stage with the events the machine received recorded. */
interface RenderedStage {
  readonly stage: HTMLElement;
  readonly sent: MonitorD3Event[];
}

describe("MonitorD3 navigation knob: keyboard", () => {
  /** The whole view with the events the machine received recorded. */
  function renderView(): RenderedStage {
    const host = createTestHost();
    const runtime = createMonitorD3Runtime(host.context, { wallClock: host.wallClock });
    runtimes.push(runtime);
    const sent: MonitorD3Event[] = [];
    const recording: MonitorD3Runtime = {
      ...runtime,
      send: (event) => {
        sent.push(event);
        runtime.send(event);
      },
    };
    const view = render(() => (
      <MonitorD3View runtime={recording} i18n={createTranslator({ locale: "en", catalogues })} />
    ));
    return { stage: view.getByTestId("monitor-d3"), sent };
  }

  it("D3-CTL-052 on the focused stage Arrow Down and Right turn one detent clockwise, Arrow Up and Left counter-clockwise", () => {
    const { stage, sent } = renderView();
    for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"]) {
      fireEvent.keyDown(stage, { key });
    }
    expect(sent).toEqual([CW, CW, CCW, CCW]);
  });

  it("D3-CTL-052 on the focused stage Enter and Space press the knob", () => {
    const { stage, sent } = renderView();
    fireEvent.keyDown(stage, { key: "Enter" });
    fireEvent.keyDown(stage, { key: " " });
    expect(sent).toEqual([PRESS, PRESS]);
  });

  it("D3-CTL-052 other keys and a held key send nothing, and a key that a control inside the stage receives is that control's own", () => {
    const { stage, sent } = renderView();
    fireEvent.keyDown(stage, { key: "a" });
    fireEvent.keyDown(stage, { key: "Escape" });
    fireEvent.keyDown(stage, { key: "ArrowDown", repeat: true });
    expect(sent).toEqual([]);
    const modeKnob = stage.querySelector('[data-element-id="modeKnob"]');
    expect(modeKnob).not.toBeNull();
    if (modeKnob !== null) {
      fireEvent.keyDown(modeKnob, { key: "ArrowDown" });
    }
    expect(sent).toEqual([{ type: "modeKnob.rotate", delta: 1 }]);
  });
});
