import { describe, expect, it } from "vitest";

import { viewOf } from "../monitoring/fixtures.test-support.js";
import { DEVICE_AREA_HOOKS } from "./device-hooks.js";
import { pacerChangesLabels, pacerInstruction, pacerSoftkeys } from "./pacer-hooks.js";

import type { PacerMenuView } from "../pacer/pacer-model.js";
import type { SoftkeyLabel } from "./softkey-label.js";

/** The pacer panel in a state: the pacer is inactive in DEMAND with the pads plugged in, unless the patch says otherwise. */
function pacer(patch: Partial<PacerMenuView>): PacerMenuView {
  return viewOf("pacer", {}, undefined, {}, {}, {}, {}, { panel: "basic", ...patch }).pacer;
}

/** The label of a slot as a short string: the key without its prefix, `-` for an empty slot, `*` for greyed, `^` for a tab. */
function short(label: SoftkeyLabel): string {
  if (label.kind !== "text") {
    return label.kind === "blank" ? "-" : label.symbol;
  }
  const name = label.textKey.replace("device.monitorC3.softkey.", "");
  return `${name}${label.greyed === true ? "*" : ""}${label.tab === true ? "^" : ""}`;
}

function labels(view: PacerMenuView): readonly string[] {
  return pacerSoftkeys(view).map(short);
}

function instruction(view: PacerMenuView): string {
  return pacerInstruction(view).textKey.replace("device.monitorC3.msg.", "");
}

describe("the softkeys per state of the pacer panel", () => {
  it("C3-PAC-014 C3-PAC-003 SCR-PAC-1 the placement picture shows only OK at softkey 4", () => {
    const view = pacer({ panel: "placement" });
    expect(labels(view)).toEqual(["-", "-", "-", "ok", "-", "-", "-"]);
    expect(instruction(view)).toBe("recommendedPlacement");
  });

  it("C3-PAC-016 C3-PAC-015 SCR-PAC-2 the inactive basic panel with the pads plugged in: Intens. and Freq. as tabs, Mode, no Pause and no Off", () => {
    const view = pacer({});
    expect(labels(view)).toEqual(["-", "-", "intens^", "mode", "freq^", "-", "-"]);
    expect(instruction(view)).toBe("selectIntensityFrequency");
  });

  it("C3-PAC-016 C3-PAC-064 the inactive basic panel without the pads plugged in asks for the pacer cable", () => {
    const view = pacer({ cableConnected: false });
    expect(instruction(view)).toBe("connectPacerCable");
    expect(labels(view)).toEqual(["-", "-", "intens^", "mode", "freq^", "-", "-"]);
  });

  it("C3-PAC-017 SCR-PAC-6 the running pacer: Pacing, Intens. and Freq. as tabs, Mode, Pause 6 and Off 7", () => {
    const view = pacer({ therapy: "running" });
    expect(labels(view)).toEqual(["-", "-", "intens^", "mode", "freq^", "pause", "off"]);
    expect(instruction(view)).toBe("pacing");
  });

  it("C3-PAC-066 SCR-PAC-10 the circuit open: the running softkeys and the circuit text", () => {
    const view = pacer({ therapy: "circuitOpen" });
    expect(labels(view)).toEqual(["-", "-", "intens^", "mode", "freq^", "pause", "off"]);
    expect(instruction(view)).toBe("circuitOpen");
  });

  it("C3-PAC-050 C3-PAC-015 SCR-PAC-8 the pause: Continue pacing as a tab at softkey 4 and Off at 7", () => {
    const view = pacer({ therapy: "paused" });
    expect(labels(view)).toEqual(["-", "-", "-", "continuePacing^", "-", "-", "off"]);
    expect(instruction(view)).toBe("pause");
  });

  it("C3-PAC-058 SCR-PAC-9 the ECG-loss pause: the same softkeys with the text No ECG cable in DEMAND mode", () => {
    const view = pacer({ therapy: "ecgPaused" });
    expect(labels(view)).toEqual(["-", "-", "-", "continuePacing^", "-", "-", "off"]);
    expect(instruction(view)).toBe("noEcgCableDemand");
  });

  it("C3-PAC-019 C3-PAC-013 SCR-PAC-3 the intensity selection: the jog symbol, Select intensity, Intens. greyed, no tabs, OK at 7, softkey 6 empty also while pacing", () => {
    for (const therapy of ["inactive", "running"] as const) {
      const view = pacer({ panel: "editIntensity", therapy });
      expect(labels(view)).toEqual(["-", "-", "intens*", "mode", "freq", "-", "ok"]);
      expect(instruction(view)).toBe("selectIntensity");
      expect(pacerInstruction(view).jogSymbol).toBe(true);
    }
  });

  it("C3-PAC-025 SCR-PAC-4 the frequency selection: the jog symbol, Select frequency, Freq. greyed", () => {
    const view = pacer({ panel: "editFrequency" });
    expect(labels(view)).toEqual(["-", "-", "intens", "mode", "freq*", "-", "ok"]);
    expect(instruction(view)).toBe("selectFrequency");
    expect(pacerInstruction(view).jogSymbol).toBe(true);
  });

  it("C3-PAC-066 during a selection with the circuit open the selection text stays", () => {
    const view = pacer({ panel: "editFrequency", therapy: "circuitOpen" });
    expect(instruction(view)).toBe("selectFrequency");
  });

  it.each([
    ["fix", false, ["-", "-", "fix*", "demand", "ovr*", "-", "-"]],
    ["fix", true, ["-", "-", "fix*", "demand", "ovr*", "-", "-"]],
    ["demand", false, ["-", "-", "fix", "demand*", "ovr*", "-", "-"]],
    ["demand", true, ["-", "-", "fix", "demand*", "ovr", "-", "-"]],
    ["overdrive", true, ["-", "-", "fix", "demand", "ovr*", "-", "-"]],
  ] as const)(
    "C3-PAC-029 C3-PAC-033 SCR-PAC-5 the mode selection in %s with OVERDRIVE allowed %s greys the current mode and an unavailable OVR",
    (mode, allowed, expected) => {
      const view = pacer({ panel: "modeSelect", mode, overdriveAllowed: allowed });
      expect(labels(view)).toEqual(expected);
      expect(instruction(view)).toBe("selectMode");
      expect(pacerInstruction(view).jogSymbol).toBe(false);
    },
  );

  it.each([
    ["pause", "pausePacing"],
    ["continue", "continuePacing"],
    ["off", "switchOffPacer"],
    ["fixInfo", "switchPacerFix"],
  ] as const)(
    "C3-PAC-082 C3-MSG-006 SCR-PAC-7 the prompt %s replaces the instruction and shows Yes at 3 and No at 5",
    (prompt, text) => {
      const view = pacer({ prompt, promptForm: "yesNo" });
      expect(labels(view)).toEqual(["-", "-", "yes", "-", "no", "-", "-"]);
      expect(instruction(view)).toBe(text);
      expect(pacerInstruction(view).jogSymbol).toBe(false);
    },
  );

  it("C3-PAC-055 C3-PAC-082 the FIX prompt of the ECG loss shows Yes and No", () => {
    const view = pacer({ therapy: "ecgPrompt", promptForm: "yesNo" });
    expect(labels(view)).toEqual(["-", "-", "yes", "-", "no", "-", "-"]);
    expect(instruction(view)).toBe("switchPacerFix");
  });

  it("C3-PAC-068 C3-MSG-006 SCR-PAC-7 Switch off pacer? after a defibrillation key shows OK at 4 and Cancel at 7", () => {
    const view = pacer({ prompt: "defib", promptForm: "okCancel", therapy: "running" });
    expect(labels(view)).toEqual(["-", "-", "-", "ok", "-", "-", "cancel"]);
    expect(instruction(view)).toBe("switchOffPacer");
  });

  it("C3-PAC-086 C3-MSG-004 the note Pacer off replaces the instruction of the inactive panel and keeps its softkeys; a prompt is stronger", () => {
    const note = pacer({ note: true });
    expect(instruction(note)).toBe("pacerOff");
    expect(labels(note)).toEqual(["-", "-", "intens^", "mode", "freq^", "-", "-"]);
    expect(pacerInstruction(note).jogSymbol).toBe(false);
    expect(instruction(pacer({ note: true, prompt: "pause", promptForm: "yesNo" }))).toBe(
      "pausePacing",
    );
  });

  it("C3-PAC-014 softkeys 1 and 2 are empty in every pacer state and the list is the same for the same state", () => {
    const states: readonly Partial<PacerMenuView>[] = [
      { panel: "placement" },
      {},
      { therapy: "running" },
      { therapy: "paused" },
      { panel: "editIntensity" },
      { panel: "modeSelect" },
      { prompt: "pause", promptForm: "yesNo" },
    ];
    for (const patch of states) {
      expect(labels(pacer(patch)).slice(0, 2)).toEqual(["-", "-"]);
      expect(pacerSoftkeys(pacer(patch))).toBe(pacerSoftkeys(pacer(patch)));
    }
  });

  it("C3-PAC-015 only Intens., Freq. and Continue pacing are tabs and no label is a tab during a selection or a prompt", () => {
    const tabs = (view: PacerMenuView): readonly string[] =>
      pacerSoftkeys(view).flatMap((label) =>
        label.kind === "text" && label.tab === true ? [short(label)] : [],
      );
    expect(tabs(pacer({ therapy: "running" }))).toEqual(["intens^", "freq^"]);
    expect(tabs(pacer({ therapy: "paused" }))).toEqual(["continuePacing^"]);
    expect(tabs(pacer({ panel: "editIntensity" }))).toEqual([]);
    expect(tabs(pacer({ prompt: "off", promptForm: "yesNo" }))).toEqual([]);
  });
});

describe("the pacer in the hooks of the device", () => {
  it("C3-CTL-031 C3-PAC-014 the labels of pacer mode and of an open pacer prompt, also in monitoring mode, come from the hooks", () => {
    const panel = viewOf("pacer", {}, undefined, {}, {}, {}, {}, { panel: "basic" });
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(panel)).toBe(pacerSoftkeys(panel.pacer));
    const prompt = viewOf(
      "monitoring",
      {},
      undefined,
      {},
      {},
      {},
      {},
      { prompt: "defib", promptForm: "okCancel", therapy: "running" },
    );
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(prompt).map(short)).toEqual([
      "-",
      "-",
      "-",
      "ok",
      "-",
      "-",
      "cancel",
    ]);
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("monitoring"))[0]?.kind).toBe("text");
  });

  it("C3-MSG-019 the instruction line of pacer mode comes from the hooks and monitoring mode has none", () => {
    const panel = viewOf(
      "pacer",
      {},
      undefined,
      {},
      {},
      {},
      {},
      { panel: "basic", therapy: "running" },
    );
    expect(DEVICE_AREA_HOOKS.instructionText(panel)).toEqual({
      textKey: "device.monitorC3.msg.pacing",
      jogSymbol: false,
    });
    expect(DEVICE_AREA_HOOKS.instructionText(viewOf("monitoring"))).toBeUndefined();
  });

  it("UI35 a pacer softkey with a function changes the labels; an empty or greyed one does not", () => {
    const selecting = pacer({ panel: "editIntensity" });
    expect(pacerChangesLabels(selecting, 3)).toBe(false);
    expect(pacerChangesLabels(selecting, 4)).toBe(true);
    expect(pacerChangesLabels(selecting, 6)).toBe(false);
    expect(pacerChangesLabels(selecting, 1)).toBe(false);
    const view = viewOf(
      "pacer",
      {},
      undefined,
      {},
      {},
      {},
      {},
      { panel: "basic", therapy: "running" },
    );
    expect(DEVICE_AREA_HOOKS.changesLabels(view, 6)).toBe(true);
    expect(DEVICE_AREA_HOOKS.changesLabels(viewOf("monitoring"), 4)).toBe(false);
  });
});
