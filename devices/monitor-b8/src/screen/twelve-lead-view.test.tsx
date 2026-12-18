import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { patientWith } from "../monitoring/patient.test-support.js";
import { L12_ANALYSIS_MS, L12_COLLECT_MS } from "../twelve-lead/twelve-lead-constants.js";
import { INSTANT_PROFILE, cleanupDevices, stubBrowser, touchAt } from "../view.test-support.js";
import { CAL_TEXT_ABOVE_BASELINE_PX } from "./field-layout.js";
import { SCREEN_THEME } from "./theme.js";
import {
  BASELINE_FROM_TOP,
  CAL_BAR,
  CAL_TEXT_X,
  CELL_LEADS,
  HEADER_ICON,
  keyBoxOfSlot,
  LEAD_I_CELL,
  LEAD_LABEL,
  MESSAGE_TEXT,
  MRN_LABEL,
  NAME_LABEL,
  PX_PER_MV,
  REPORT_FILTER,
  RHYTHM_LEADS,
  TRACE_CELLS,
  VIEW_BOX,
  VIEW_TITLE,
  VIEW_TITLE_LINE,
  WAVE_FRAME,
} from "./twelve-lead-layout.js";
import {
  TWELVE_LEAD_PATIENT,
  all,
  cellCanvases,
  inView,
  keyLabels,
  one,
  openTwelveLeadDevice,
  touchSlot,
} from "./twelve-lead.test-support.js";
import { baselineOf } from "./typography.js";

beforeEach(stubBrowser);
afterEach(cleanupDevices);

const REAL_TIME_KEYS = [
  "Settings",
  "12 Lead Now*",
  "Send to Server*",
  "Print",
  "Server + Print*",
  "Delete",
  "Stabilize Baseline",
  "Saved Reports",
  "Previous Menu",
];

function texts(
  device: ReturnType<typeof openTwelveLeadDevice>,
  testId: string,
): readonly (string | null)[] {
  return all(device, testId).map((element) => element.textContent);
}

/** The `x` and `y` of a text of the view. */
function placeOf(device: ReturnType<typeof openTwelveLeadDevice>, testId: string): string[] {
  const text = one(device, testId);
  return [
    String(text?.textContent),
    String(text?.getAttribute("x")),
    String(text?.getAttribute("y")),
  ];
}

/** Checks the header of the view in a phase: no outline, the icon, the two labels without values (B8-L12-007). */
function expectHeader(
  device: ReturnType<typeof openTwelveLeadDevice>,
  phase: "realTime" | "analysing" | "report",
): void {
  expect(one(device, "twelve-lead-view")?.getAttribute("data-phase")).toBe(phase);
  const header = one(device, "twelve-lead-header");
  expect(header?.querySelectorAll("rect"), phase).toHaveLength(0);
  const icon = header?.querySelector("[data-testid='person-icon']");
  expect(icon?.getAttribute("transform"), phase).toBe(
    `translate(${String(HEADER_ICON.left)} ${String(HEADER_ICON.top)})`,
  );
  expect(icon?.getAttribute("fill"), phase).toBe(SCREEN_THEME.menuText);
  expect(placeOf(device, "twelve-lead-name"), phase).toEqual([
    "Name:",
    String(NAME_LABEL.x),
    String(baselineOf(NAME_LABEL.capTop, "field")),
  ]);
  expect(placeOf(device, "twelve-lead-mrn"), phase).toEqual([
    "MRN:",
    String(MRN_LABEL.x),
    String(baselineOf(MRN_LABEL.capTop, "field")),
  ]);
}

describe("MonitorB8 12-lead view: layout (B8-L12-005, B8-L12-007, B8-L12-008, B8-L12-009)", () => {
  it("B8-L12-005 OQ-1377 the view covers x 0..1279, y 108..856 and leaves the top strip, the lower part of the lower row and the menu bar uncovered", () => {
    const device = openTwelveLeadDevice();
    const fill = one(device, "twelve-lead-fill");
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) =>
      Number(fill?.getAttribute(name)),
    );
    expect([x, y, (x ?? 0) + (width ?? 0) - 1, (y ?? 0) + (height ?? 0) - 1]).toEqual([
      0, 108, 1279, 856,
    ]);
    expect(fill?.getAttribute("fill")).toBe(SCREEN_THEME.panelFill);
    expect(VIEW_BOX).toEqual({ left: 0, top: 108, width: 1280, height: 749 });
    expect(one(device, "menu-panel")).toBeNull();
  });

  it("B8-L12-005 B8-L12-007 no rectangle of the view lies outside x 0..1279, y 108..856: no black margin at the left and no title bar", () => {
    const device = openTwelveLeadDevice();
    expect(one(device, "twelve-lead-margin")).toBeNull();
    const view = one(device, "twelve-lead-view");
    const rects = [...(view?.querySelectorAll("rect") ?? [])];
    expect(rects.length).toBeGreaterThan(10);
    for (const rect of rects) {
      const left = Number(rect.getAttribute("x"));
      const top = Number(rect.getAttribute("y"));
      expect(left).toBeGreaterThanOrEqual(0);
      expect(top).toBeGreaterThanOrEqual(108);
      expect(left + Number(rect.getAttribute("width"))).toBeLessThanOrEqual(1280);
      expect(top + Number(rect.getAttribute("height"))).toBeLessThanOrEqual(857);
    }
    expect(rects.some((rect) => rect.getAttribute("fill") === SCREEN_THEME.panelTitleFill)).toBe(
      false,
    );
  });

  it("B8-L12-005 the windows, the alarm and information areas and the menu bar stay visible and live", () => {
    const device = openTwelveLeadDevice();
    expect(one(device, "twelve-lead-view")).not.toBeNull();
    expect(all(device, "window-limits").length).toBeGreaterThan(0);
    expect(one(device, "information-area")).not.toBeNull();
    expect(one(device, "menu-bar")).not.toBeNull();
    expect(one(device, "main-screen")).not.toBeNull();
  });

  it("B8-L12-007 shows the title 12 Lead Analysis in white with its left ink edge at x 15 (text at x 14), capitals from y 118, over a 2 px line x 0..176, y 141..142, with no title bar", () => {
    const device = openTwelveLeadDevice();
    const title = one(device, "twelve-lead-title");
    expect(title?.textContent).toBe("12 Lead Analysis");
    expect(title?.getAttribute("x")).toBe(String(VIEW_TITLE.x));
    expect(title?.getAttribute("y")).toBe(String(baselineOf(118, "menuTitle")));
    expect(title?.getAttribute("fill")).toBe(SCREEN_THEME.menuText);
    expect(title?.getAttribute("class")).toContain("menuTitle");
    const line = one(device, "twelve-lead-title-line");
    expect(["x", "y", "width", "height"].map((name) => Number(line?.getAttribute(name)))).toEqual([
      0, 141, 177, 2,
    ]);
    expect(line?.getAttribute("fill")).toBe(SCREEN_THEME.panelLine);
    expect(VIEW_TITLE_LINE.left + VIEW_TITLE_LINE.width - 1).toBe(176);
  });

  it("B8-L12-007 OQ-1488 the header has the person icon at x 205, y 135, Name: and MRN: with their left ink edges at x 224 and 203 (texts at x 222 and 201) without values, and no outline round it, in every real-time state", () => {
    const device = openTwelveLeadDevice();
    expectHeader(device, "realTime");
    device.host.clock.advanceBy(L12_COLLECT_MS);
    touchSlot(device, 1);
    expectHeader(device, "analysing");
    device.host.clock.advanceBy(L12_ANALYSIS_MS);
    expectHeader(device, "report");
  });

  it("B8-L12-007 OQ-1488 the message stands at x 506, capitals from y 161, between the two lines and without a field outline", () => {
    const device = openTwelveLeadDevice({
      patient: patientWith({ attachments: { ecgLeads: { set: "none", off: [] } } }),
    });
    const message = one(device, "twelve-lead-message");
    expect(message?.textContent).toBe("Cable off");
    expect(message?.getAttribute("x")).toBe(String(MESSAGE_TEXT.x));
    expect(message?.getAttribute("y")).toBe(String(baselineOf(MESSAGE_TEXT.capTop, "message")));
    expect(one(device, "twelve-lead-header")?.querySelectorAll("rect")).toHaveLength(0);
  });

  it("B8-L12-007 shows a waveform area with a 1 px light grey frame x 196..1254, y 281..839 on black", () => {
    const device = openTwelveLeadDevice();
    const area = one(device, "twelve-lead-area");
    const rects = [...(area?.querySelectorAll("rect") ?? [])];
    expect(rects[0]?.getAttribute("fill")).toBe("#000000");
    expect(rects[0]?.getAttribute("x")).toBe(String(WAVE_FRAME.left));
    expect(rects[0]?.getAttribute("width")).toBe(String(WAVE_FRAME.width));
    expect(rects[1]?.getAttribute("stroke")).toBe(SCREEN_THEME.waveFrame);
    expect(rects[1]?.getAttribute("stroke-width")).toBe("1");
    expect(rects[1]?.getAttribute("x")).toBe("196.5");
    expect(rects[1]?.getAttribute("y")).toBe("281.5");
    expect(SCREEN_THEME.waveFrame).toMatch(/^#[A-F0-9]{6}$/u);
  });

  it("B8-L12-008 the grid has three rows of four columns I aVR V1 V4 / II aVL V2 V5 / III aVF V3 V6 and the rhythm rows V1, II and V5, each with a lead label", () => {
    const device = openTwelveLeadDevice();
    expect(texts(device, "twelve-lead-label")).toEqual([...CELL_LEADS.flat(), ...RHYTHM_LEADS]);
    expect(texts(device, "twelve-lead-label").slice(0, 12)).toEqual([
      "I",
      "aVR",
      "V1",
      "V4",
      "II",
      "aVL",
      "V2",
      "V5",
      "III",
      "aVF",
      "V3",
      "V6",
    ]);
  });

  it("B8-L12-008 the lead labels are white at cell left + 8, capitals from row top + 18, in the type class waveLabel", () => {
    const device = openTwelveLeadDevice();
    const labels = all(device, "twelve-lead-label");
    expect(labels).toHaveLength(15);
    labels.forEach((label, index) => {
      const cell = TRACE_CELLS.at(index);
      expect(label.getAttribute("fill")).toBe("#FFFFFF");
      expect(label.getAttribute("fill")).toBe(SCREEN_THEME.menuText);
      expect(label.getAttribute("class")).toContain("waveLabel");
      expect(label.getAttribute("x")).toBe(String((cell?.box.left ?? 0) + LEAD_LABEL.x));
      expect(label.getAttribute("y")).toBe(
        String(baselineOf((cell?.box.top ?? 0) + LEAD_LABEL.capTop, "waveLabel")),
      );
    });
    expect(labels.map((label) => label.getAttribute("x")).slice(0, 4)).toEqual([
      "205",
      "469",
      "733",
      "997",
    ]);
  });

  it("B8-L12-008 every row has one 1 mV bar, 7 px wide at x 310..316 and 34 px high on the baseline, with the text 1 mV from x 324 standing on the baseline, in six rows", () => {
    const device = openTwelveLeadDevice();
    const bars = all(device, "twelve-lead-calibration");
    expect(bars).toHaveLength(6);
    const rowTops = TRACE_CELLS.filter((cell) => cell.column === 0).map((cell) => cell.box.top);
    bars.forEach((bar, row) => {
      const baseline = (rowTops.at(row) ?? 0) + BASELINE_FROM_TOP;
      expect(bar.getAttribute("x")).toBe(String(CAL_BAR.x));
      expect(bar.getAttribute("width")).toBe("7");
      expect(bar.getAttribute("height")).toBe("34");
      expect(bar.getAttribute("y")).toBe(String(baseline - PX_PER_MV));
      expect(Number(bar.getAttribute("y")) + 34 - 1).toBe(baseline - 1);
      expect(bar.getAttribute("fill")).toBe(SCREEN_THEME.calBar);
    });
    expect(bars.map((bar) => bar.getAttribute("y"))).toEqual([
      "316",
      "406",
      "496",
      "586",
      "676",
      "766",
    ]);
    expect(texts(device, "twelve-lead-calibration-text")).toEqual(
      Array.from({ length: 6 }, () => "1 mV"),
    );
    all(device, "twelve-lead-calibration-text").forEach((text, row) => {
      const baseline = (rowTops.at(row) ?? 0) + BASELINE_FROM_TOP;
      expect(text.getAttribute("x")).toBe(String(CAL_TEXT_X));
      expect(text.getAttribute("y")).toBe(String(baseline - CAL_TEXT_ABOVE_BASELINE_PX));
      expect(text.getAttribute("fill")).toBe(SCREEN_THEME.calBar);
      expect(text.getAttribute("class")).toContain("waveSub");
    });
  });

  it("B8-L12-009 the keys of the real-time state are Settings, 12 Lead Now, Send to Server, Print, Server + Print, Delete, the check box Stabilize Baseline, Saved Reports and Previous Menu, in this order", () => {
    const device = openTwelveLeadDevice();
    expect(keyLabels(device)).toEqual(REAL_TIME_KEYS);
    const chevrons = all(device, "panel-control").filter(
      (control) => control.querySelector("[data-testid='chevron']") !== null,
    );
    expect(chevrons.map((control) => control.getAttribute("data-id"))).toEqual([
      "settings",
      "savedReports",
    ]);
    const box = all(device, "panel-control").find(
      (control) => control.getAttribute("data-id") === "stabilize",
    );
    expect(box?.getAttribute("data-kind")).toBe("checkbox");
    expect(box?.querySelector("[data-testid='mark-checkbox']")?.getAttribute("data-on")).toBe(
      "true",
    );
  });

  it("B8-L12-009 B8-SCR-079 the focus outline stands on Settings after the opening", () => {
    const device = openTwelveLeadDevice();
    const focused = all(device, "panel-control").filter(
      (control) => control.getAttribute("data-focused") === "true",
    );
    expect(focused.map((control) => control.getAttribute("data-id"))).toEqual(["settings"]);
  });
});

describe("MonitorB8 12-lead view: working defaults of the geometry (OQ-1488, OQ-1495)", () => {
  it("B8-L12-009 the key column holds nine keys of 158 x 58 px at x 8, one every 77.5 px from y 163, and the last ends at y 840", () => {
    const device = openTwelveLeadDevice();
    const bodies = new Map(
      all(device, "panel-control").flatMap((control) => {
        const body = control.querySelector("[data-testid='control-body']");
        return body === null ? [] : [[control.getAttribute("data-id"), body] as const];
      }),
    );
    const places = [
      ["settings", 0, 163],
      ["print", 3, 396],
      ["delete", 5, 551],
      ["stabilize", 6, 628],
      ["savedReports", 7, 706],
      ["previousMenu", 8, 783],
    ] as const;
    for (const [id, slot, top] of places) {
      const body = bodies.get(id);
      expect([body?.getAttribute("x"), body?.getAttribute("y")], id).toEqual(["8", String(top)]);
      expect([body?.getAttribute("width"), body?.getAttribute("height")], id).toEqual([
        "158",
        "58",
      ]);
      expect(keyBoxOfSlot(slot).top).toBe(top);
    }
    expect(keyBoxOfSlot(8).top + keyBoxOfSlot(8).height - 1).toBe(840);
  });

  it("B8-L12-009 the focus outline goes round the key at x 8..165 and moves with the focus", () => {
    const device = openTwelveLeadDevice();
    const outline = inView(device, "focus-outline");
    expect(outline).toHaveLength(1);
    const box = keyBoxOfSlot(0);
    expect(
      ["x", "y", "width", "height"].map((name) => Number(outline[0]?.getAttribute(name))),
    ).toEqual([box.left + 1.5, box.top + 1.5, box.width - 3, box.height - 3]);
    expect(outline[0]?.getAttribute("stroke-width")).toBe("3");
    expect(box.left + box.width - 1).toBe(165);
  });

  it("B8-MSG-001 the texts of the 12-lead analysis show in the view (place d) and in no other place: no message box of the alarm area, no text in a window", () => {
    const device = openTwelveLeadDevice({
      patient: patientWith({ attachments: { ecgLeads: { set: "limb3", off: [] } } }),
    });
    expect(one(device, "twelve-lead-message")?.textContent).toBe("No 10 or 6 lead cable");
    expect(all(device, "message-box")).toHaveLength(0);
    const elsewhere = all(device, "main-screen").flatMap((layer) =>
      [...layer.querySelectorAll("text")]
        .filter((text) => text.closest("[data-testid='twelve-lead-view']") === null)
        .map((text) => text.textContent),
    );
    expect(elsewhere.filter((text) => text.includes("lead cable"))).toEqual([]);
  });

  it("B8-L12-017 B8-L12-024 B8-L12-023 OQ-1495 only the real-time state and the analysis show the message field, not the report state, the settings panel or Saved Reports", () => {
    const device = openTwelveLeadDevice({
      patient: patientWith({ attachments: { ecgLeads: { set: "none", off: [] } } }),
    });
    expect(one(device, "twelve-lead-message")?.textContent).toBe("Cable off");
    touchSlot(device, 0);
    expect(one(device, "twelve-lead-message")).toBeNull();
    touchSlot(device, 8);
    touchSlot(device, 7);
    expect(one(device, "twelve-lead-message")).toBeNull();
  });
});

describe("MonitorB8 12-lead view: the live traces and the message (B8-L12-010, B8-L12-012, B8-L12-013, B8-L12-014)", () => {
  it("B8-L12-010 fifteen canvases sweep, twelve cells of 264 x 90 px and three rhythm rows of 1056 x 90 px", () => {
    const device = openTwelveLeadDevice();
    const canvases = cellCanvases(device);
    expect(canvases).toHaveLength(15);
    const sizes = canvases.map(
      (canvas) => canvas.getAttribute("style")?.match(/width: (\d+)px/u)?.[1],
    );
    expect(sizes.filter((width) => width === "264")).toHaveLength(12);
    expect(sizes.filter((width) => width === "1056")).toHaveLength(3);
  });

  it("B8-L12-012 B8-L12-013 B8-L12-014 shows Please wait - collecting waveform with 12 Lead Now greyed, and at 10 s an empty field and an active key", () => {
    const device = openTwelveLeadDevice();
    expect(one(device, "twelve-lead-message")?.textContent).toBe(
      "Please wait - collecting waveform",
    );
    expect(keyLabels(device)[1]).toBe("12 Lead Now*");
    device.host.clock.advanceBy(L12_COLLECT_MS - 1);
    expect(one(device, "twelve-lead-message")).not.toBeNull();
    device.host.clock.advanceBy(1);
    expect(one(device, "twelve-lead-message")).toBeNull();
    expect(keyLabels(device)[1]).toBe("12 Lead Now");
  });

  it("B8-L12-012 shows the message of the cable: Cable off, No 10 or 6 lead cable, V leads off, 12 diagnostic leads needed", () => {
    const cases = [
      [{ set: "none", off: [] }, "Cable off"],
      [{ set: "limb5", off: [] }, "No 10 or 6 lead cable"],
      [{ set: "twelveLead", off: ["V1", "V2", "V3", "V4", "V5", "V6"] }, "V leads off"],
      [{ set: "twelveLead", off: ["LL"] }, "12 diagnostic leads needed"],
    ] as const;
    for (const [leads, text] of cases) {
      const device = openTwelveLeadDevice({
        patient: patientWith({
          attachments: { ecgLeads: { set: leads.set, off: [...leads.off] } },
        }),
      });
      expect(one(device, "twelve-lead-message")?.textContent, leads.set).toBe(text);
      cleanupDevices();
      stubBrowser();
    }
  });

  it("B8-L12-012 B8-SET-350 OQ-1496 shows Gender is not defined while the patient data is required and the red labels in the settings panel", () => {
    const device = openTwelveLeadDevice({
      setup: { ...INSTANT_PROFILE, twelveLead: { patientDataRequired: true } },
    });
    expect(one(device, "twelve-lead-message")?.textContent).toBe("Gender is not defined");
    touchSlot(device, 0);
    expect(one(device, "twelve-lead-title")?.textContent).toBe("12 Lead Settings");
    const labels = inView(device, "field-label");
    expect(labels.map((label) => label.textContent)).toEqual(["Gender", "Age"]);
    expect(labels.map((label) => label.getAttribute("fill"))).toEqual([
      SCREEN_THEME.requiredLabel,
      SCREEN_THEME.requiredLabel,
    ]);
    expect(texts(device, "list-value")).toEqual(["---"]);
    expect(texts(device, "spinner-value")).toEqual(["---"]);
  });

  it("B8-SET-350 with the setting off the labels of an unset field stay white", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 0);
    const labels = inView(device, "field-label");
    expect(labels.map((label) => label.getAttribute("fill"))).toEqual([
      SCREEN_THEME.menuText,
      SCREEN_THEME.menuText,
    ]);
  });

  it("B8-L12-024 a touch on Gender opens the list with the rows Male and Female below the field", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 0);
    expect(one(device, "panel-list")).toBeNull();
    touchAt(device, 340 + 79, 170 + 29);
    const rows = all(device, "list-row");
    expect(rows.map((row) => row.textContent)).toEqual(["Male", "Female"]);
    expect(rows.map((row) => row.getAttribute("data-selected"))).toEqual(["true", "false"]);
    touchAt(device, 340 + 79, 170 + 58 + 58 + 29);
    expect(texts(device, "list-value")).toEqual(["Female"]);
    expect(one(device, "panel-list")).toBeNull();
  });

  it("B8-L12-026 the view is gone when Previous Menu closes it, and the menu it came from shows", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 8);
    expect(one(device, "twelve-lead-view")).toBeNull();
    expect(one(device, "menu-panel")?.getAttribute("data-menu")).toBe("procedures");
    expect(TWELVE_LEAD_PATIENT.attachments.ecgLeads.set).toBe("twelveLead");
  });
});

describe("MonitorB8 12-lead view: the analysis and the report state (B8-L12-015, B8-L12-017)", () => {
  function analysing(): ReturnType<typeof openTwelveLeadDevice> {
    const device = openTwelveLeadDevice();
    device.host.clock.advanceBy(L12_COLLECT_MS);
    touchSlot(device, 1);
    return device;
  }

  it("B8-L12-015 every trace stands still except lead I, which keeps sweeping, and every key is greyed", () => {
    const device = analysing();
    expect(one(device, "twelve-lead-view")?.getAttribute("data-phase")).toBe("analysing");
    const still = all(device, "twelve-lead-trace");
    expect(still).toHaveLength(14);
    expect(
      still.some(
        (trace) =>
          trace.getAttribute("data-lead") === "I" && trace.getAttribute("data-kind") === "cell",
      ),
    ).toBe(false);
    const live = cellCanvases(device);
    expect(live).toHaveLength(1);
    expect(live[0]?.getAttribute("style")).toContain(`left: ${String(LEAD_I_CELL.box.left)}px`);
    expect(live[0]?.getAttribute("style")).toContain("width: 264px");
    expect(keyLabels(device)).toEqual(
      REAL_TIME_KEYS.map((label) => (label.endsWith("*") ? label : `${label}*`)),
    );
  });

  it("B8-L12-017 the report state shows the 10 s of the record, still, in the grid, with Diagnostic (0.56 - 150 Hz) inside the frame and the report keys", () => {
    const device = analysing();
    device.host.clock.advanceBy(L12_ANALYSIS_MS);
    expect(one(device, "twelve-lead-view")?.getAttribute("data-phase")).toBe("report");
    expect(all(device, "twelve-lead-trace")).toHaveLength(15);
    expect(cellCanvases(device)).toHaveLength(0);
    const filter = one(device, "twelve-lead-report-filter");
    expect(filter?.textContent).toBe("Diagnostic (0.56 - 150 Hz)");
    expect(filter?.getAttribute("x")).toBe(String(REPORT_FILTER.centreX));
    expect(filter?.getAttribute("text-anchor")).toBe("middle");
    expect(filter?.getAttribute("y")).toBe(String(baselineOf(815, "field")));
    expect(filter?.getAttribute("fill")).toBe(SCREEN_THEME.calBar);
    expect(keyLabels(device)).toEqual([
      "Settings",
      "Real-time View",
      "Send to Server*",
      "Print",
      "Server + Print*",
      "Delete",
      "Filter",
      "Saved Reports",
      "Previous Menu",
    ]);
    expect(texts(device, "twelve-lead-name")).toEqual(["Name:"]);
    expect(one(device, "twelve-lead-message")).toBeNull();
  });

  it("B8-L12-017 the traces of the report are drawn in the colour ecg, each as one polyline over its box, and they are not the flat line", () => {
    const device = analysing();
    device.host.clock.advanceBy(L12_ANALYSIS_MS);
    const traces = all(device, "twelve-lead-trace");
    for (const trace of traces) {
      expect(trace.getAttribute("stroke")).toBe(SCREEN_THEME.ecg);
    }
    const ys = (trace: Element | undefined): Set<string> =>
      new Set(
        (trace?.getAttribute("points") ?? "").split(" ").map((point) => point.split(",")[1] ?? ""),
      );
    const rhythmII = traces.find(
      (trace) =>
        trace.getAttribute("data-kind") === "rhythm" && trace.getAttribute("data-lead") === "II",
    );
    expect(ys(rhythmII).size).toBeGreaterThan(3);
  });
});
