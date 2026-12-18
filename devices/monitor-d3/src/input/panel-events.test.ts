import { describe, expect, it } from "vitest";

import { rotateEvents, stageKeyEvents } from "./panel-events.js";

describe("MonitorD3 knob events", () => {
  it("D3-CTL-050 D3-CTL-057 a turn of n detents is n events in the direction of the turn, none of them accelerated", () => {
    expect(rotateEvents(1)).toEqual([{ type: "navKnob.rotateCw" }]);
    expect(rotateEvents(-1)).toEqual([{ type: "navKnob.rotateCcw" }]);
    expect(rotateEvents(3)).toHaveLength(3);
    expect(rotateEvents(-2).map((event) => event.type)).toEqual([
      "navKnob.rotateCcw",
      "navKnob.rotateCcw",
    ]);
    expect(rotateEvents(0)).toEqual([]);
  });

  it("D3-CTL-052 Arrow Down and Right are one detent clockwise, Arrow Up and Left counter-clockwise, Enter and Space a press", () => {
    for (const key of ["ArrowDown", "ArrowRight"]) {
      expect(stageKeyEvents(key, true), key).toEqual([{ type: "navKnob.rotateCw" }]);
    }
    for (const key of ["ArrowUp", "ArrowLeft"]) {
      expect(stageKeyEvents(key, true), key).toEqual([{ type: "navKnob.rotateCcw" }]);
    }
    for (const key of ["Enter", " "]) {
      expect(stageKeyEvents(key, true), key).toEqual([{ type: "navKnob.press" }]);
    }
  });

  it("D3-CTL-052 any other key, and every key while a control inside the stage has the focus, gives no event", () => {
    expect(stageKeyEvents("a", true)).toEqual([]);
    expect(stageKeyEvents("Escape", true)).toEqual([]);
    for (const key of ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Enter", " "]) {
      expect(stageKeyEvents(key, false), key).toEqual([]);
    }
  });
});
