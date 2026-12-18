import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { createTasksPanelState } from "./tasks-panel-state.js";

describe("MX-95 the state of the panel Tasks", () => {
  it("MX-95 is closed at first, opens with show and closes with hide", () => {
    const state = createRoot(() => createTasksPanelState());
    expect(state.open()).toBe(false);
    state.show();
    expect(state.open()).toBe(true);
    state.hide();
    expect(state.open()).toBe(false);
  });
});
