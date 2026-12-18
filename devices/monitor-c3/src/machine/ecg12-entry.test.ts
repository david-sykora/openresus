import { describe, expect, it } from "vitest";

import { PACER_ACTIVE_ECG12_MS } from "../ecg12/index.js";
import {
  actionsOfType,
  click,
  ecg12Of,
  ecg12Rig,
  dialPress,
  labelsOf,
  lineKeysOf,
  phaseOf,
  rotate,
  send,
  snapshotOf,
} from "./ecg12-rig.test-support.js";
import { runningRig } from "./pacer-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The open menus and the highlight of the part `ui`, as one comparable value. */
function uiState(harness: Harness): readonly boolean[] {
  const { ui } = snapshotOf(harness).context;
  return [
    ui.highlight !== undefined,
    ui.menu !== undefined,
    ui.list !== undefined,
    ui.softkeyMenu !== undefined,
  ];
}

/** A device with a pacer that is active in monitoring mode (pacer mode left with Monitor). */
function monitoringWithPacer(): Harness {
  const harness = runningRig();
  click(harness, "monitor");
  return harness;
}

describe("DG01 C3-L12-004 the softkey D-ECG opens the preview", () => {
  it("DG01 C3-L12-004 C3-L12-020 opens the preview at x1 and 150 Hz in the same step, with the grid starting at the clock time", () => {
    const harness = ecg12Rig();
    expect(labelsOf(harness)[4]).toBe("ecg12");
    harness.clock.advanceBy(1234);

    click(harness, "soft5");

    expect(phaseOf(harness)).toBe("preview.filling");
    expect(ecg12Of(harness)).toMatchObject({
      gain: 1,
      lowPassHz: 150,
      previewStartMs: harness.clock.now(),
    });
    expect(labelsOf(harness)).toEqual([
      "amplUp",
      "amplDown",
      "-",
      "-",
      "filter",
      "start*",
      "cancel",
    ]);
    expect(lineKeysOf(harness)).toEqual([]);
  });

  it("DG01 C3-L12-004 C3-L12-007 OQ-835 opens with any lead set: no cable, the 4-pole cable only, electrodes off", () => {
    const patients = [
      { attachments: { ecgLeads: { set: "none" as const, off: [] } } },
      { attachments: { ecgLeads: { set: "limb5" as const, off: [] } } },
      {
        attachments: {
          ecgLeads: { set: "twelveLead" as const, off: ["RA" as const, "V3" as const] },
        },
      },
      {
        attachments: { ecgLeads: { set: "twelveLead" as const, off: [] } },
        flags: { motion: true, ecgNoise: true },
      },
    ];
    for (const patient of patients) {
      const harness = ecg12Rig(patient);

      click(harness, "soft5");

      expect(phaseOf(harness), JSON.stringify(patient)).toBe("preview.filling");
      expect(lineKeysOf(harness)).toEqual([]);
      expect(
        snapshotOf(harness).context.messages.technical.map((entry) => entry.key),
      ).not.toContain("pacerActiveEcg12");
    }
  });

  it("DG01 C3-L12-004 opens without a patient snapshot as well", () => {
    const harness = ecg12Rig(null);

    click(harness, "soft5");

    expect(phaseOf(harness)).toBe("preview.filling");
  });

  it("DG01 C3-L12-004 the 12-lead ECG opens only in monitoring mode: softkey 5 is another label in AED, manual and pacer mode and with the NIBP interface open", () => {
    const aed = ecg12Rig();
    click(aed, "aed");
    click(aed, "soft5");
    const manual = ecg12Rig();
    click(manual, "manual");
    manual.clock.advanceBy(1500);
    click(manual, "soft5");
    const pacer = ecg12Rig();
    click(pacer, "pacer");
    click(pacer, "soft5");
    const nibp = ecg12Rig();
    click(nibp, "soft6");
    click(nibp, "soft5");

    for (const harness of [aed, manual, pacer, nibp]) {
      expect(phaseOf(harness)).toBe("closed");
    }
  });
});

describe("DG01 C3-L12-004 Input routing order 9 the press while manual mode switches to its panel", () => {
  it("DG01 C3-MAN-004 OM10 opens nothing during the 1.5 s of manual.entering: every input but On/Off is ignored", () => {
    const harness = ecg12Rig();
    click(harness, "manual");
    expect(labelsOf(harness)[4]).toBe("ecg12");

    click(harness, "soft5");

    expect(phaseOf(harness)).toBe("closed");
    harness.clock.advanceBy(1500);
    expect(snapshotOf(harness).context.mode).toBe("manual");
    expect(phaseOf(harness)).toBe("closed");
  });
});

describe("DG01 C3-L12-004 the prompts hold the softkey line", () => {
  it("DG01 C3-L12-004 PW20 under Power off? the position of D-ECG is blank: nothing opens and the prompt stays", () => {
    const harness = ecg12Rig();
    click(harness, "on");

    click(harness, "soft5");

    expect(phaseOf(harness)).toBe("closed");
    expect(lineKeysOf(harness)).toEqual(["powerOff"]);
  });

  it("DG01 C3-L12-004 OQ-578 during the power-down count D-ECG opens the preview, whose keys then work as usual", () => {
    const harness = ecg12Rig();
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: 0 });
    }
    expect(lineKeysOf(harness)).toEqual(["systemPowerDown"]);

    click(harness, "soft5");

    expect(phaseOf(harness)).toBe("preview.filling");
    expect(lineKeysOf(harness)).toEqual(["systemPowerDown"]);
  });
});

describe("DG01 C3-L12-005 OQ-510 the press closes the menus, the highlight and the softkey menu first", () => {
  const OPENERS: readonly (readonly [string, (harness: Harness) => void])[] = [
    [
      "a field highlighted",
      (harness): void => {
        rotate(harness, 1);
      },
    ],
    [
      "a context menu",
      (harness): void => {
        rotate(harness, 1);
        dialPress(harness);
      },
    ],
    [
      "a context menu with a row in editing",
      (harness): void => {
        rotate(harness, 1);
        dialPress(harness);
        rotate(harness, 1, 1);
        dialPress(harness);
        expect(snapshotOf(harness).matches({ on: { ui: { menu: "contextEdit" } } })).toBe(true);
      },
    ],
    [
      "the main menu",
      (harness): void => {
        dialPress(harness);
      },
    ],
    [
      "a submenu",
      (harness): void => {
        dialPress(harness);
        rotate(harness, 1, 3);
        dialPress(harness);
      },
    ],
    [
      "the softkey menu of QRS/PT",
      (harness): void => {
        click(harness, "soft1");
      },
    ],
  ];

  it.each(OPENERS)("DG01 C3-L12-005 OQ-510 %s: closed, and the preview opens", (_name, open) => {
    const harness = ecg12Rig();
    open(harness);
    expect(uiState(harness)).not.toEqual([false, false, false, false]);

    click(harness, "soft5");

    expect(uiState(harness)).toEqual([false, false, false, false]);
    expect(phaseOf(harness)).toBe("preview.filling");
  });

  it("DG01 C3-L12-005 the softkey menu closes without applying: the volume of the QRS/PT tone stays", () => {
    const harness = ecg12Rig();
    const volume = snapshotOf(harness).context.sound.volumes.qrs;
    click(harness, "soft1");

    click(harness, "soft5");

    expect(snapshotOf(harness).context.sound.volumes.qrs).toBe(volume);
  });
});

describe("DG02 C3-L12-006 C3-PAC-072 OQ-834 the pacer refusal", () => {
  it("DG02 C3-L12-006 C3-PAC-072 shows Pacer active - D-ECG not available and opens nothing while the pacer is active, pacing untouched, no action", () => {
    const harness = monitoringWithPacer();
    const pacer = snapshotOf(harness).context.pacer;
    const actions = harness.actions.length;

    click(harness, "soft5");

    expect(phaseOf(harness)).toBe("closed");
    expect(lineKeysOf(harness)).toEqual(["pacerActiveEcg12"]);
    expect(snapshotOf(harness).context.pacer).toBe(pacer);
    expect(harness.actions).toHaveLength(actions);
    expect(labelsOf(harness)[4]).toBe("ecg12");
  });

  it("DG02 C3-L12-006 OQ-776 the text stays 3 s, restarted by a new press: 2.999 s shows it, 3 s does not", () => {
    const harness = monitoringWithPacer();
    click(harness, "soft5");
    harness.clock.advanceBy(PACER_ACTIVE_ECG12_MS - 1);
    expect(lineKeysOf(harness)).toEqual(["pacerActiveEcg12"]);

    click(harness, "soft5");
    harness.clock.advanceBy(PACER_ACTIVE_ECG12_MS - 1);
    expect(lineKeysOf(harness)).toEqual(["pacerActiveEcg12"]);

    harness.clock.advanceBy(1);
    expect(lineKeysOf(harness)).toEqual([]);
    expect(PACER_ACTIVE_ECG12_MS).toBe(3000);
  });

  it("DG02 C3-L12-006 closes a main menu and a context menu, keeps the softkey menu open (the labels do not change, C3-SCR-058)", () => {
    const menu = monitoringWithPacer();
    dialPress(menu);
    click(menu, "soft5");
    expect(uiState(menu)).toEqual([false, false, false, false]);
    expect(lineKeysOf(menu)).toEqual(["pacerActiveEcg12"]);

    const context = monitoringWithPacer();
    rotate(context, 1);
    dialPress(context);
    expect(snapshotOf(context).context.ui.menu).toBeDefined();
    click(context, "soft5");
    expect(uiState(context)).toEqual([false, false, false, false]);
    expect(lineKeysOf(context)).toEqual(["pacerActiveEcg12"]);
    expect(phaseOf(context)).toBe("closed");

    const softkeys = monitoringWithPacer();
    click(softkeys, "soft1");
    click(softkeys, "soft5");
    expect(snapshotOf(softkeys).context.ui.softkeyMenu).toBeDefined();
    expect(lineKeysOf(softkeys)).toEqual(["pacerActiveEcg12"]);
    expect(phaseOf(softkeys)).toBe("closed");
  });

  it("DG02 C3-L12-006 the pacer at 0 mA is not active: the preview opens and the text is not shown", () => {
    const harness = ecg12Rig();
    click(harness, "pacer");
    click(harness, "soft4");
    click(harness, "monitor");
    expect(snapshotOf(harness).context.pacer.therapy).toBe("inactive");

    click(harness, "soft5");

    expect(phaseOf(harness)).toBe("preview.filling");
    expect(lineKeysOf(harness)).toEqual([]);
  });

  it("DG02 C3-L12-006 C3-L12-053 plays no tone and sends no action but the pacing ones", () => {
    const harness = monitoringWithPacer();
    const effects = harness.effects.length;

    click(harness, "soft5");

    expect(harness.effects.slice(effects).map((effect) => effect.type)).toEqual([]);
    expect(actionsOfType(harness, "twelveLeadAcquired")).toEqual([]);
  });
});
