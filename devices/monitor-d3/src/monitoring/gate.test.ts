import { describe, expect, it } from "vitest";

import { GATE_KEPT_MS, GATE_OFF, gateOnAt, withGate } from "./gate.js";

describe("MonitorD3 signal gate of the pleth and capnogram rows", () => {
  it("D3-SPO-005 D3-CO2-005 a row without history shows the flat line and an off state adds no entry", () => {
    expect(gateOnAt(GATE_OFF, 0)).toBe(false);
    expect(withGate(GATE_OFF, false, 5000)).toBe(GATE_OFF);
  });

  it("D3-SPO-004 D3-CO2-003 a change applies from its time on: the times before it keep the older state", () => {
    const on = withGate(GATE_OFF, true, 2000);
    expect(gateOnAt(on, 1999)).toBe(false);
    expect(gateOnAt(on, 2000)).toBe(true);
    const off = withGate(on, false, 9000);
    expect(gateOnAt(off, 8999)).toBe(true);
    expect(gateOnAt(off, 9000)).toBe(false);
  });

  it("D3-SPO-006 the same state again adds nothing: the history is the same object", () => {
    const on = withGate(GATE_OFF, true, 2000);
    expect(withGate(on, true, 3000)).toBe(on);
  });

  it("D3-CO2-010 entries older than the longest sweep are dropped, the one in force at the cut stays", () => {
    let gate = withGate(GATE_OFF, true, 0);
    gate = withGate(gate, false, 10_000);
    gate = withGate(gate, true, 20_000);
    gate = withGate(gate, false, GATE_KEPT_MS + 25_000);
    expect(gate.map((entry) => entry.atMs)).toEqual([20_000, GATE_KEPT_MS + 25_000]);
    expect(gateOnAt(gate, GATE_KEPT_MS + 24_999)).toBe(true);
  });
});
