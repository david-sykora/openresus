import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { NO_MEASURED, NO_NIBP_VIEW, blockViewOf } from "./block-model.js";
import { layoutOf } from "./mode-layout.js";
import { ParameterBlock } from "./ParameterBlocks.js";
import { FULL, NO_ECG_BLOCK, numberAttribute, translator } from "./screen.test-support.js";
import { TYPE_CLASSES } from "./typography.js";

import type { EcgBlockContent } from "../machine/ecg-selectors.js";
import type { NibpView } from "../nibp/nibp-view.js";
import type { BlockView } from "./block-model.js";
import type { BlockSlot, LayoutInput, MonitorPara, WaveKind } from "./mode-layout.js";
import type { TypeSpec } from "./typography.js";

afterEach(cleanup);

/**
 * The cursor of a focused block (D3-SCR-046, D3-SCR-059): a 2 px outline on the focus box, which is
 * the block inset by 1 px, and a 1 px line inside it, so the rows block bottom - 1 to block bottom - 3.
 * A part whose ink reaches one of those rows is a known exception (OQ-2487).
 */
const CURSOR_ROWS = 3;

/** The depth of a descender below the baseline in em of the face `message` and of a parenthesis or slash in the face `value`. */
const MESSAGE_DESCENT_EM = 0.24;
const VALUE_DESCENT_EM = 0.158;

/** The characters of a text that reach below its baseline: Latin and Cyrillic descenders, commas, brackets. */
const DESCENDERS = /[gjpqyýQ,;()/руцщЦЩ]/u;

/** The known exceptions of OQ-2487, named by the block, the part and, for a language dependent one, the language, with the reason. */
const KNOWN_EXCEPTIONS: Readonly<Record<string, string>> = {
  "spo2Block perfusion-segment": "D3-SCR-122: the lowest segment ends at block bottom - 3",
  "nibpBlock nibp-prompt uk": "the descender of the Cyrillic у of the prompt",
};

/** The wave 2 kinds and `Monitor Para.` values that change the blocks of a layout. */
const WAVES: readonly WaveKind[] = ["ecg1", "pleth", "co2"];
const PARAS: readonly MonitorPara[] = ["spo2", "nibp", "co2", "off"];

/** The distinct blocks (id and box) of every layout of every mode. */
function distinctBlocks(): readonly BlockSlot[] {
  const found = new Map<string, BlockSlot>();
  for (const mode of ["monitor", "manual", "aed", "pacer"] as const) {
    for (const monitorPara of PARAS) {
      for (const wave2 of WAVES) {
        for (const panelOpen of [false, true]) {
          const input: LayoutInput = { mode, monitorPara, wave2, panelOpen };
          for (const slot of layoutOf(input).blocks) {
            const { left, top, right, bottom } = slot.box;
            found.set(
              `${slot.id} ${String(left)} ${String(top)} ${String(right)} ${String(bottom)}`,
              slot,
            );
          }
        }
      }
    }
  }
  return [...found.values()];
}

const KPA: MonitorD3SetupProfile = {
  ...monitorD3FactoryProfile,
  co2: { ...monitorD3FactoryProfile.co2, unit: "kPa" },
};

/** The type classes by name. */
const CLASSES: ReadonlyMap<string, TypeSpec> = new Map(Object.entries(TYPE_CLASSES));

/** The widest values of the NIBP block and the states without a result. */
const WIDEST_NIBP: Partial<NibpView> = {
  shown: { systolic: 280, diastolic: 250, mean: 260 },
  resultEpochMs: Date.UTC(2020, 7, 14, 23, 59),
  prompt: false,
};
const NIBP_STATES: readonly Partial<NibpView>[] = [
  {},
  { cuffMmHg: 280 },
  WIDEST_NIBP,
  { ...WIDEST_NIBP, cuffMmHg: 280, modeText: "auto" },
  { resultEpochMs: WIDEST_NIBP.resultEpochMs, prompt: false },
];

/** A view of a block of the layouts with the widest content and a language. */
function viewsOf(slot: BlockSlot, locale: "en" | "cs" | "uk"): readonly BlockView[] {
  const make = (
    profile: MonitorD3SetupProfile,
    ecg: Partial<EcgBlockContent>,
    measured: typeof NO_MEASURED,
    nibp: Partial<NibpView> = {},
  ): BlockView =>
    blockViewOf(slot, profile, "adult", translator(locale), { ...NO_ECG_BLOCK, ...ecg }, measured, {
      ...NO_NIBP_VIEW,
      ...nibp,
    });
  switch (slot.id) {
    case "ecgBlock":
      return [
        make(monitorD3FactoryProfile, { hr: 188, heart: true, pvcs: { value: 99 } }, NO_MEASURED),
        make(monitorD3FactoryProfile, { pvcs: { value: undefined } }, NO_MEASURED),
        make(monitorD3FactoryProfile, {}, NO_MEASURED),
      ];
    case "spo2Block":
    case "prBlock":
      return [
        make(
          monitorD3FactoryProfile,
          {},
          { ...NO_MEASURED, spo2: { value: 100, barPercent: 20 }, pr: { value: 300 } },
        ),
        make(monitorD3FactoryProfile, {}, NO_MEASURED),
      ];
    case "co2Block":
      return [monitorD3FactoryProfile, KPA].map((profile) =>
        make(profile, {}, { ...NO_MEASURED, co2: { etco2: 99, awrr: 150, fi: 99 } }),
      );
    case "nibpBlock":
      return NIBP_STATES.map((state) => make(monitorD3FactoryProfile, {}, NO_MEASURED, state));
  }
}

/** The first row below the ink of an element (its bottom edge), or `undefined` for an element that draws nothing at the bottom. */
function inkBottomOf(element: Element): number | undefined {
  if (element.tagName === "text") {
    const baseline = numberAttribute(element, "y");
    const spec = CLASSES.get(element.getAttribute("data-type") ?? "");
    if (spec === undefined) {
      return baseline;
    }
    const descent = DESCENDERS.test(element.textContent)
      ? (spec.face === "value" ? VALUE_DESCENT_EM : MESSAGE_DESCENT_EM) * spec.emPx
      : 0;
    return baseline + descent;
  }
  if (element.tagName === "rect") {
    return numberAttribute(element, "y") + numberAttribute(element, "height");
  }
  return undefined;
}

/** The names of the parts of a rendered block whose ink reaches a row of the cursor. */
function reachingCursor(slot: BlockSlot, view: BlockView): ReadonlySet<string> {
  const { container } = render(() => (
    <svg>
      <ParameterBlock view={view} colours={FULL} />
    </svg>
  ));
  const limit = slot.box.bottom - CURSOR_ROWS;
  const reached = new Set<string>();
  for (const element of container.querySelectorAll("text, rect")) {
    const bottom = inkBottomOf(element);
    if (bottom !== undefined && bottom > limit) {
      reached.add(`${slot.id} ${element.getAttribute("data-testid") ?? element.tagName}`);
    }
  }
  cleanup();
  return reached;
}

/** The parts that reach the cursor in a language: the ones that do so in English and Czech as well are named without a language, the others with it. */
function exceptionsOf(blocks: readonly BlockSlot[]): readonly string[] {
  const reached = new Map<"en" | "cs" | "uk", Set<string>>();
  for (const locale of ["en", "cs", "uk"] as const) {
    const names = new Set<string>();
    for (const slot of blocks) {
      for (const view of viewsOf(slot, locale)) {
        for (const name of reachingCursor(slot, view)) {
          names.add(name);
        }
      }
    }
    reached.set(locale, names);
  }
  const common = new Set([...(reached.get("en") ?? []), ...(reached.get("cs") ?? [])]);
  const ukrainianOnly = [...(reached.get("uk") ?? [])].filter((name) => !common.has(name));
  return [...common, ...ukrainianOnly.map((name) => `${name} uk`)].sort();
}

describe("MonitorD3 parameter blocks and the cursor (D3-SCR-046, OQ-2487)", () => {
  it("D3-SCR-046 D3-SCR-124 D3-SCR-125 D3-SCR-122 OQ-2487 no part of any block in any block height reaches the cursor rows (block bottom - 1 to bottom - 3) except the known exceptions: the lowest perfusion segment and the Ukrainian prompt of the NIBP block", () => {
    const blocks = distinctBlocks();
    expect(new Set(blocks.map((slot) => slot.box.bottom - slot.box.top + 1))).toEqual(
      new Set([93, 94, 95, 114, 115, 144, 211]),
    );
    expect(exceptionsOf(blocks)).toEqual(Object.keys(KNOWN_EXCEPTIONS).sort());
  });

  it("D3-SCR-124 OQ-2487 the digits of the PVCs value in the Monitor ECG block (y 47..139) end above the cursor: their last row is block bottom - 4", () => {
    const slot = distinctBlocks().find(
      (candidate) => candidate.id === "ecgBlock" && candidate.box.bottom - candidate.box.top === 92,
    );
    expect(slot).toBeDefined();
    if (slot === undefined) {
      return;
    }
    const view = viewsOf(slot, "en")[0];
    expect(view).toBeDefined();
    if (view === undefined) {
      return;
    }
    const { container } = render(() => (
      <svg>
        <ParameterBlock view={view} colours={FULL} />
      </svg>
    ));
    const value = container.querySelector('[data-testid="pvcs-value"]');
    expect(value).not.toBeNull();
    if (value !== null) {
      expect(numberAttribute(value, "y") - 1).toBeLessThanOrEqual(slot.box.bottom - 4);
    }
  });
});
