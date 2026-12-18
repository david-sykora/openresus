import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import {
  KEY_FUNCTIONS,
  NO_OUTCOME,
  routeDetent,
  routeKeyPress,
  routeKnobPress,
} from "./input-pipeline.js";
import {
  ALL_NOTICE_SOFT_KEYS,
  FOUR_TARGETS,
  NOTICE_SOFT_KEY,
  BLANK_SLOTS,
  fieldTarget,
  noticeTarget,
  viewOf,
} from "./input.test-support.js";

import type { HardKeyId } from "../machine/events.js";
import type { KeyFunctions } from "./input-pipeline.js";

/** The ten keys with a function of their own. */
const HARD_KEYS: readonly HardKeyId[] = [
  "lead",
  "gain",
  "nibp",
  "alarmPause",
  "event",
  "menu",
  "energyDown",
  "energyUp",
  "charge",
  "shock",
];

/** Every hard key has an effect: as on the running device. */
const EVERY_KEY_ACTS: KeyFunctions = {
  lead: () => true,
  gain: () => true,
  nibp: () => true,
  alarmPause: () => true,
  event: () => true,
  menu: () => true,
  energyDown: () => true,
  energyUp: () => true,
  charge: () => true,
  shock: () => true,
};

describe("MonitorD3 input pipeline: keys", () => {
  it("D3-CTL-030 D3-CTL-031 D3-CTL-032 D3-CTL-033 D3-CTL-040 D3-CTL-041 D3-CTL-042 an active hard key raises its named event and, with no function yet, has no effect and plays no tone", () => {
    const outcome = routeKeyPress(viewOf({ mode: "manual" }), "charge");
    expect(outcome).toEqual({
      effect: false,
      tone: false,
      assign: {},
      raise: [{ type: "key.charge" }],
    });
    for (const key of HARD_KEYS.filter(
      (id) => !["lead", "gain", "nibp", "alarmPause", "menu", "event"].includes(id),
    )) {
      expect(entryOf(KEY_FUNCTIONS, key)(viewOf({ mode: "manual" })), key).toBe(false);
    }
  });

  it("D3-CTL-033 D3-ALM-142 the key alarmPause has an effect and plays the key tone once the lamp test is over, not before, and is inactive in AED mode", () => {
    const running = viewOf({
      mode: "monitor",
      view: { ...viewOf().view, alarmsRunning: true },
    });
    expect(routeKeyPress(running, "alarmPause")).toEqual({
      effect: true,
      tone: true,
      assign: {},
      raise: [{ type: "key.alarmPause" }],
    });
    const lampTest = viewOf({ mode: "monitor", view: { ...viewOf().view, alarmsRunning: false } });
    expect(routeKeyPress(lampTest, "alarmPause")).toMatchObject({ effect: false, tone: false });
    expect(routeKeyPress({ ...running, mode: "aed" }, "alarmPause")).toBe(NO_OUTCOME);
  });

  it("D3-CTL-032 the key nibp has an effect and plays the key tone in Monitor, Manual Defib and Pacer, and is inactive in AED", () => {
    for (const mode of ["monitor", "manual", "pacer"] as const) {
      expect(routeKeyPress(viewOf({ mode }), "nibp"), mode).toEqual({
        effect: true,
        tone: true,
        assign: {},
        raise: [{ type: "key.nibp" }],
      });
    }
    expect(routeKeyPress(viewOf({ mode: "aed" }), "nibp")).toEqual(NO_OUTCOME);
  });

  it("D3-CTL-030 D3-CTL-031 the keys lead and gain have an effect and play the key tone wherever the matrix lets them act; lead is inactive in AED, gain is not", () => {
    for (const mode of ["monitor", "manual", "pacer"] as const) {
      expect(routeKeyPress(viewOf({ mode }), "lead"), mode).toEqual({
        effect: true,
        tone: true,
        assign: {},
        raise: [{ type: "key.lead" }],
      });
    }
    expect(routeKeyPress(viewOf({ mode: "aed" }), "lead")).toBe(NO_OUTCOME);
    expect(routeKeyPress(viewOf({ mode: "aed" }), "gain")).toEqual({
      effect: true,
      tone: true,
      assign: {},
      raise: [{ type: "key.gain" }],
    });
  });

  it("D3-CTL-034 D3-CTL-035 the keys menu and event have an effect and play the key tone wherever the matrix lets them act", () => {
    for (const key of ["menu", "event"] as const) {
      expect(routeKeyPress(viewOf({ mode: "monitor" }), key), key).toEqual({
        effect: true,
        tone: true,
        assign: {},
        raise: [{ type: `key.${key}` }],
      });
    }
    expect(routeKeyPress(viewOf({ mode: "aed" }), "menu")).toBe(NO_OUTCOME);
    expect(routeKeyPress(viewOf({ mode: "aed" }), "event").effect).toBe(true);
  });

  it("D3-CTL-025 a hard key with an effect plays the key tone once", () => {
    for (const key of ["lead", "gain", "nibp", "alarmPause", "event", "menu"] as const) {
      const outcome = routeKeyPress(viewOf({ mode: "monitor" }), key, EVERY_KEY_ACTS);
      expect(outcome, key).toMatchObject({ effect: true, tone: true });
    }
    expect(routeKeyPress(viewOf({ mode: "manual" }), "charge", EVERY_KEY_ACTS)).toMatchObject({
      effect: true,
      tone: true,
    });
  });

  it("D3-CTL-026 the Shock key plays no key tone even when it has an effect, in Manual Defib and in AED mode", () => {
    for (const mode of ["manual", "aed"] as const) {
      expect(routeKeyPress(viewOf({ mode }), "shock", EVERY_KEY_ACTS)).toEqual({
        effect: true,
        tone: false,
        assign: {},
        raise: [{ type: "key.shock" }],
      });
    }
  });

  it("D3-CTL-023 an inactive key does nothing at all, even where its function would have an effect", () => {
    expect(routeKeyPress(viewOf({ mode: "aed" }), "lead", EVERY_KEY_ACTS)).toBe(NO_OUTCOME);
    expect(routeKeyPress(viewOf({ mode: "monitor" }), "shock", EVERY_KEY_ACTS)).toBe(NO_OUTCOME);
    expect(routeKeyPress(viewOf({ mode: "pacer" }), "charge", EVERY_KEY_ACTS)).toBe(NO_OUTCOME);
  });

  it("D3-CTL-022 a soft key runs the function of the label in its slot, with a key tone", () => {
    const view = viewOf({ mode: "monitor", softKeys: ALL_NOTICE_SOFT_KEYS });
    for (const key of ["soft1", "soft2", "soft3"] as const) {
      expect(routeKeyPress(view, key), key).toEqual({
        effect: true,
        tone: true,
        assign: {},
        raise: [{ type: "notice.show" }],
      });
    }
  });

  it("D3-CTL-022 each soft key reads its own slot: a blank slot is inactive while its neighbours act", () => {
    const view = viewOf({ softKeys: [NOTICE_SOFT_KEY, { labelKey: undefined }, NOTICE_SOFT_KEY] });
    expect(routeKeyPress(view, "soft1").effect).toBe(true);
    expect(routeKeyPress(view, "soft2")).toBe(NO_OUTCOME);
    expect(routeKeyPress(view, "soft3").effect).toBe(true);
    expect(routeKeyPress(viewOf({ softKeys: BLANK_SLOTS }), "soft1")).toBe(NO_OUTCOME);
  });
});

describe("MonitorD3 input pipeline: navigation knob", () => {
  it("D3-CTL-053 a detent moves the focus and has an effect; the tone and the focus are in the outcome", () => {
    const view = viewOf({ targets: FOUR_TARGETS, focus: "a" });
    expect(routeDetent(view, 1)).toEqual({
      effect: true,
      tone: true,
      assign: { focus: "b" },
      raise: [],
    });
    expect(routeDetent(view, -1).assign).toEqual({ focus: "d" });
  });

  it("D3-CTL-053 OQ-2407 a detent that moves nothing has no effect: no target, or the only enabled target focused", () => {
    expect(routeDetent(viewOf(), 1)).toBe(NO_OUTCOME);
    const one = viewOf({ targets: [noticeTarget("x")], focus: "x" });
    expect(routeDetent(one, 1)).toBe(NO_OUTCOME);
    expect(routeDetent(one, -1)).toBe(NO_OUTCOME);
  });

  it("D3-CTL-023 D3-CTL-053 the knob is inactive in no mode but does nothing without targets", () => {
    for (const mode of ["monitor", "manual", "aed", "pacer"] as const) {
      expect(routeDetent(viewOf({ mode, targets: FOUR_TARGETS }), 1).effect, mode).toBe(true);
    }
  });

  it("D3-CTL-054 a press on a focused target raises its event with a key tone, also when the event shows the notice", () => {
    const outcome = routeKnobPress(viewOf({ targets: FOUR_TARGETS, focus: "b" }));
    expect(outcome).toEqual({
      effect: true,
      tone: true,
      assign: {},
      raise: [{ type: "notice.show" }],
    });
  });

  it("D3-CTL-054 a press without a focus, on a disabled target or on a target that is gone does nothing", () => {
    expect(routeKnobPress(viewOf({ targets: FOUR_TARGETS }))).toBe(NO_OUTCOME);
    expect(routeKnobPress(viewOf({ targets: FOUR_TARGETS, focus: "c" }))).toBe(NO_OUTCOME);
    expect(routeKnobPress(viewOf({ targets: FOUR_TARGETS, focus: "gone" }))).toBe(NO_OUTCOME);
  });

  it("D3-CTL-054 a press on a focused editable field enters edit, raises nothing and plays the key tone", () => {
    const outcome = routeKnobPress(viewOf({ targets: FOUR_TARGETS, focus: "d" }));
    expect(outcome).toEqual({
      effect: true,
      tone: true,
      assign: { edit: { targetId: "d", index: 0 } },
      raise: [],
    });
  });

  it("D3-CTL-054 D3-CTL-056 D3-CTL-057 in edit each detent steps the value, stops at the ends and plays a tone only when the value changes", () => {
    const field = [fieldTarget("level", [1, 2, 3], 2)];
    const at = (index: number): ReturnType<typeof viewOf> =>
      viewOf({ targets: field, focus: "level", edit: { targetId: "level", index } });
    expect(routeDetent(at(1), 1).assign).toEqual({ edit: { targetId: "level", index: 2 } });
    expect(routeDetent(at(1), -1).assign).toEqual({ edit: { targetId: "level", index: 0 } });
    expect(routeDetent(at(2), 1)).toBe(NO_OUTCOME);
    expect(routeDetent(at(0), -1)).toBe(NO_OUTCOME);
    expect(routeDetent(at(1), 1).tone).toBe(true);
  });

  it("D3-CTL-054 in edit the knob does not move the focus: the detent works on the value", () => {
    const view = viewOf({
      targets: FOUR_TARGETS,
      focus: "d",
      edit: { targetId: "d", index: 0 },
    });
    expect(routeDetent(view, 1).assign).toEqual({ edit: { targetId: "d", index: 1 } });
  });

  it("D3-CTL-054 a press in edit applies the value at the position through the apply event and leaves edit", () => {
    const view = viewOf({
      targets: FOUR_TARGETS,
      focus: "d",
      edit: { targetId: "d", index: 1 },
    });
    expect(routeKnobPress(view)).toEqual({
      effect: true,
      tone: true,
      assign: { edit: undefined },
      raise: [{ type: "category.set", category: "pediatric" }],
    });
  });

  it("D3-CTL-054 an edit whose target is gone or disabled ends with no effect on a detent and on a press", () => {
    const gone = viewOf({ targets: [noticeTarget("x")], edit: { targetId: "d", index: 0 } });
    expect(routeDetent(gone, 1)).toEqual({ ...NO_OUTCOME, assign: { edit: undefined } });
    expect(routeKnobPress(gone)).toEqual({ ...NO_OUTCOME, assign: { edit: undefined } });
    const outside = viewOf({ targets: FOUR_TARGETS, edit: { targetId: "d", index: 9 } });
    expect(routeKnobPress(outside)).toEqual({ ...NO_OUTCOME, assign: { edit: undefined } });
  });
});
