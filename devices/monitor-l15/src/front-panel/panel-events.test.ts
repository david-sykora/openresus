import { describe, expect, it } from "vitest";

import { pressEvent, releaseEvent, rotateEvents } from "./panel-events.js";

describe("panel events", () => {
  it("L15-CTL-060 names the down and up events of a control", () => {
    expect(pressEvent("shock")).toEqual({ type: "press.shock" });
    expect(releaseEvent("twelveLead")).toEqual({ type: "release.twelveLead" });
  });

  it("L15-CTL-050 makes one event of one detent for each detent", () => {
    expect(rotateEvents(1)).toEqual([{ type: "dial.rotate", delta: 1 }]);
    expect(rotateEvents(-3)).toEqual([
      { type: "dial.rotate", delta: -1 },
      { type: "dial.rotate", delta: -1 },
      { type: "dial.rotate", delta: -1 },
    ]);
  });

  it("L15-CTL-050 makes no event for a turn of no detent", () => {
    expect(rotateEvents(0)).toEqual([]);
  });
});
