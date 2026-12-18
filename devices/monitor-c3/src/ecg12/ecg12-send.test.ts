import { describe, expect, it } from "vitest";

import { topFor } from "./ecg12-destination.js";
import { inputAt, stateIn } from "./ecg12-fixtures.test-support.js";
import { FRESH_ECG12_SEND, isTransmissionRunning, stepEcg12Send } from "./ecg12-send.js";
import { stepEcg12 } from "./ecg12-step.js";

import type { Ecg12Destination } from "./ecg12-model.js";
import type { Ecg12SendState } from "./ecg12-send.js";
import type { Ecg12Input, Ecg12Event } from "./ecg12-step-types.js";

const SOFT = (slot: 1 | 2 | 3 | 4 | 5 | 6 | 7): Ecg12Event => ({ kind: "softkey", slot });
const ROTATE = (delta: 1 | -1): Ecg12Event => ({ kind: "jogRotate", delta });

function names(count: number): readonly Ecg12Destination[] {
  return Array.from({ length: count }, (_, index) => ({ name: `D${String(index)}`, kind: "fax" }));
}

function inputWith(count: number, patch: Partial<Ecg12Input> = {}): Ecg12Input {
  return { ...inputAt(0), destinations: names(count), ...patch };
}

describe("DG28 DG29 Send in the measured state (C3-TX-002, C3-TX-012)", () => {
  it("C3-TX-002 DG28 opens the destination dialog on the first row", () => {
    const step = stepEcg12(stateIn("measured"), SOFT(4), inputWith(3));
    expect(step.state.phase).toBe("destination.select");
    expect(step.state.destRow).toBe(0);
    expect(step.effects).toEqual([]);
  });

  it("C3-TX-005 DG28 opens on the default destination", () => {
    const step = stepEcg12(
      stateIn("measured"),
      SOFT(4),
      inputWith(3, { defaultDestination: "D2" }),
    );
    expect(step.state.destRow).toBe(2);
  });

  it("C3-TX-005 a default destination that is not in the list falls back to the first row", () => {
    const step = stepEcg12(stateIn("measured"), SOFT(4), inputWith(3, { defaultDestination: "X" }));
    expect(step.state.destRow).toBe(0);
  });

  it("C3-TX-012 DG29 no destination: the failure text, no dialog", () => {
    const state = stateIn("measured");
    expect(stepEcg12(state, SOFT(4), inputWith(0))).toEqual({
      state,
      effects: [{ kind: "sendFailure" }],
    });
  });

  it("C3-TX-012 DG29 a transmission runs: the failure text, no dialog", () => {
    const state = stateIn("measured");
    expect(stepEcg12(state, SOFT(4), inputWith(2, { transmissionRunning: true }))).toEqual({
      state,
      effects: [{ kind: "sendFailure" }],
    });
  });
});

describe("DG30 DG31 DG32 the destination dialog (C3-TX-003..C3-TX-006)", () => {
  it("C3-TX-006 DG30 a rotation wraps at both ends of a list of 50", () => {
    const input = inputWith(50);
    const first = stateIn("destination.select");
    expect(stepEcg12(first, ROTATE(-1), input).state.destRow).toBe(49);
    const last = stateIn("destination.select", { destRow: 49, destTop: 39 });
    expect(stepEcg12(last, ROTATE(1), input).state).toMatchObject({ destRow: 0, destTop: 0 });
  });

  it("C3-TX-004 DG30 the list scrolls only when the highlight leaves the 11 visible rows", () => {
    expect(topFor(10, 0, 20)).toBe(0);
    expect(topFor(11, 0, 20)).toBe(1);
    expect(topFor(19, 1, 20)).toBe(9);
    expect(topFor(5, 9, 20)).toBe(5);
    expect(topFor(0, 0, 3)).toBe(0);
    expect(topFor(2, 0, 3)).toBe(0);
  });

  it("C3-TX-006 DG30 with no destination a rotation does nothing", () => {
    const state = stateIn("destination.select");
    expect(stepEcg12(state, ROTATE(1), inputWith(0)).state).toBe(state);
  });

  it("C3-TX-006 DG31 a jog press and OK confirm the highlighted row and start the transmission", () => {
    const input = inputWith(3);
    const state = stateIn("destination.select", { destRow: 1 });
    for (const event of [{ kind: "jogPress" } as const, SOFT(6)]) {
      const step = stepEcg12(state, event, input);
      expect(step.state.phase).toBe("measured");
      expect(step.effects).toEqual([
        { kind: "sendStart", destination: { name: "D1", kind: "fax" } },
      ]);
    }
  });

  it("C3-TX-006 DG32 Cancel and Back close the dialog and start nothing; the other softkeys do nothing", () => {
    const input = inputWith(3);
    const state = stateIn("destination.select", { destRow: 1 });
    for (const event of [SOFT(5), { kind: "back" } as const]) {
      expect(stepEcg12(state, event, input)).toEqual({
        state: { ...state, phase: "measured", destRow: 0, destTop: 0 },
        effects: [],
      });
    }
    for (const slot of [1, 2, 3, 4, 7] as const) {
      expect(stepEcg12(state, SOFT(slot), input).state).toBe(state);
    }
  });

  it("DG22 DG23 DG27 the dialog is closed by Monitor, a mode key and the close event like the other states", () => {
    const state = stateIn("destination.select", { destRow: 2, destTop: 1 });
    for (const event of [{ kind: "close" }, { kind: "modeKey" }] as const) {
      expect(stepEcg12(state, event, inputWith(3)).state).toMatchObject({
        phase: "closed",
        destRow: 0,
        destTop: 0,
      });
    }
  });
});

describe("the region ecg12Send (DG33..DG37)", () => {
  const destination: Ecg12Destination = { name: "Site 1", kind: "email" };
  const connecting = stepEcg12Send(FRESH_ECG12_SEND, { kind: "start", destination });

  it("C3-TX-007 DG33 start: connecting with the 3 s timer and the flash", () => {
    expect(connecting.state).toEqual({ phase: "connecting", destination, flashOn: true });
    expect(connecting.effects).toContainEqual({
      kind: "timer",
      name: "ecg12Connect",
      delayMs: 3000,
    });
    expect(connecting.effects).toContainEqual({ kind: "timer", name: "ecg12Flash", delayMs: 500 });
    expect(isTransmissionRunning(connecting.state)).toBe(true);
  });

  it("C3-TX-007 DG34 the connect timer starts sending with the 5 s timer", () => {
    const step = stepEcg12Send(connecting.state, { kind: "timer", name: "ecg12Connect" });
    expect(step.state.phase).toBe("sending");
    expect(step.effects).toEqual([
      { kind: "timer", name: "ecg12Send", delayMs: 5000 },
      { kind: "timer", name: "ecg12Flash", delayMs: 500 },
    ]);
  });

  it("C3-TX-009 C3-TX-010 DG35 the send timer reports once, shows the message and starts the 10 s tick", () => {
    const sending: Ecg12SendState = { phase: "sending", destination, flashOn: false };
    const step = stepEcg12Send(sending, { kind: "timer", name: "ecg12Send" });
    expect(step.state).toEqual({ phase: "succeeded", destination, flashOn: true });
    expect(step.effects).toContainEqual({ kind: "report", site: "Site 1" });
    expect(step.effects).toContainEqual({ kind: "message" });
    expect(step.effects).toContainEqual({ kind: "timer", name: "ecg12Result", delayMs: 10_000 });
    expect(isTransmissionRunning(step.state)).toBe(false);
  });

  it("C3-TX-009 DG36 the result timer clears the symbol", () => {
    const succeeded: Ecg12SendState = { phase: "succeeded", destination, flashOn: true };
    expect(stepEcg12Send(succeeded, { kind: "timer", name: "ecg12Result" }).state).toEqual(
      FRESH_ECG12_SEND,
    );
  });

  it("C3-TX-007 a timer that does not belong to the phase is ignored", () => {
    for (const name of ["ecg12Connect", "ecg12Send", "ecg12Result", "ecg12Flash"] as const) {
      expect(stepEcg12Send(FRESH_ECG12_SEND, { kind: "timer", name })).toEqual({
        state: FRESH_ECG12_SEND,
        effects: [],
      });
    }
    const sending: Ecg12SendState = { phase: "sending", destination, flashOn: true };
    expect(stepEcg12Send(sending, { kind: "timer", name: "ecg12Connect" }).effects).toEqual([]);
    expect(stepEcg12Send(sending, { kind: "timer", name: "ecg12Result" }).effects).toEqual([]);
  });

  it("C3-TX-008 the flash toggles while running and keeps going", () => {
    const step = stepEcg12Send(connecting.state, { kind: "timer", name: "ecg12Flash" });
    expect(step.state.flashOn).toBe(false);
    expect(step.effects).toEqual([{ kind: "timer", name: "ecg12Flash", delayMs: 500 }]);
  });
});
