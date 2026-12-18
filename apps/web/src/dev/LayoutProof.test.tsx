import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { LayoutElement } from "@openresus/device-sdk";

import { devLayoutEntries } from "../devices/registry.js";
import { LayoutProof } from "./LayoutProof.js";

import type { DevLayoutEntry } from "../devices/registry.js";

afterEach(cleanup);

function entryOf(id: string): DevLayoutEntry {
  const entry = devLayoutEntries.find((candidate) => candidate.id === id);
  if (entry === undefined) {
    throw new Error(`The registry has no ${id} entry`);
  }
  return entry;
}

function layoutElementOf(entry: DevLayoutEntry, id: string): LayoutElement {
  const element = Object.values(entry.layout.elements).find((candidate) => candidate.id === id);
  if (element === undefined) {
    throw new Error(`The layout of ${entry.id} has no ${id} element`);
  }
  return element;
}

/** The horizontal and vertical scale of a `scale(x, y)` transform. */
function axisScalesOf(transform: string): readonly [number, number] {
  const match = /^scale\((.+), (.+)\)$/u.exec(transform);
  if (match === null) {
    throw new Error(`Not a two-axis scale: ${transform}`);
  }
  return [Number(match[1]), Number(match[2])];
}

describe("LayoutProof of each device", () => {
  it.each([
    ["monitor-l15", 1744.17],
    ["monitor-c3", 1521.35],
    ["monitor-b8", 1153.85],
    ["monitor-d3", 1301.2],
  ])(
    "puts %s on the stage of its generated layout, %f x 1080 stage px, and the image at layout.image",
    (id, width) => {
      const entry = entryOf(id);
      render(() => <LayoutProof entry={entry} onEvent={vi.fn()} />);
      const stage = screen.getByTestId("fixed-stage");
      expect([stage.style.width, stage.style.height]).toEqual([
        `${String(entry.layout.stage.width)}px`,
        `${String(entry.layout.stage.height)}px`,
      ]);
      expect(entry.layout.stage).toMatchObject({ x: 0, y: 0, width, height: 1080 });
      const image = screen.getByAltText(`Front image of ${id}`);
      expect([image.style.left, image.style.top, image.style.width, image.style.height]).toEqual([
        `${String(entry.layout.image.x)}px`,
        `${String(entry.layout.image.y)}px`,
        `${String(entry.layout.image.width)}px`,
        `${String(entry.layout.image.height)}px`,
      ]);
    },
  );

  it("C3-CTL-058 shows monitor_area of MonitorC3 as the screen sub-stage and every other element as a hotspot", () => {
    const entry = entryOf("monitor-c3");
    render(() => <LayoutProof entry={entry} onEvent={vi.fn()} />);
    const elements = Object.values(entry.layout.elements);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(elements.length - 1);
    expect(buttons.map((button) => button.getAttribute("data-element-id"))).not.toContain(
      "monitor_area",
    );
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("640px");
    expect(subStage.style.height).toBe("480px");
    const area = entry.layout.elements["monitor_area"];
    expect(Number.parseFloat(subStage.style.left)).toBeCloseTo(area?.x ?? Number.NaN, 1);
    expect(Number.parseFloat(subStage.style.top)).toBeCloseTo(area?.y ?? Number.NaN, 1);
  });

  it("shows display_area of MonitorL15 as the screen sub-stage", () => {
    const entry = entryOf("monitor-l15");
    render(() => <LayoutProof entry={entry} onEvent={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(Object.keys(entry.layout.elements).length - 1);
    expect(buttons.map((button) => button.getAttribute("data-element-id"))).not.toContain(
      "display_area",
    );
    expect(screen.getByTestId("sub-stage").style.width).toBe("640px");
  });

  it("B8-CTL-012 shows display_area of MonitorB8 as a 1280 x 1024 sub-stage and every other element as a hotspot", () => {
    const entry = entryOf("monitor-b8");
    render(() => <LayoutProof entry={entry} onEvent={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.getAttribute("data-element-id")).sort()).toEqual([
      "alarm_light_left",
      "alarm_light_right",
      "knob",
      "mains_led",
      "power_button",
      "power_led",
    ]);
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("1280px");
    expect(subStage.style.height).toBe("1024px");
    const area = entry.layout.elements["display_area"];
    expect(Number.parseFloat(subStage.style.left)).toBeCloseTo(area?.x ?? Number.NaN, 1);
    expect(Number.parseFloat(subStage.style.top)).toBeCloseTo(area?.y ?? Number.NaN, 1);
    const scale = Number(/scale\((.+)\)/u.exec(subStage.style.transform)?.[1]);
    expect(scale * 1280).toBeCloseTo(area?.width ?? Number.NaN, 1);
    expect(scale * 1024).toBeCloseTo(area?.height ?? Number.NaN, 1);
  });

  it("D3-CTL-012 shows screen of MonitorD3 as an 800 x 480 sub-stage and every other element as a hotspot", () => {
    const entry = entryOf("monitor-d3");
    render(() => <LayoutProof entry={entry} onEvent={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    const ids = buttons.map((button) => button.getAttribute("data-element-id"));
    expect(buttons).toHaveLength(25);
    expect(ids).not.toContain("screen");
    expect(ids).toContain("alarmLamp");
    expect(ids).toContain("modeKnobAed");
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("800px");
    expect(subStage.style.height).toBe("480px");
    const area = layoutElementOf(entry, "screen");
    expect(Number.parseFloat(subStage.style.left)).toBeCloseTo(area.x, 1);
    expect(Number.parseFloat(subStage.style.top)).toBeCloseTo(area.y, 1);
  });

  it("D3-CTL-012 fills screen of MonitorD3 with the test pattern without a letterbox: one scale per axis, the area of the element", () => {
    const entry = entryOf("monitor-d3");
    render(() => <LayoutProof entry={entry} onEvent={vi.fn()} />);
    const subStage = screen.getByTestId("sub-stage");
    const area = layoutElementOf(entry, "screen");
    expect(Number.parseFloat(subStage.style.left)).toBeCloseTo(area.x, 2);
    expect(Number.parseFloat(subStage.style.top)).toBeCloseTo(area.y, 2);
    const [scaleX, scaleY] = axisScalesOf(subStage.style.transform);
    expect(scaleX * 800).toBeCloseTo(area.width, 2);
    expect(scaleY * 480).toBeCloseTo(area.height, 2);
  });

  it("keeps the uniform placement of the entries without screenFit", () => {
    for (const id of ["monitor-l15", "monitor-c3", "monitor-b8"]) {
      const entry = entryOf(id);
      render(() => <LayoutProof entry={entry} onEvent={vi.fn()} />);
      expect(screen.getByTestId("sub-stage").style.transform, id).toMatch(/^scale\([^,]+\)$/u);
      cleanup();
    }
  });

  it("uses the screen surface of the entry for the sub-stage", () => {
    const entry: DevLayoutEntry = {
      ...entryOf("monitor-c3"),
      screenSurface: { width: 320, height: 240 },
    };
    render(() => <LayoutProof entry={entry} onEvent={vi.fn()} />);
    expect(screen.getByTestId("sub-stage").style.width).toBe("320px");
    expect(screen.getByTestId("sub-stage").style.height).toBe("240px");
  });
});
