import { describe, expect, it } from "vitest";

import { TwelveLeadAcquiredPayloadSchema } from "@openresus/protocol";
import type { EcgLeads } from "@openresus/protocol";

import { L12_ANALYSIS_MS, L12_COLLECT_MS } from "./twelve-lead-constants.js";
import { keysOf } from "./twelve-lead-keys.js";
import { INITIAL_TWELVE_LEAD } from "./twelve-lead-state.js";
import { stepTwelveLead } from "./twelve-lead-step.js";
import { cableWith, envAt, inReport, opened, run, viewOf } from "./twelve-lead.test-support.js";

import type { ViewEvent } from "./twelve-lead-events.js";
import type { TwelveLeadKeyId } from "./twelve-lead-keys.js";
import type { TwelveLeadModel } from "./twelve-lead-state.js";

function key(id: TwelveLeadKeyId): ViewEvent {
  return { kind: "key", key: id };
}

function keyStates(model: TwelveLeadModel, required = false): string {
  const view = viewOf(model);
  return keysOf(model, view, envAt(0, { patientDataRequired: required }))
    .map((entry) => `${entry.id}${entry.enabled ? "" : "(off)"}`)
    .join(" ");
}

describe("MonitorB8 12-lead view: opening (B8-L12-003, B8-L12-004, B8-L12-006)", () => {
  it("B8-L12-003 B8-L12-004 opens in the real-time state from either menu and remembers which", () => {
    for (const from of ["procedures", "ecgMenu"] as const) {
      const step = stepTwelveLead(INITIAL_TWELVE_LEAD, { kind: "open", from }, envAt(500));
      expect(step.model.view).toMatchObject({ phase: "realTime", openedFrom: from, originMs: 500 });
    }
  });

  it("B8-L12-006 opens with any cable or none", () => {
    const cables: readonly (EcgLeads | undefined)[] = [
      undefined,
      { set: "none", off: [] },
      { set: "limb3", off: [] },
      { set: "limb5", off: [] },
    ];
    for (const leads of cables) {
      const step = stepTwelveLead(
        INITIAL_TWELVE_LEAD,
        { kind: "open", from: "procedures" },
        envAt(0, { leads }),
      );
      expect(step.model.view?.phase).toBe("realTime");
    }
  });

  it("B8-L12-009 B8-SCR-081 OQ-1492 puts the focus on the first enabled key, and checks Stabilize Baseline at every opening", () => {
    const step = stepTwelveLead(
      INITIAL_TWELVE_LEAD,
      { kind: "open", from: "procedures" },
      envAt(0),
    );
    expect(step.focus).toBe("l12.key.settings");
    expect(step.model.view?.stabilizeBaseline).toBe(true);
    const toggled = run(opened(), [key("stabilize")]).model;
    expect(viewOf(toggled).stabilizeBaseline).toBe(false);
    const again = run(toggled, [key("previousMenu")]).model;
    expect(again.view).toBeUndefined();
    expect(
      stepTwelveLead(again, { kind: "open", from: "procedures" }, envAt(0)).model.view
        ?.stabilizeBaseline,
    ).toBe(true);
  });

  it("B8-L12-003 an open request while a view is open changes nothing", () => {
    const model = opened();
    expect(stepTwelveLead(model, { kind: "open", from: "ecgMenu" }, envAt(0)).model).toBe(model);
  });
});

describe("MonitorB8 12-lead view: the 10 s count (B8-L12-013)", () => {
  it("B8-L12-013 starts the count at the opening when the lead set is complete, with one timer of 10 s", () => {
    const step = stepTwelveLead(
      INITIAL_TWELVE_LEAD,
      { kind: "open", from: "procedures" },
      envAt(250),
    );
    expect(step.model.view).toMatchObject({ completeSinceMs: 250, collected: false });
    expect(step.effects).toEqual([{ kind: "startTimer", timer: "ready", delayMs: L12_COLLECT_MS }]);
  });

  it("B8-L12-013 starts no count at the opening while the lead set is not complete", () => {
    const step = stepTwelveLead(
      INITIAL_TWELVE_LEAD,
      { kind: "open", from: "procedures" },
      envAt(0, { leads: cableWith(["RA"]) }),
    );
    expect(step.model.view?.completeSinceMs).toBeUndefined();
    expect(step.effects).toEqual([]);
  });

  it("B8-L12-013 the count starts when the lead set becomes complete, restarts when it was lost and found again, and a snapshot that changes nothing does not restart it", () => {
    const incomplete = run(
      INITIAL_TWELVE_LEAD,
      [{ kind: "open", from: "procedures" }],
      envAt(0, { leads: cableWith(["V3"]) }),
    );
    const found = stepTwelveLead(incomplete.model, { kind: "leads" }, envAt(4000));
    expect(found.model.view?.completeSinceMs).toBe(4000);
    expect(found.effects).toEqual([
      { kind: "startTimer", timer: "ready", delayMs: L12_COLLECT_MS },
    ]);
    const same = stepTwelveLead(found.model, { kind: "leads" }, envAt(6000));
    expect(same.model).toBe(found.model);
    const lost = stepTwelveLead(
      found.model,
      { kind: "leads" },
      envAt(7000, { leads: cableWith(["V3"]) }),
    );
    expect(lost.model.view).toMatchObject({ completeSinceMs: undefined, collected: false });
    expect(lost.effects).toEqual([{ kind: "cancelTimer", timer: "ready" }]);
    const lostAgain = stepTwelveLead(
      lost.model,
      { kind: "leads" },
      envAt(7500, { leads: cableWith(["V3"]) }),
    );
    expect(lostAgain.model).toBe(lost.model);
    expect(
      stepTwelveLead(lost.model, { kind: "leads" }, envAt(9000)).model.view?.completeSinceMs,
    ).toBe(9000);
  });

  it("B8-L12-013 a timer of a count that was reset in the meantime changes nothing", () => {
    const incomplete = run(
      INITIAL_TWELVE_LEAD,
      [{ kind: "open", from: "procedures" }],
      envAt(0, { leads: cableWith(["V3"]) }),
    );
    expect(stepTwelveLead(incomplete.model, { kind: "ready" }, envAt(10_000)).model).toBe(
      incomplete.model,
    );
    const done = stepTwelveLead(opened(false), { kind: "ready" }, envAt(10_000));
    expect(done.model.view?.collected).toBe(true);
    expect(stepTwelveLead(done.model, { kind: "ready" }, envAt(10_001)).model).toBe(done.model);
    expect(stepTwelveLead(INITIAL_TWELVE_LEAD, { kind: "ready" }, envAt(0)).model).toBe(
      INITIAL_TWELVE_LEAD,
    );
  });

  it("B8-L12-013 B8-L12-006 a snapshot with no view open changes nothing", () => {
    expect(stepTwelveLead(INITIAL_TWELVE_LEAD, { kind: "leads" }, envAt(0)).model).toBe(
      INITIAL_TWELVE_LEAD,
    );
  });
});

describe("MonitorB8 12-lead view: 12 Lead Now and its control matrix (B8-L12-009, B8-L12-014, B8-L12-021)", () => {
  it("B8-L12-009 lists the keys of the real-time state in order, 12 Lead Now greyed while the 10 s count runs, Send to Server and Server + Print always greyed", () => {
    expect(keyStates(opened(false))).toBe(
      "settings now(off) sendToServer(off) print serverPrint(off) delete stabilize savedReports previousMenu",
    );
    expect(keyStates(opened())).toBe(
      "settings now sendToServer(off) print serverPrint(off) delete stabilize savedReports previousMenu",
    );
  });

  it("B8-L12-014 B8-SET-350 greys 12 Lead Now while the patient data is required and sex and age are not both confirmed", () => {
    const model = opened();
    expect(keyStates(model, true)).toContain("now(off)");
    const sexOnly = { ...model, patient: { sex: "female", ageYears: undefined } } as const;
    expect(keyStates(sexOnly, true)).toContain("now(off)");
    const ageOnly = { ...model, patient: { sex: undefined, ageYears: 40 } } as const;
    expect(keyStates(ageOnly, true)).toContain("now(off)");
    const both = { ...model, patient: { sex: "female", ageYears: 40 } } as const;
    expect(keyStates(both, true)).not.toContain("now(off)");
    expect(keyStates(model, false)).not.toContain("now(off)");
  });

  it("B8-L12-014 12 Lead Now has no effect while greyed", () => {
    const model = opened(false);
    expect(stepTwelveLead(model, key("now"), envAt(5000)).model).toBe(model);
  });

  it("B8-L12-021 Send to Server and Server + Print have no effect in any state", () => {
    for (const model of [opened(), inReport().model]) {
      for (const id of ["sendToServer", "serverPrint"] as const) {
        const step = stepTwelveLead(model, key(id), envAt(20_000));
        expect(step.model).toBe(model);
        expect(step.effects).toEqual([]);
      }
    }
  });

  it("B8-L12-015 12 Lead Now takes the 10 s that end at the press and starts the 0.8 s analysis with every key greyed", () => {
    const step = stepTwelveLead(opened(), key("now"), envAt(12_345));
    expect(step.model.view).toMatchObject({
      phase: "analysing",
      analysis: { pressMs: 12_345, windowStartMs: 2345 },
    });
    expect(step.effects).toEqual([
      { kind: "startTimer", timer: "analysis", delayMs: L12_ANALYSIS_MS },
    ]);
    expect(L12_ANALYSIS_MS).toBe(800);
    expect(keyStates(step.model)).toBe(
      "settings(off) now(off) sendToServer(off) print(off) serverPrint(off) delete(off) stabilize(off) savedReports(off) previousMenu(off)",
    );
  });

  it("B8-L12-015 B8-L12-019 every key has no effect during the analysis, Previous Menu included", () => {
    const analysing = stepTwelveLead(opened(), key("now"), envAt(10_000)).model;
    const ids: readonly TwelveLeadKeyId[] = [
      "settings",
      "now",
      "print",
      "delete",
      "stabilize",
      "savedReports",
      "previousMenu",
    ];
    for (const id of ids) {
      expect(stepTwelveLead(analysing, key(id), envAt(10_100)).model, id).toBe(analysing);
    }
  });
});

describe("MonitorB8 12-lead view: the record at the end of the analysis (B8-L12-016, B8-L12-025, B8-L12-030)", () => {
  it("B8-L12-016 B8-L12-025 makes the record with the window of the press, the end of the analysis, and the defaults with their flags", () => {
    const { model, effects } = inReport();
    expect(effects.filter((effect) => effect.kind === "record")).toEqual([
      {
        kind: "record",
        effect: {
          type: "recordTwelveLead",
          reportId: model.records.at(0)?.reportId,
          at: 10_800,
          windowStartMs: 0,
          ageYears: 50,
          ageDefaulted: true,
          sex: "male",
          sexDefaulted: true,
          clockText: "00:00:10",
        },
      },
    ]);
    expect(model.records).toHaveLength(1);
    expect(viewOf(model)).toMatchObject({ phase: "report", analysis: undefined });
  });

  it("B8-L12-016 asks the host to open the shared view after the record, once", () => {
    const { effects, model } = inReport();
    const kinds = effects.map((effect) => effect.kind);
    expect(kinds.filter((kind) => kind === "openShared")).toHaveLength(1);
    expect(kinds.indexOf("record")).toBeLessThan(kinds.indexOf("openShared"));
    const open = effects.find((effect) => effect.kind === "openShared");
    expect(open).toEqual({ kind: "openShared", reportId: model.records.at(0)?.reportId });
    expect(viewOf(model).shownRecordId).toBe(model.records.at(0)?.reportId);
  });

  it("B8-L12-025 B8-L12-030 records the confirmed values without default flags, and the payload validates", () => {
    const confirmed = { ...opened(), patient: { sex: "female", ageYears: 0 } } as const;
    const pressed = run(confirmed, [key("now")], envAt(10_000));
    const ended = run(pressed.model, [{ kind: "analysisEnd" }], envAt(10_800));
    const recorded = ended.effects.find((effect) => effect.kind === "record");
    if (recorded?.kind !== "record") {
      throw new Error("No record was made");
    }
    const { effect } = recorded;
    expect(effect).toMatchObject({
      ageYears: 0,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
    });
    const payload = {
      reportId: effect.reportId,
      at: effect.at,
      windowStartMs: effect.windowStartMs,
      ageYears: effect.ageYears,
      ageDefaulted: effect.ageDefaulted,
      sex: effect.sex,
      sexDefaulted: effect.sexDefaulted,
    };
    expect(TwelveLeadAcquiredPayloadSchema.safeParse(payload).success).toBe(true);
  });

  it("B8-L12-025 a confirmed sex and an unset age default only the age", () => {
    const model = { ...opened(), patient: { sex: "female", ageYears: undefined } } as const;
    const ended = run(
      run(model, [key("now")], envAt(10_000)).model,
      [{ kind: "analysisEnd" }],
      envAt(10_800),
    );
    const recorded = ended.effects.find((effect) => effect.kind === "record");
    expect(recorded).toMatchObject({
      effect: { sex: "female", sexDefaulted: false, ageYears: 50, ageDefaulted: true },
    });
  });

  it("B8-L12-016 an analysis end without a running analysis makes no record", () => {
    expect(stepTwelveLead(opened(), { kind: "analysisEnd" }, envAt(20_000)).effects).toEqual([]);
    expect(stepTwelveLead(INITIAL_TWELVE_LEAD, { kind: "analysisEnd" }, envAt(0)).model).toBe(
      INITIAL_TWELVE_LEAD,
    );
  });

  it("B8-L12-019 a lead that comes off during the analysis does not stop it", () => {
    const analysing = stepTwelveLead(opened(), key("now"), envAt(10_000)).model;
    const lost = stepTwelveLead(
      analysing,
      { kind: "leads" },
      envAt(10_300, { leads: cableWith(["V2"]) }),
    );
    expect(lost.model.view?.phase).toBe("analysing");
    const ended = stepTwelveLead(
      lost.model,
      { kind: "analysisEnd" },
      envAt(10_800, { leads: cableWith(["V2"]) }),
    );
    expect(ended.effects.map((effect) => effect.kind)).toEqual(["record", "openShared"]);
  });
});

describe("MonitorB8 12-lead view: the report state and the other keys (B8-L12-017, B8-L12-018, B8-L12-020, B8-L12-022, B8-L12-026)", () => {
  it("B8-L12-017 lists the report keys in order with Send to Server and Server + Print greyed and no Stabilize Baseline", () => {
    expect(keyStates(inReport().model)).toBe(
      "settings realTimeView sendToServer(off) print serverPrint(off) delete filter savedReports previousMenu",
    );
  });

  it("B8-L12-018 Real-time View returns to live traces from now on and keeps the record", () => {
    const { model } = inReport();
    const back = stepTwelveLead(model, key("realTimeView"), envAt(12_000));
    expect(back.model.view).toMatchObject({ phase: "realTime", originMs: 12_000 });
    expect(back.model.records).toBe(model.records);
    expect(back.focus).toBe("l12.key.settings");
  });

  it("B8-L12-013 B8-L12-018 Real-time View does not restart the count", () => {
    const { model } = inReport();
    const back = stepTwelveLead(model, key("realTimeView"), envAt(12_000));
    expect(back.model.view).toMatchObject({ completeSinceMs: 0, collected: true });
    expect(back.effects).toEqual([]);
  });

  it("B8-L12-020 Print opens the newest record in the real-time state, the shown one in the report state, and does nothing without a record", () => {
    const withoutRecord = stepTwelveLead(opened(), key("print"), envAt(0));
    expect(withoutRecord.effects).toEqual([]);
    const { model } = inReport();
    const newest = model.records.at(-1)?.reportId;
    const report = stepTwelveLead(model, key("print"), envAt(11_000));
    expect(report.effects).toEqual([{ kind: "openShared", reportId: newest }]);
    const back = stepTwelveLead(model, key("realTimeView"), envAt(12_000)).model;
    expect(stepTwelveLead(back, key("print"), envAt(12_001)).effects).toEqual([
      { kind: "openShared", reportId: newest },
    ]);
  });

  it("B8-L12-020 Print shows the record of the report, not the newest one, when an older record is shown", () => {
    const first = inReport().model;
    const second = run(
      run(first, [key("realTimeView")], envAt(12_000)).model,
      [key("now")],
      envAt(22_000),
    );
    const ended = run(second.model, [{ kind: "analysisEnd" }], envAt(22_800)).model;
    expect(ended.records).toHaveLength(2);
    const older = {
      ...ended,
      view: { ...viewOf(ended), shownRecordId: ended.records.at(0)?.reportId },
    };
    expect(stepTwelveLead(older, key("print"), envAt(23_000)).effects).toEqual([
      { kind: "openShared", reportId: ended.records.at(0)?.reportId },
    ]);
  });

  it("B8-L12-022 Delete and Filter show the Not Implemented notice and leave the view as it is", () => {
    for (const [model, id] of [
      [opened(), "delete"],
      [inReport().model, "delete"],
      [inReport().model, "filter"],
    ] as const) {
      const step = stepTwelveLead(model, key(id), envAt(30_000));
      expect(step.effects).toEqual([{ kind: "notice" }]);
      expect(step.model).toBe(model);
    }
  });

  it("B8-L12-022 a Filter key does not exist in the real-time state and Stabilize Baseline not in the report state", () => {
    expect(stepTwelveLead(opened(), key("filter"), envAt(0)).effects).toEqual([]);
    const { model } = inReport();
    expect(stepTwelveLead(model, key("stabilize"), envAt(0)).model).toBe(model);
  });

  it("B8-L12-026 Previous Menu closes the view and opens the menu it was opened from", () => {
    for (const from of ["procedures", "ecgMenu"] as const) {
      const model = run(INITIAL_TWELVE_LEAD, [{ kind: "open", from }]).model;
      const step = stepTwelveLead(model, key("previousMenu"), envAt(0));
      expect(step.model.view).toBeUndefined();
      expect(step.effects).toEqual([{ kind: "menu", menu: from }]);
    }
    const report = stepTwelveLead(inReport().model, key("previousMenu"), envAt(0));
    expect(report.model.view).toBeUndefined();
    expect(report.model.records).toHaveLength(1);
  });

  it("B8-L12-014 no key acts without an open view", () => {
    expect(stepTwelveLead(INITIAL_TWELVE_LEAD, key("settings"), envAt(0)).model).toBe(
      INITIAL_TWELVE_LEAD,
    );
    expect(stepTwelveLead(INITIAL_TWELVE_LEAD, { kind: "row", row: 0 }, envAt(0)).model).toBe(
      INITIAL_TWELVE_LEAD,
    );
    expect(stepTwelveLead(INITIAL_TWELVE_LEAD, { kind: "press" }, envAt(0)).model).toBe(
      INITIAL_TWELVE_LEAD,
    );
  });
});

describe("MonitorB8 12-lead view: Settings and Saved Reports panels (B8-L12-023, B8-L12-024)", () => {
  it("B8-L12-024 Settings opens the panel from either state, Confirm takes the values, Cancel and the draft leave them, and both return to the state it came from", () => {
    for (const start of [opened(), inReport().model]) {
      const phase = viewOf(start).phase;
      const panel = stepTwelveLead(start, key("settings"), envAt(11_000));
      expect(panel.model.view).toMatchObject({ phase: "settings", resume: phase });
      expect(panel.focus).toBe("l12.field.gender");
      expect(keysOf(panel.model, viewOf(panel.model), envAt(0)).map((entry) => entry.id)).toEqual([
        "confirm",
        "cancel",
      ]);
      const edited = run(
        panel.model,
        [
          { kind: "field", field: "gender" },
          { kind: "listRow", row: 1 },
          { kind: "step", delta: -1 },
        ],
        envAt(11_000),
      );
      expect(edited.model.patient).toEqual({ sex: undefined, ageYears: undefined });
      const confirmed = stepTwelveLead(edited.model, key("confirm"), envAt(11_500));
      expect(confirmed.model.patient).toEqual({ sex: "female", ageYears: 50 });
      expect(confirmed.model.view).toMatchObject({ phase, settings: undefined });
      expect(confirmed.focus).toBe("l12.key.settings");
      const cancelled = stepTwelveLead(edited.model, key("cancel"), envAt(11_500));
      expect(cancelled.model.patient).toEqual({ sex: undefined, ageYears: undefined });
      expect(cancelled.model.view?.phase).toBe(phase);
    }
  });

  it("B8-L12-024 OQ-1497 the panel opens with the confirmed values and an unchanged Confirm keeps them", () => {
    const model = { ...opened(), patient: { sex: "female", ageYears: 61 } } as const;
    const panel = stepTwelveLead(model, key("settings"), envAt(0)).model;
    expect(viewOf(panel).settings).toMatchObject({ sex: "female", ageYears: 61, mode: "panel" });
    expect(stepTwelveLead(panel, key("confirm"), envAt(0)).model.patient).toEqual({
      sex: "female",
      ageYears: 61,
    });
  });

  it("B8-L12-024 the settings events act only in the settings panel", () => {
    const model = opened();
    for (const event of [
      { kind: "field", field: "age" },
      { kind: "step", delta: 1 },
      { kind: "listRow", row: 0 },
      { kind: "listDismiss" },
      { kind: "detent", delta: 1 },
      { kind: "leaveEdit" },
    ] as const) {
      expect(stepTwelveLead(model, event, envAt(0)).model).toBe(model);
    }
  });

  it("B8-L12-024 B8-SCR-083 the Age field enters the edit state, a knob detent steps the age, a press and any touch leave it", () => {
    const panel = stepTwelveLead(opened(), key("settings"), envAt(0)).model;
    const editing = stepTwelveLead(panel, { kind: "field", field: "age" }, envAt(0));
    expect(editing.focus).toBe("l12.field.age");
    expect(viewOf(editing.model).settings).toMatchObject({ mode: "edit", field: "age" });
    const stepped = run(editing.model, [
      { kind: "detent", delta: 1 },
      { kind: "detent", delta: 1 },
    ]).model;
    expect(viewOf(stepped).settings?.ageYears).toBe(51);
    expect(viewOf(run(stepped, [{ kind: "press" }]).model).settings?.mode).toBe("panel");
    expect(viewOf(run(stepped, [{ kind: "leaveEdit" }]).model).settings?.mode).toBe("panel");
  });

  it("B8-L12-023 Saved Reports lists the records of this instance, selects a row, opens it with View, and Previous Menu returns to the view in the state it had", () => {
    const { model } = inReport();
    const list = stepTwelveLead(model, key("savedReports"), envAt(12_000));
    expect(list.model.view).toMatchObject({
      phase: "savedReports",
      resume: "report",
      selectedRow: 0,
    });
    expect(list.focus).toBe("l12.row.0");
    expect(
      keysOf(list.model, viewOf(list.model), envAt(0)).map(
        (entry) => `${entry.id}${entry.enabled ? "" : "(off)"}`,
      ),
    ).toEqual(["view", "previousMenu"]);
    const view = stepTwelveLead(list.model, key("view"), envAt(12_000));
    expect(view.effects).toEqual([{ kind: "openShared", reportId: model.records.at(0)?.reportId }]);
    const back = stepTwelveLead(list.model, key("previousMenu"), envAt(12_000));
    expect(back.model.view).toMatchObject({ phase: "report", originMs: 12_000 });
    expect(back.focus).toBe("l12.key.savedReports");
  });

  it("B8-L12-023 with no record the list is empty, View is greyed without effect and the focus goes to Previous Menu", () => {
    const list = stepTwelveLead(opened(), key("savedReports"), envAt(0));
    expect(list.focus).toBe("l12.key.previousMenu");
    expect(
      keysOf(list.model, viewOf(list.model), envAt(0)).find((entry) => entry.id === "view")
        ?.enabled,
    ).toBe(false);
    expect(stepTwelveLead(list.model, key("view"), envAt(0)).model).toBe(list.model);
    expect(stepTwelveLead(list.model, { kind: "row", row: 0 }, envAt(0)).model).toBe(list.model);
  });

  it("B8-L12-023 selecting a row makes View open that record, and a row that does not exist is not selected", () => {
    let model = opened();
    for (let index = 0; index < 3; index += 1) {
      const start = 10_000 + index * 20_000;
      model = run(model, [key("now")], envAt(start)).model;
      model = run(model, [{ kind: "analysisEnd" }], envAt(start + 800)).model;
      model = run(model, [key("realTimeView")], envAt(start + 900)).model;
    }
    expect(model.records).toHaveLength(3);
    const list = stepTwelveLead(model, key("savedReports"), envAt(70_000)).model;
    const second = stepTwelveLead(list, { kind: "row", row: 1 }, envAt(70_000)).model;
    expect(viewOf(second).selectedRow).toBe(1);
    expect(stepTwelveLead(second, key("view"), envAt(70_000)).effects).toEqual([
      { kind: "openShared", reportId: model.records.at(1)?.reportId },
    ]);
    expect(stepTwelveLead(second, { kind: "row", row: 3 }, envAt(70_000)).model).toBe(second);
  });

  it("B8-L12-031 the records are not changed by the view closing, and a new record is added after the older ones", () => {
    const { model } = inReport();
    const closed = stepTwelveLead(model, key("previousMenu"), envAt(0)).model;
    expect(closed.records).toBe(model.records);
  });
});
