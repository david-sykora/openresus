import { describe, expect, it } from "vitest";

import { pressEvent, releaseEvent, rotateEvents, stageKeyEvents } from "./panel-events.js";

describe("events of the front panel", () => {
  it("C3-CTL-053 names the press and the release of a control", () => {
    expect(pressEvent("soft3")).toEqual({ type: "press.soft3" });
    expect(releaseEvent("alarm")).toEqual({ type: "release.alarm" });
  });

  it("C3-CTL-040 turns a rotation of n detents into n events of one detent", () => {
    expect(rotateEvents(3)).toEqual([
      { type: "dial.rotate", delta: 1 },
      { type: "dial.rotate", delta: 1 },
      { type: "dial.rotate", delta: 1 },
    ]);
    expect(rotateEvents(-2)).toEqual([
      { type: "dial.rotate", delta: -1 },
      { type: "dial.rotate", delta: -1 },
    ]);
    expect(rotateEvents(0)).toEqual([]);
  });

  it("C3-CTL-052 maps the arrow keys and Enter to the jog dial while the stage has focus", () => {
    expect(stageKeyEvents("ArrowDown", true)).toEqual([{ type: "dial.rotate", delta: 1 }]);
    expect(stageKeyEvents("ArrowUp", true)).toEqual([{ type: "dial.rotate", delta: -1 }]);
    expect(stageKeyEvents("Enter", true)).toEqual([{ type: "dial.press" }]);
  });

  it("C3-CTL-052 maps Escape to a Home short press and Backspace to Back, also from a control", () => {
    expect(stageKeyEvents("Escape", true)).toEqual([
      { type: "press.home" },
      { type: "release.home" },
    ]);
    expect(stageKeyEvents("Backspace", false)).toEqual([
      { type: "press.back" },
      { type: "release.back" },
    ]);
  });

  it("C3-CTL-052 leaves Enter and the arrows to a control that has the focus, and every other key alone", () => {
    expect(stageKeyEvents("Enter", false)).toEqual([]);
    expect(stageKeyEvents("ArrowDown", false)).toEqual([]);
    expect(stageKeyEvents("a", true)).toEqual([]);
  });
});
