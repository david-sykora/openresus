import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { FOUR_TARGETS, centreOf, fixedTargets } from "../input/input.test-support.js";
import { cleanupDevices, clientOf, renderDevice, stubBrowser } from "../view.test-support.js";
import { TouchSurface } from "./TouchSurface.js";

import type { MonitorB8Event } from "../machine/index.js";

const capture = vi.fn<(pointerId: number) => void>();

beforeEach(() => {
  stubBrowser();
  capture.mockClear();
  HTMLElement.prototype.setPointerCapture = capture;
});

afterEach(() => {
  cleanup();
  cleanupDevices();
});

/** The touch layer and what it sent. */
interface RenderedSurface {
  readonly surface: HTMLElement;
  readonly sent: MonitorB8Event[];
}

/** Renders the touch layer alone and records what it sends. */
function renderSurface(): RenderedSurface {
  const sent: MonitorB8Event[] = [];
  const view = render(() => (
    <TouchSurface
      send={(event) => {
        sent.push(event);
      }}
    />
  ));
  return { surface: view.getByTestId("monitor-b8-touch"), sent };
}

describe("MonitorB8 touch layer", () => {
  it("B8-CTL-020 B8-CTL-061 a press and a release inside the screen are two events with logical px, never one", () => {
    const { surface, sent } = renderSurface();
    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, ...clientOf(640, 512) });
    expect(sent).toEqual([{ type: "touch.press", x: 640, y: 512 }]);
    fireEvent.pointerUp(surface, { pointerId: 1, button: 0, ...clientOf(660, 530) });
    expect(sent).toEqual([
      { type: "touch.press", x: 640, y: 512 },
      { type: "touch.release", x: 660, y: 530 },
    ]);
    fireEvent.click(surface, { clientX: 1, clientY: 1 });
    expect(sent).toHaveLength(2);
  });

  it("B8-CTL-020 captures the pointer, so the release arrives even outside the screen, as a point outside it", () => {
    const { surface, sent } = renderSurface();
    fireEvent.pointerDown(surface, { pointerId: 4, button: 0, ...clientOf(10, 10) });
    expect(capture).toHaveBeenCalledWith(4);
    fireEvent.pointerUp(surface, { pointerId: 4, button: 0, clientX: 5, clientY: 5 });
    const release = sent[1];
    expect(release?.type).toBe("touch.release");
    expect(release?.type === "touch.release" && (release.x < 0 || release.y < 0)).toBe(true);
  });

  it("B8-CTL-025 while a pointer is down a second pointer has no effect until the first is released", () => {
    const { surface, sent } = renderSurface();
    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, ...clientOf(100, 100) });
    fireEvent.pointerDown(surface, { pointerId: 2, button: 0, ...clientOf(200, 200) });
    fireEvent.pointerUp(surface, { pointerId: 2, button: 0, ...clientOf(200, 200) });
    expect(sent).toEqual([{ type: "touch.press", x: 100, y: 100 }]);
    fireEvent.pointerUp(surface, { pointerId: 1, button: 0, ...clientOf(100, 100) });
    fireEvent.pointerDown(surface, { pointerId: 2, button: 0, ...clientOf(200, 200) });
    expect(sent.map((event) => event.type)).toEqual([
      "touch.press",
      "touch.release",
      "touch.press",
    ]);
  });

  it("B8-CTL-023 a cancelled touch and a lost capture are a release outside the screen, once", () => {
    for (const end of [fireEvent.pointerCancel, fireEvent.lostPointerCapture]) {
      const { surface, sent } = renderSurface();
      fireEvent.pointerDown(surface, { pointerId: 1, button: 0, ...clientOf(100, 100) });
      end(surface, { pointerId: 1 });
      end(surface, { pointerId: 1 });
      expect(sent).toEqual([
        { type: "touch.press", x: 100, y: 100 },
        { type: "touch.release", x: -1, y: -1 },
      ]);
      cleanup();
    }
  });

  it("B8-CTL-020 the secondary mouse button is no touch, and a release without a press sends nothing", () => {
    const { surface, sent } = renderSurface();
    fireEvent.pointerDown(surface, { pointerId: 1, button: 2, ...clientOf(100, 100) });
    fireEvent.pointerUp(surface, { pointerId: 1, button: 2, ...clientOf(100, 100) });
    expect(sent).toEqual([]);
    expect(capture).not.toHaveBeenCalled();
  });

  it("B8-CTL-020 a press while the screen has no size sends nothing, and a following release sends nothing", () => {
    const { surface, sent } = renderSurface();
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 0));
    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(surface, { pointerId: 1, button: 0, clientX: 10, clientY: 10 });
    expect(sent).toEqual([]);
  });

  it("B8-CTL-020 a release while the screen has no size is a release outside the screen", () => {
    const { surface, sent } = renderSurface();
    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, ...clientOf(100, 100) });
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 0));
    fireEvent.pointerUp(surface, { pointerId: 1, button: 0, clientX: 10, clientY: 10 });
    expect(sent[1]).toEqual({ type: "touch.release", x: -1, y: -1 });
  });

  it("B8-CTL-021 B8-CTL-022 B8-CTL-023 a touch through the whole view: focus at the press, the function at the release, nothing for a release elsewhere", () => {
    const device = renderDevice({
      setup: {
        ...monitorB8FactoryProfile,
        simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
      },
      runtime: { targets: fixedTargets(FOUR_TARGETS) },
    });
    const button = device.view.container.querySelector('[data-element-id="power_button"]');
    expect(button).not.toBeNull();
    if (button !== null) {
      fireEvent.pointerDown(button, { pointerId: 9, button: 0 });
      fireEvent.pointerUp(button, { pointerId: 9, button: 0 });
    }
    const surface = device.view.getByTestId("monitor-b8-touch");
    const [a, b] = FOUR_TARGETS;
    const first = a === undefined ? { x: 0, y: 0 } : centreOf(a);
    const second = b === undefined ? { x: 0, y: 0 } : centreOf(b);
    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, ...clientOf(first.x, first.y) });
    expect(device.runtime.snapshot().context.focus).toBe("a");
    expect(device.runtime.snapshot().context.messages.entries).toEqual([]);
    fireEvent.pointerUp(surface, { pointerId: 1, button: 0, ...clientOf(second.x, second.y) });
    expect(device.runtime.snapshot().context.messages.entries).toEqual([]);
    fireEvent.pointerDown(surface, { pointerId: 2, button: 0, ...clientOf(first.x, first.y) });
    fireEvent.pointerUp(surface, { pointerId: 2, button: 0, ...clientOf(first.x, first.y) });
    expect(device.runtime.snapshot().context.messages.entries).toHaveLength(1);
  });
});
