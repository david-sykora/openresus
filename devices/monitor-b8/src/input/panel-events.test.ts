import { describe, expect, it } from "vitest";

import { rotateEvents, stageKeyEvents } from "./panel-events.js";

describe("panel events", () => {
  it("B8-CTL-030 B8-CTL-038 gives one knob.rotate per detent, none accelerated, none for 0", () => {
    expect(rotateEvents(1)).toEqual([{ type: "knob.rotate", delta: 1 }]);
    expect(rotateEvents(-1)).toEqual([{ type: "knob.rotate", delta: -1 }]);
    expect(rotateEvents(3)).toEqual([
      { type: "knob.rotate", delta: 1 },
      { type: "knob.rotate", delta: 1 },
      { type: "knob.rotate", delta: 1 },
    ]);
    expect(rotateEvents(-2)).toHaveLength(2);
    expect(rotateEvents(0)).toEqual([]);
  });

  it("B8-CTL-032 on the focused stage Arrow Down and Right are +1, Arrow Up and Left -1, Enter and Space a knob press", () => {
    for (const key of ["ArrowDown", "ArrowRight"]) {
      expect(stageKeyEvents(key, true), key).toEqual([{ type: "knob.rotate", delta: 1 }]);
    }
    for (const key of ["ArrowUp", "ArrowLeft"]) {
      expect(stageKeyEvents(key, true), key).toEqual([{ type: "knob.rotate", delta: -1 }]);
    }
    for (const key of ["Enter", " "]) {
      expect(stageKeyEvents(key, true), key).toEqual([{ type: "knob.press" }]);
    }
  });

  it("B8-CTL-032 Escape is the Home key event, also when a control has the focus", () => {
    expect(stageKeyEvents("Escape", true)).toEqual([{ type: "key.home" }]);
    expect(stageKeyEvents("Escape", false)).toEqual([{ type: "key.home" }]);
  });

  it("B8-CTL-032 a control that has the focus handles the arrows and Enter itself, and other keys give nothing", () => {
    for (const key of ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Enter", " "]) {
      expect(stageKeyEvents(key, false), key).toEqual([]);
    }
    expect(stageKeyEvents("a", true)).toEqual([]);
    expect(stageKeyEvents("Tab", true)).toEqual([]);
  });
});
