import { describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import { FRONT_CONTROLS } from "../front-panel/controls.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { LINE_ITEMS, LINE_KEYS, TECHNICAL_KEYS } from "../messages/message-keys.js";
import { contextRowsOf } from "../monitoring/context-menus.js";
import { aedRig, analysisRig, readyRig } from "./aed-rig.test-support.js";
import {
  BOOT_MS,
  click,
  dialPress,
  hold,
  inState,
  press,
  profileWith,
  release,
  rotate,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { KEY_NAMES } from "./keys.js";
import { chargeToReady, idleRig } from "./manual-rig.test-support.js";
import { menuViewOf } from "./menu-view.js";
import { monitoringRig } from "./monitoring-rig.test-support.js";
import { openedRig, pressStart } from "./nibp-rig.test-support.js";
import { NOTICE, lineItems, noticeActive, projectionOf } from "./notice-rig.test-support.js";
import {
  PACER_PATIENT,
  changePatient,
  pacerModeRig,
  pacerRig,
  runningRig,
} from "./pacer-rig.test-support.js";
import { messageLineOf } from "./selectors/message-line.js";
import { paletteOf } from "./selectors/palette.js";

import type { Harness } from "./harness.test-support.js";
import type { KeyName } from "./keys.js";

/** The hold time of the keys with a held function and the life of the notice (C3-CTL-054, C3-OPT-019). */
const HOLD_MS = 3000;
const NOTICE_MS = 3000;

/** A state of the device in which the entry points of 11 apply (the columns of the control matrix). */
interface Scene {
  readonly name: string;
  /** The requirements of the column (the first one for every state). */
  readonly ids: string;
  readonly make: () => Harness;
}

function monitoringWithPacer(): Harness {
  const harness = runningRig();
  click(harness, "monitor");
  return harness;
}

const SCENES: readonly Scene[] = [
  { name: "MON monitoring mode", ids: "C3-CTL-033", make: (): Harness => monitoringRig() },
  {
    name: "MON with a field highlighted",
    ids: "C3-CTL-033",
    make: (): Harness => {
      const harness = monitoringRig();
      rotate(harness, 1);
      return harness;
    },
  },
  {
    name: "MENU the main menu",
    ids: "C3-CTL-033",
    make: (): Harness => {
      const harness = monitoringRig();
      dialPress(harness);
      return harness;
    },
  },
  {
    name: "MENU a submenu",
    ids: "C3-CTL-033",
    make: (): Harness => {
      const harness = monitoringRig();
      dialPress(harness);
      rotate(harness, 1, 3);
      dialPress(harness);
      return harness;
    },
  },
  {
    name: "CTX a context menu",
    ids: "C3-CTL-033",
    make: (): Harness => {
      const harness = monitoringRig();
      rotate(harness, 1);
      dialPress(harness);
      return harness;
    },
  },
  { name: "NIBP the user interface", ids: "C3-CTL-033", make: (): Harness => openedRig() },
  {
    name: "NIBP a measurement running",
    ids: "C3-CTL-033",
    make: (): Harness => {
      const harness = openedRig();
      pressStart(harness);
      harness.clock.advanceBy(4000);
      return harness;
    },
  },
  { name: "MON with the pacer running", ids: "C3-CTL-033", make: monitoringWithPacer },
  { name: "AED pressAnalyse", ids: "C3-AED-088", make: (): Harness => aedRig() },
  {
    name: "AED analysing",
    ids: "C3-AED-088",
    make: (): Harness => {
      const harness = analysisRig();
      harness.clock.advanceBy(3000);
      return harness;
    },
  },
  { name: "AED Deliver shock", ids: "C3-AED-088", make: (): Harness => readyRig() },
  {
    name: "MAN idle",
    ids: "C3-MAN-057",
    make: (): Harness => {
      const harness = idleRig();
      // Any input removes the reminder of the entry before its own action (MA26, C3-MAN-048): remove it first.
      click(harness, "back");
      return harness;
    },
  },
  {
    name: "MAN charging",
    ids: "C3-MAN-057",
    make: (): Harness => {
      const harness = idleRig();
      click(harness, "charge");
      harness.clock.advanceBy(1500);
      return harness;
    },
  },
  {
    name: "MAN ready",
    ids: "C3-MAN-057",
    make: (): Harness => {
      const harness = idleRig();
      chargeToReady(harness);
      return harness;
    },
  },
  { name: "PAC idle", ids: "C3-PAC-094", make: (): Harness => pacerModeRig() },
  { name: "PAC running", ids: "C3-PAC-094", make: (): Harness => runningRig() },
  {
    name: "PAC paused",
    ids: "C3-PAC-094",
    make: (): Harness => {
      const harness = runningRig();
      click(harness, "soft6");
      click(harness, "soft3");
      return harness;
    },
  },
  {
    name: "PAC selecting the intensity",
    ids: "C3-PAC-094",
    make: (): Harness => {
      const harness = pacerModeRig();
      click(harness, "soft3");
      return harness;
    },
  },
];

/** The entry points of the keys: Event, Alarm and Browser short and held, and Home held. */
interface KeyTrigger {
  readonly name: string;
  readonly ids: string;
  readonly run: (harness: Harness) => void;
  /** The time the trigger takes; the control passes the same time without a key. */
  readonly takesMs: number;
}

function shortPress(key: KeyName): (harness: Harness) => void {
  return (harness) => {
    click(harness, key);
  };
}

function heldPress(key: KeyName): (harness: Harness) => void {
  return (harness) => {
    hold(harness, key, HOLD_MS);
  };
}

const KEY_TRIGGERS: readonly KeyTrigger[] = [
  { name: "Event short", ids: "C3-OPT-002 C3-CTL-027 NI01", run: shortPress("event"), takesMs: 0 },
  {
    name: "Event held",
    ids: "C3-OPT-003 C3-CTL-028 NI02",
    run: heldPress("event"),
    takesMs: HOLD_MS,
  },
  {
    name: "Alarm short",
    ids: "C3-OPT-004 C3-CTL-025 C3-ALM-006 NI03",
    run: shortPress("alarm"),
    takesMs: 0,
  },
  {
    name: "Alarm held",
    ids: "C3-OPT-005 C3-CTL-026 C3-ALM-006 NI04",
    run: heldPress("alarm"),
    takesMs: HOLD_MS,
  },
  {
    name: "Browser short",
    ids: "C3-OPT-006 C3-CTL-020 NI05",
    run: shortPress("browser"),
    takesMs: 0,
  },
  {
    name: "Browser held",
    ids: "C3-OPT-007 C3-CTL-021 NI06",
    run: heldPress("browser"),
    takesMs: HOLD_MS,
  },
  {
    name: "Home held",
    ids: "C3-OPT-009 C3-CTL-024 NI07",
    run: heldPress("home"),
    takesMs: HOLD_MS,
  },
];

describe("C3-OPT-001 C3-CTL-033 the keys show the notice in every state where file 11 allows it", () => {
  describe.each(SCENES)("$ids $name", (scene) => {
    it.each(KEY_TRIGGERS)(
      "$ids C3-OPT-016 C3-OPT-017 $name shows the notice and changes nothing else: no device action, no tone, no other state",
      (trigger) => {
        const harness = scene.make();
        const control = scene.make();
        harness.actions.length = 0;
        control.actions.length = 0;
        trigger.run(harness);
        control.clock.advanceBy(trigger.takesMs);
        expect(noticeActive(harness)).toBe(true);
        expect(noticeActive(control)).toBe(false);
        expect(projectionOf(harness)).toEqual(projectionOf(control));
      },
    );
  });
});

describe("C3-OPT-001 C3-MSG-002 the look and the life of the notice", () => {
  it("C3-OPT-001 C3-MSG-016 the notice is the information item notImplemented of 3.0 s with the text Not Implemented; no item confirms a marked event", () => {
    expect(LINE_ITEMS.notImplemented).toMatchObject({
      class: "info",
      style: "information",
      durationMs: 3000,
    });
    expect(catalogueText("en", LINE_ITEMS.notImplemented.textKey)).toBe("Not Implemented");
    expect(Object.keys(LINE_ITEMS).filter((key) => /event/iu.test(key))).toEqual([]);
    const harness = monitoringRig();
    click(harness, "event");
    expect(messageLineOf(snapshotOf(harness))?.item).toMatchObject({
      textKey: "device.monitorC3.msg.notImplemented",
      style: "information",
    });
    expect(lineItems(harness)).toEqual([NOTICE]);
    harness.clock.advanceBy(HOLD_MS * 4);
    expect(lineItems(harness)).toEqual([]);
  });

  it("C3-MSG-016 C3-OPT-002 the Event key marks no event: no eventMarked action, no log entry, no text Event recorded, in the short and the held press", () => {
    const harness = monitoringRig();
    harness.actions.length = 0;
    harness.logs.length = 0;
    click(harness, "event");
    hold(harness, "event", HOLD_MS);
    expect(harness.actions).toEqual([]);
    expect(harness.logs).toEqual([]);
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
  });

  it("C3-OPT-001 C3-OPT-019 stays 3.0 s from its trigger: shown at 2999 ms, gone at 3000 ms", () => {
    const harness = monitoringRig();
    click(harness, "event");
    harness.clock.advanceBy(NOTICE_MS - 1);
    expect(noticeActive(harness)).toBe(true);
    expect(messageLineOf(snapshotOf(harness))).toBeDefined();
    harness.clock.advanceBy(1);
    expect(noticeActive(harness)).toBe(false);
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
  });

  it("C3-OPT-018 NI33 a new trigger restarts the 3.0 s from the new trigger; there is never more than one notice", () => {
    const harness = monitoringRig();
    click(harness, "event");
    harness.clock.advanceBy(2000);
    click(harness, "alarm");
    harness.clock.advanceBy(2999);
    expect(lineItems(harness)).toEqual([NOTICE]);
    harness.clock.advanceBy(1);
    expect(lineItems(harness)).toEqual([]);
  });

  it("C3-CTL-033 C3-OPT-003 the held action shows it once: at the threshold, and the release does not restart it", () => {
    const harness = monitoringRig();
    press(harness, "event");
    harness.clock.advanceBy(HOLD_MS);
    expect(noticeActive(harness)).toBe(true);
    harness.clock.advanceBy(500);
    release(harness, "event");
    harness.clock.advanceBy(NOTICE_MS - 500 - 1);
    expect(noticeActive(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(noticeActive(harness)).toBe(false);
  });

  it("C3-CTL-033 C3-OPT-002 a short press shows it at the release, not at the press, and a held key shows nothing before 3 s", () => {
    const harness = monitoringRig();
    press(harness, "browser");
    expect(noticeActive(harness)).toBe(false);
    harness.clock.advanceBy(HOLD_MS - 1);
    expect(noticeActive(harness)).toBe(false);
    release(harness, "browser");
    expect(noticeActive(harness)).toBe(true);
    harness.clock.advanceBy(NOTICE_MS);
    expect(noticeActive(harness)).toBe(false);
  });
});

describe("C3-OPT-017 NI16 the notice is non-modal", () => {
  it("C3-OPT-017 NI16 every input made while the notice is shown acts as without it: Charge, a detent and Back", () => {
    const harness = idleRig();
    click(harness, "event");
    click(harness, "charge");
    expect(snapshotOf(harness).context.therapy.phase).toBe("charging");
    expect(noticeActive(harness)).toBe(true);
    rotate(harness, 1);
    click(harness, "back");
    expect(noticeActive(harness)).toBe(true);
    harness.clock.advanceBy(NOTICE_MS - 1);
    expect(noticeActive(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(noticeActive(harness)).toBe(false);
  });

  it("C3-OPT-017 the underlying state runs on: the analysis and the charge go on under the notice and end at their own time", () => {
    const harness = analysisRig();
    click(harness, "alarm");
    harness.clock.advanceBy(NOTICE_MS - 1);
    expect(noticeActive(harness)).toBe(true);
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).context.therapy.aed?.phase).toBe("deliverShock");
  });

  it("C3-OPT-019 OQ-762 a key release, the hold timer of another key and a patient event do not end it", () => {
    const harness = pacerRig();
    click(harness, "event");
    press(harness, "monitor");
    release(harness, "monitor");
    changePatient(harness, PACER_PATIENT);
    expect(noticeActive(harness)).toBe(true);
  });
});

describe("C3-OPT-011 C3-OPT-021 C3-OPT-023 the softkeys of monitoring mode", () => {
  const SOFTKEYS = [
    { label: "Views", key: "soft2", ids: "C3-OPT-023 NI11 C3-SCR-077 C3-SET-034" },
    { label: "Trend", key: "soft3", ids: "C3-OPT-011 NI08" },
    { label: "LT-ECG", key: "soft4", ids: "C3-OPT-021 NI09" },
  ] as const;
  const MONITORING_SCENES = SCENES.filter((scene) =>
    ["MON", "MENU", "CTX"].includes(scene.name.split(" ")[0] ?? ""),
  );

  describe.each(MONITORING_SCENES)("$name", (scene) => {
    it.each(SOFTKEYS)(
      "$ids C3-OPT-037 the softkey $label shows the notice after closing the menus, runs nothing else and opens no softkey menu",
      ({ key }) => {
        const harness = scene.make();
        const control = scene.make();
        harness.actions.length = 0;
        control.actions.length = 0;
        click(harness, key);
        expect(noticeActive(harness)).toBe(true);
        expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
        expect(snapshotOf(harness).context.ui.list).toBeUndefined();
        expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
        expect(projectionOf(harness, false)).toEqual(projectionOf(control, false));
      },
    );
  });

  it.each(SOFTKEYS)(
    "$ids C3-PAC-072 the softkey $label shows the notice also while the pacer is active and the pacer goes on",
    ({ key }) => {
      const harness = monitoringWithPacer();
      const before = snapshotOf(harness).context.pacer;
      click(harness, key);
      expect(noticeActive(harness)).toBe(true);
      expect(snapshotOf(harness).context.pacer).toBe(before);
      expect(
        harness.actions.filter((action) => action.type === "pacingChanged").at(-1),
      ).toMatchObject({
        on: true,
      });
    },
  );

  describe.each(MONITORING_SCENES.filter((scene) => !scene.name.includes("pacer")))(
    "$name",
    (scene) => {
      it("C3-L12-004 NI10 C3-OPT-022 C3-OPT-037 the softkey D-ECG opens the preview, closes the menus and shows no notice", () => {
        const harness = scene.make();
        click(harness, "soft5");
        expect(noticeActive(harness)).toBe(false);
        expect(snapshotOf(harness).context.ecg12.phase).toBe("preview.filling");
        expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
        expect(snapshotOf(harness).context.ui.list).toBeUndefined();
        expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
      });
    },
  );

  it("C3-L12-006 NI10 C3-PAC-072 the softkey D-ECG shows the refusal and no notice while the pacer is active, and the pacer goes on", () => {
    const harness = monitoringWithPacer();
    const before = snapshotOf(harness).context.pacer;
    click(harness, "soft5");
    expect(noticeActive(harness)).toBe(false);
    expect(snapshotOf(harness).context.ecg12.phase).toBe("closed");
    expect(snapshotOf(harness).context.pacer).toBe(before);
    expect(
      harness.actions.filter((action) => action.type === "pacingChanged").at(-1),
    ).toMatchObject({
      on: true,
    });
  });

  it("C3-OPT-023 C3-SCR-077 C3-SET-034 the Views softkey keeps the fixed factory view", () => {
    const harness = monitoringRig();
    const before = snapshotOf(harness).context.monitoring;
    click(harness, "soft2");
    expect(snapshotOf(harness).context.monitoring).toBe(before);
  });

  it("C3-OPT-011 UI29 a softkey of the notice does not close an open softkey menu of another softkey", () => {
    const harness = monitoringRig();
    click(harness, "soft1");
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
    click(harness, "soft3");
    expect(noticeActive(harness)).toBe(true);
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
  });

  it("C3-OPT-011 the empty and the in-scope softkeys show no notice: QRS/PT, NIBP and the empty position 7", () => {
    for (const key of ["soft1", "soft6", "soft7"] as const) {
      const harness = monitoringRig();
      click(harness, key);
      expect(noticeActive(harness)).toBe(false);
    }
  });

  it("C3-OPT-011 the labels of the softkeys are those of monitoring mode only: the same softkeys in AED, manual and pacer mode show no notice", () => {
    for (const make of [aedRig, idleRig, pacerModeRig]) {
      const harness = make();
      for (const key of ["soft2", "soft3", "soft4", "soft5"] as const) {
        const before = noticeActive(harness);
        click(harness, key);
        expect(noticeActive(harness)).toBe(before);
        if (key === "soft2" && inState(harness, { on: { mode: "manual" } })) {
          click(harness, "back");
        }
      }
    }
  });
});

describe("C3-OPT-012 C3-AED-069 C3-MAN-050 C3-SET-095 the Connect softkey", () => {
  const CONNECT_SCENES = SCENES.filter((scene) =>
    ["AED", "MAN"].includes(scene.name.split(" ")[0] ?? ""),
  );

  it.each(CONNECT_SCENES)(
    "C3-OPT-012 NI12 AE41 MA30 Connect shows the notice in $name and charge, analysis and timers are unchanged",
    (scene) => {
      const harness = scene.make();
      const control = scene.make();
      harness.actions.length = 0;
      control.actions.length = 0;
      click(harness, "soft6");
      expect(noticeActive(harness)).toBe(true);
      expect(projectionOf(harness)).toEqual(projectionOf(control));
    },
  );

  it("C3-OPT-012 the softkey 6 shows no notice where it is not Connect: monitoring mode (NIBP) and the pacer", () => {
    const harness = pacerModeRig();
    click(harness, "soft6");
    expect(noticeActive(harness)).toBe(false);
  });
});

describe("C3-OPT-016 NI14 where the entry points have no effect", () => {
  /** The trigger shows no notice and leaves everything as the same time without it does. */
  function noEffect(make: () => Harness, run: (target: Harness) => void, takesMs: number): Harness {
    const harness = make();
    const control = make();
    harness.actions.length = 0;
    control.actions.length = 0;
    run(harness);
    control.clock.advanceBy(takesMs);
    expect(noticeActive(harness)).toBe(false);
    expect(projectionOf(harness)).toEqual(projectionOf(control));
    return harness;
  }

  it("C3-OPT-016 NI14 PW12 during the start-up sequence the keys have no effect: no notice and the sequence continues", () => {
    for (const trigger of KEY_TRIGGERS) {
      const harness = startMachine({ hooks: DEVICE_AREA_HOOKS });
      click(harness, "on");
      harness.clock.advanceBy(10_000);
      trigger.run(harness);
      expect(lineItems(harness)).toEqual([]);
      harness.clock.advanceBy(BOOT_MS);
      expect(inState(harness, { on: { mode: "monitoring" } })).toBe(true);
      expect(lineItems(harness)).toEqual([]);
    }
  });

  it("C3-OPT-016 NI14 PW23 during the shutdown image the keys have no effect: no notice", () => {
    for (const trigger of KEY_TRIGGERS) {
      const harness = monitoringRig();
      click(harness, "on");
      click(harness, "soft4");
      expect(inState(harness, "shuttingDown")).toBe(true);
      trigger.run(harness);
      expect(lineItems(harness)).toEqual([]);
      expect(inState(harness, "shuttingDown")).toBe(true);
    }
  });

  describe.each([
    [
      "Switch pacer to FIX mode? (lead II lost)",
      (): Harness => {
        const harness = monitoringWithPacer();
        changePatient(harness, {
          attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
        });
        return harness;
      },
    ],
    [
      "Pause pacing?",
      (): Harness => {
        const harness = runningRig();
        click(harness, "soft6");
        return harness;
      },
    ],
    [
      "Switch off pacer?",
      (): Harness => {
        const harness = runningRig();
        click(harness, "soft7");
        return harness;
      },
    ],
  ])("during %s", (_name, make) => {
    it.each(KEY_TRIGGERS)(
      "C3-OPT-016 C3-PAC-094 NI14 $name shows no notice and the prompt stays",
      (trigger) => {
        const harness = noEffect(make, trigger.run, trigger.takesMs);
        const prompt = make();
        expect(snapshotOf(harness).context.pacer.prompt).toEqual(
          snapshotOf(prompt).context.pacer.prompt,
        );
        expect(snapshotOf(harness).context.pacer.therapy).toBe(
          snapshotOf(prompt).context.pacer.therapy,
        );
      },
    );

    it("C3-OPT-016 C3-PAC-094 C3-PAC-072 the position of D-ECG belongs to the prompt then: its softkey answers the prompt and shows no notice", () => {
      const harness = make();
      click(harness, "soft5");
      expect(noticeActive(harness)).toBe(false);
    });
  });

  it.each(KEY_TRIGGERS)(
    "C3-OPT-016 C3-PAC-094 NI14 $name shows no notice during the electrode placement picture",
    (trigger) => {
      const harness = noEffect(
        () => {
          const target = pacerRig();
          click(target, "pacer");
          return target;
        },
        trigger.run,
        trigger.takesMs,
      );
      expect(snapshotOf(harness).context.pacer.panel).toBe("placement");
    },
  );

  it("C3-PAC-094 C3-PAC-083 the hold timer of Home runs under a pacer prompt and is blocked: no notice at the threshold, and the later release closes nothing", () => {
    const harness = runningRig();
    click(harness, "soft6");
    press(harness, "home");
    harness.clock.advanceBy(HOLD_MS);
    expect(noticeActive(harness)).toBe(false);
    release(harness, "home");
    expect(snapshotOf(harness).context.pacer.prompt?.kind).toBe("pause");
  });
});

describe("C3-OPT-016 NI19 the power-off prompts and the code entry", () => {
  it.each(["event", "alarm", "browser"] as const)(
    "C3-OPT-016 NI19 OQ-763 C3-PWR-029 a %s press under Power off? removes the prompt as Cancel, then the notice shows",
    (key) => {
      const harness = monitoringRig();
      click(harness, "on");
      expect(lineItems(harness)).toEqual(["powerOff"]);
      click(harness, key);
      expect(lineItems(harness)).toEqual([NOTICE]);
      expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    },
  );

  it.each(["event", "alarm", "browser"] as const)(
    "C3-OPT-016 NI19 a %s press under Switch off pacer? - Power off? removes the prompt, then the notice shows",
    (key) => {
      const harness = monitoringWithPacer();
      click(harness, "on");
      expect(lineItems(harness)).toEqual(["switchOffPacerPowerOff"]);
      click(harness, key);
      expect(lineItems(harness)).toEqual([NOTICE]);
    },
  );

  it("C3-OPT-016 NI19 C3-PWR-029 Home under Power off? removes the prompt and has no further effect, held or short", () => {
    const harness = monitoringRig();
    click(harness, "on");
    click(harness, "home");
    expect(lineItems(harness)).toEqual([]);
    click(harness, "on");
    hold(harness, "home", HOLD_MS);
    expect(lineItems(harness)).toEqual([]);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
  });

  it.each(["event", "alarm", "browser"] as const)(
    "C3-OPT-016 NI19 C3-PWR-088 a %s press under the code entry closes it, then the notice shows; Home closes it and shows none",
    (key) => {
      const entry = startMachine({
        hooks: DEVICE_AREA_HOOKS,
        setup: profileWith({ access: { manualDefibCodeRequired: true } }),
      });
      click(entry, "on");
      entry.clock.advanceBy(BOOT_MS);
      click(entry, "manual");
      expect(lineItems(entry)).toEqual(["enterCode"]);
      click(entry, key);
      expect(lineItems(entry)).toEqual([NOTICE]);
      click(entry, "manual");
      click(entry, "home");
      expect(lineItems(entry)).toEqual([]);
    },
  );
});

describe("C3-OPT-016 the softkeys and the jog dial under a prompt", () => {
  it.each(["soft2", "soft3", "soft4", "soft5"] as const)(
    "C3-OPT-016 C3-OPT-011 PW20 the position %s has no label under Power off?: no notice, and the prompt stays",
    (key) => {
      const harness = monitoringRig();
      click(harness, "on");
      click(harness, key === "soft4" ? "soft3" : key);
      expect(noticeActive(harness)).toBe(false);
      expect(lineItems(harness)).toEqual(["powerOff"]);
    },
  );

  it("C3-OPT-016 C3-OPT-026 C3-PWR-088 under the code entry the digit softkeys and the jog dial show no notice and open no menu", () => {
    const entry = startMachine({
      hooks: DEVICE_AREA_HOOKS,
      setup: profileWith({ access: { manualDefibCodeRequired: true } }),
    });
    click(entry, "on");
    entry.clock.advanceBy(BOOT_MS);
    click(entry, "manual");
    for (const key of ["soft2", "soft3", "soft4"] as const) {
      click(entry, key);
    }
    dialPress(entry);
    rotate(entry, 1);
    expect(noticeActive(entry)).toBe(false);
    expect(snapshotOf(entry).context.ui.list).toBeUndefined();
    expect(lineItems(entry)).toEqual(["enterCode"]);
  });

  it.each(KEY_TRIGGERS)(
    "C3-OPT-016 C3-MAN-004 OM10 $name shows no notice while manual mode switches to its panel (1.5 s, every input but On/Off is ignored)",
    (trigger) => {
      const harness = monitoringRig();
      click(harness, "manual");
      trigger.run(harness);
      expect(noticeActive(harness)).toBe(false);
    },
  );
});

describe("C3-OPT-019 NI17 NI18 what ends the notice early", () => {
  it("C3-OPT-019 NI17 C3-MSG-017 a prompt takes the line and ends the notice: it is not shown again when the prompt closes within the 3 s", () => {
    const harness = monitoringRig();
    click(harness, "event");
    click(harness, "on");
    expect(lineItems(harness)).toEqual(["powerOff"]);
    click(harness, "soft7");
    expect(lineItems(harness)).toEqual([]);
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
  });

  it("C3-OPT-019 NI17 OQ-774 the countdown System Power-down ends the notice with its first tick", () => {
    const harness = monitoringRig();
    click(harness, "event");
    send(harness, { type: "server.setMains", on: false });
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: 0 });
    }
    expect(lineItems(harness)).toEqual(["systemPowerDown"]);
    send(harness, { type: "server.setMains", on: true });
    expect(lineItems(harness)).toEqual([]);
  });

  /** Drains the batteries: the power-down count starts at 10 and steps once a second (C3-PWR-048). */
  function startCountdown(harness: Harness): void {
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: 0 });
    }
  }

  function shownKey(harness: Harness): string | undefined {
    return messageLineOf(snapshotOf(harness))?.item.entry.key;
  }

  it("C3-OPT-016 C3-OPT-019 C3-MSG-017 NI17 MS04 a trigger under the countdown adds the notice hidden by the higher class, and the next tick ends it for good", () => {
    const harness = monitoringRig();
    startCountdown(harness);
    harness.clock.advanceBy(400);
    click(harness, "event");
    expect(lineItems(harness)).toEqual(["systemPowerDown", NOTICE]);
    expect(shownKey(harness)).toBe("systemPowerDown");
    harness.clock.advanceBy(600);
    expect(lineItems(harness)).toEqual(["systemPowerDown"]);
    harness.clock.advanceBy(NOTICE_MS);
    expect(shownKey(harness)).toBe("systemPowerDown");
    send(harness, { type: "server.setMains", on: true });
    expect(lineItems(harness)).toEqual([]);
  });

  it("C3-OPT-016 C3-OPT-019 C3-MSG-017 MS05 PW27 mains back before the next tick shows the notice for the rest of its 3.0 s, no longer", () => {
    const harness = monitoringRig();
    startCountdown(harness);
    harness.clock.advanceBy(400);
    click(harness, "event");
    harness.clock.advanceBy(200);
    send(harness, { type: "server.setMains", on: true });
    expect(lineItems(harness)).toEqual([NOTICE]);
    expect(shownKey(harness)).toBe(NOTICE);
    harness.clock.advanceBy(NOTICE_MS - 200 - 1);
    expect(noticeActive(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(noticeActive(harness)).toBe(false);
  });

  it("C3-OPT-016 C3-OPT-019 C3-MSG-017 MS05 a hold that fires under Power off? adds the notice hidden; Cancel within its 3.0 s shows the rest, a later Cancel shows nothing", () => {
    const early = monitoringRig();
    press(early, "event");
    early.clock.advanceBy(1000);
    click(early, "on");
    early.clock.advanceBy(2000);
    expect(lineItems(early)).toEqual(["powerOff", NOTICE]);
    expect(shownKey(early)).toBe("powerOff");
    click(early, "soft7");
    expect(shownKey(early)).toBe(NOTICE);
    early.clock.advanceBy(NOTICE_MS);
    expect(lineItems(early)).toEqual([]);
    release(early, "event");
    const late = monitoringRig();
    press(late, "event");
    late.clock.advanceBy(1000);
    click(late, "on");
    late.clock.advanceBy(2000 + NOTICE_MS);
    click(late, "soft7");
    expect(lineItems(late)).toEqual([]);
  });

  it("C3-OPT-016 C3-OPT-019 C3-MSG-017 MS05 a hold that fires under the code entry adds the notice hidden; Cancel within its 3.0 s shows the rest", () => {
    const harness = startMachine({
      hooks: DEVICE_AREA_HOOKS,
      setup: profileWith({ access: { manualDefibCodeRequired: true } }),
    });
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS);
    press(harness, "alarm");
    harness.clock.advanceBy(1000);
    click(harness, "manual");
    harness.clock.advanceBy(2000);
    expect(lineItems(harness)).toEqual(["enterCode", NOTICE]);
    expect(shownKey(harness)).toBe("enterCode");
    click(harness, "soft7");
    expect(shownKey(harness)).toBe(NOTICE);
    harness.clock.advanceBy(NOTICE_MS);
    expect(lineItems(harness)).toEqual([]);
  });

  it("C3-OPT-019 C3-MSG-017 OQ-774 a notice that is hidden and has run out is not shown when the prompt closes", () => {
    const harness = monitoringRig();
    press(harness, "browser");
    harness.clock.advanceBy(1000);
    click(harness, "on");
    harness.clock.advanceBy(2000 + NOTICE_MS);
    expect(lineItems(harness)).toEqual(["powerOff"]);
    click(harness, "soft7");
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
  });

  it("C3-OPT-019 NI18 C3-PWR-027 switching off ends the notice and stops its timer", () => {
    const harness = monitoringRig();
    click(harness, "event");
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(snapshotOf(harness).context.messages.line).toEqual([]);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-OPT-019 D1 OQ-823 a pacer prompt that opens in pacer mode ends a notice that is shown; it is not shown again", () => {
    const harness = runningRig();
    click(harness, "event");
    expect(noticeActive(harness)).toBe(true);
    click(harness, "soft6");
    expect(noticeActive(harness)).toBe(false);
    click(harness, "soft4");
    expect(noticeActive(harness)).toBe(false);
    harness.clock.advanceBy(NOTICE_MS);
    expect(noticeActive(harness)).toBe(false);
  });

  it("C3-OPT-019 D1 OQ-823 the electrode placement picture that appears ends a notice that is shown", () => {
    const harness = pacerRig();
    click(harness, "event");
    expect(noticeActive(harness)).toBe(true);
    click(harness, "pacer");
    expect(noticeActive(harness)).toBe(false);
    expect(snapshotOf(harness).context.pacer.panel).toBe("placement");
  });

  it("C3-OPT-019 D1 OQ-823 the FIX prompt of the pacer in monitoring mode, a message-line prompt, ends the notice (NI17)", () => {
    const harness = monitoringWithPacer();
    click(harness, "event");
    changePatient(harness, {
      attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
    });
    expect(noticeActive(harness)).toBe(false);
    expect(lineItems(harness)).toContain("switchPacerFix");
  });
});

describe("C3-OPT-025 C3-MSG-017 the notice from a context-menu row", () => {
  it("C3-OPT-025 NI33 MO08 the first row of a context menu shows the notice and the menu stays", () => {
    const harness = monitoringRig();
    rotate(harness, 1);
    dialPress(harness);
    dialPress(harness);
    expect(noticeActive(harness)).toBe(true);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
  });
});

describe("C3-ALM-006 C3-ALM-008 the Alarm key and the Alarms item", () => {
  it("C3-ALM-006 the Alarm key, short and held, removes no technical text and suspends nothing", () => {
    const harness = monitoringRig();
    send(harness, { type: "msg.add", key: "co2SensorLoose" });
    harness.actions.length = 0;
    click(harness, "alarm");
    hold(harness, "alarm", HOLD_MS + 1000);
    expect(snapshotOf(harness).context.messages.technical.map((entry) => entry.key)).toEqual([
      "co2SensorLoose",
    ]);
    expect(harness.actions).toEqual([]);
    expect(noticeActive(harness)).toBe(true);
  });

  it("C3-ALM-008 the Alarms item with Settings, Limits and Autolimits is navigable like the others and every leaf shows the notice", () => {
    const harness = monitoringRig();
    dialPress(harness);
    dialPress(harness);
    for (const entry of [0, 1, 2]) {
      expect(snapshotOf(harness).context.ui.list).toEqual({ item: 0, entry });
      dialPress(harness);
      expect(noticeActive(harness)).toBe(true);
      send(harness, { type: "msg.remove", key: NOTICE });
      rotate(harness, 1);
    }
    expect(snapshotOf(harness).context.ui.list).toEqual({ item: 0, entry: 0 });
  });
});

describe("C3-SND-013 C3-OPT-001 the notice makes no sound and writes no record", () => {
  it.each(SCENES.filter((scene) => /^(MON|AED|MAN|PAC) /u.test(scene.name)))(
    "C3-SND-013 C3-OPT-001 C3-OPT-017 the entry points start no tone and no voice prompt and write no line of the event log in $name",
    (scene) => {
      const harness = scene.make();
      const control = scene.make();
      for (const trigger of KEY_TRIGGERS) {
        trigger.run(harness);
        control.clock.advanceBy(trigger.takesMs);
      }
      expect(projectionOf(harness).sounds).toEqual(projectionOf(control).sounds);
      expect(projectionOf(harness).logs).toEqual(projectionOf(control).logs);
    },
  );
});

describe("C3-OPT-010 C3-OPT-008 C3-OPT-014 C3-OPT-015 C3-OPT-024 C3-OPT-025 what is and is not an entry point", () => {
  it("C3-OPT-008 the device has no print key: nothing can be pressed", () => {
    expect(FRONT_CONTROLS.map((control) => control.key)).not.toContain("print");
    expect(KEY_NAMES.map(String)).not.toContain("print");
  });

  it.each(SCENES.filter((scene) => /^(MON|MENU|CTX|NIBP|AED|MAN|PAC) /u.test(scene.name)))(
    "C3-OPT-010 C3-CTL-018 Monitor held 3 s is no entry point in $name: it toggles the palette and shows no notice",
    (scene) => {
      const harness = scene.make();
      const palette = paletteOf(snapshotOf(harness));
      hold(harness, "monitor", HOLD_MS);
      expect(paletteOf(snapshotOf(harness))).not.toBe(palette);
      expect(noticeActive(harness)).toBe(false);
    },
  );

  it("C3-OPT-014 the context menus offer no entry of an out-of-scope signal: no CPR rate, CPR curve, P1 to P4, T1, T2 and no extended oximetry value", () => {
    const view = menuViewOf(snapshotOf(monitoringRig()).context);
    const fields = [
      "curve1",
      "curve2",
      "curve3",
      "curve4",
      "parameter1",
      "parameter2",
      "parameter3",
      "parameter4",
      "parameter5",
    ] as const;
    const texts = fields.flatMap((field) =>
      (contextRowsOf(field, view) ?? []).flatMap((row) => [
        row.textKey,
        ...(row.valueTextKeys ?? []),
      ]),
    );
    expect(texts.length).toBeGreaterThan(20);
    for (const key of texts) {
      expect(catalogueText("en", key)).not.toMatch(/\bCPR\b|\bP[1-4]\b|\bT[12]\b|COHb|MetHb|tHb/u);
    }
  });

  it("C3-OPT-015 telemetry, the radio interface, remote messages, the memory card, the card reader, upload and the external devices have no message of their own", () => {
    const keys = [...LINE_KEYS, ...TECHNICAL_KEYS];
    for (const key of keys) {
      expect(key).not.toMatch(/telemetry|radio|remote|memory|card|upload|chestCompression/iu);
    }
  });

  it("C3-OPT-024 MD-2 C3-ALM-007 a jog press on a greyed alarm row of a context menu has no effect and shows no notice", () => {
    const harness = monitoringRig();
    rotate(harness, 1, 5);
    dialPress(harness);
    rotate(harness, 1);
    harness.actions.length = 0;
    dialPress(harness);
    expect(noticeActive(harness)).toBe(false);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    expect(harness.actions).toEqual([]);
  });

  it.each([
    ["Fast averaging on", 1],
    ["Sens. Normal", 2],
  ] as const)(
    "C3-OPT-025 MO13 the SpO2 row %s of its context menu shows the notice and the menu stays",
    (_text, row) => {
      const harness = monitoringRig();
      rotate(harness, 1, 6);
      dialPress(harness);
      rotate(harness, 1, row);
      dialPress(harness);
      expect(noticeActive(harness)).toBe(true);
      expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    },
  );

  it.each(["back", "home", "monitor", "shock", "soft1", "soft6", "soft7"] as const)(
    "C3-OPT-025 a short %s press shows no notice in monitoring mode: only the controls marked Not Implemented show it",
    (key) => {
      const harness = monitoringRig();
      click(harness, key);
      expect(noticeActive(harness)).toBe(false);
    },
  );

  it("C3-OPT-025 a jog detent and a jog press outside a submenu show no notice", () => {
    const harness = monitoringRig();
    rotate(harness, 1);
    dialPress(harness);
    expect(noticeActive(harness)).toBe(false);
    click(harness, "home");
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    expect(noticeActive(harness)).toBe(false);
  });
});

describe("C3-OPT-017 C3-MAN-057 the reminder of manual mode is removed by the key as by every input", () => {
  it("C3-MAN-048 C3-OPT-017 the Event key removes the reminder of manual mode and shows the notice", () => {
    const harness = idleRig();
    expect(snapshotOf(harness).context.therapy.reminder).toBe(true);
    click(harness, "event");
    expect(snapshotOf(harness).context.therapy.reminder).toBe(false);
    expect(noticeActive(harness)).toBe(true);
  });
});
