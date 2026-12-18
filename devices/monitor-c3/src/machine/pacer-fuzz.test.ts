import { describe, expect, it } from "vitest";

import { PACER_RANGES } from "../fixed-settings.js";
import { reportOf } from "../pacer/pacer-report.js";
import { click, powerOn } from "./harness.test-support.js";
import {
  NO_ECG_CABLE,
  PACER_PATIENT,
  PADS_OFF,
  changePatient,
  instructionOf,
  labelsOf,
  pacerModeRig,
  pacerOf,
  pacingPayloads,
  qrsNow,
  send,
  snapshotOf,
} from "./pacer-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { PacerState } from "../pacer/pacer-model.js";
import type { Harness } from "./harness.test-support.js";
import type { KeyName } from "./keys.js";

/** A small seeded generator (TE-04): the same seed gives the same run. */
function generator(seed: number): () => number {
  let state = seed;
  return (): number => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

/** The softkeys of the pacer panel, which most inputs of a run press. */
const SOFTKEYS: readonly KeyName[] = ["soft3", "soft4", "soft5", "soft6", "soft7"];

/** The keys that change the mode or have little effect in pacer mode; a run presses them rarely. */
const OTHER_KEYS: readonly KeyName[] = [
  "pacer",
  "monitor",
  "aed",
  "analyse",
  "manual",
  "charge",
  "shock",
  "back",
  "home",
];

const LEAD_II_OFF: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
};

const PATIENTS: readonly PatientOverrides[] = [
  PACER_PATIENT,
  PACER_PATIENT,
  PADS_OFF,
  NO_ECG_CABLE,
  LEAD_II_OFF,
  LEAD_II_OFF,
];

/** One kind of random input: it is chosen while the pick is below its limit. */
type Action = (harness: Harness, next: () => number) => void;

function pickOf<TItem>(items: readonly TItem[], fallback: TItem, next: () => number): TItem {
  return items[Math.floor(next() * items.length)] ?? fallback;
}

/** Mostly a softkey or a detent, now and then a change of the patient, a QRS, time passing or a mode key. */
const ACTIONS: readonly (readonly [number, Action])[] = [
  [
    0.35,
    (harness, next): void => {
      click(harness, pickOf(SOFTKEYS, "soft3", next));
    },
  ],
  [
    0.5,
    (harness, next): void => {
      send(harness, { type: "dial.rotate", delta: next() < 0.6 ? 1 : -1 });
    },
  ],
  [
    0.53,
    (harness): void => {
      send(harness, { type: "dial.press" });
    },
  ],
  [
    0.65,
    (harness, next): void => {
      changePatient(harness, pickOf(PATIENTS, PACER_PATIENT, next));
    },
  ],
  [
    0.72,
    (harness): void => {
      qrsNow(harness);
    },
  ],
  [
    0.76,
    (harness, next): void => {
      send(harness, { type: next() < 0.5 ? "patient.cableOff" : "patient.cableOn" });
    },
  ],
  [
    0.86,
    (harness, next): void => {
      harness.clock.advanceBy(Math.floor(next() * 3000));
    },
  ],
  [
    1,
    (harness, next): void => {
      click(harness, pickOf(OTHER_KEYS, "back", next));
    },
  ],
];

function randomInput(harness: Harness, next: () => number): void {
  if (snapshotOf(harness).context.mode !== "pacer" && next() < 0.6) {
    click(harness, "pacer");
    return;
  }
  const pick = next();
  const action = ACTIONS.find(([limit]) => pick < limit)?.[1];
  action?.(harness, next);
}

/** The facts about the values of the pacer. */
function valueFacts(pacer: PacerState): readonly (readonly [string, boolean])[] {
  const range =
    pacer.mode === "overdrive" ? PACER_RANGES.overdriveFrequency : PACER_RANGES.frequency;
  const inRange = pacer.frequency >= range.minPerMin && pacer.frequency <= range.maxPerMin;
  return [
    [
      "active exactly with an intensity",
      (pacer.therapy === "inactive") === (pacer.intensityMa === 0),
    ],
    [
      "a report exactly while active",
      (pacer.reported !== undefined) === (pacer.therapy !== "inactive"),
    ],
    [
      "the report is the state",
      pacer.reported === undefined ||
        JSON.stringify(pacer.reported) === JSON.stringify(reportOf(pacer)),
    ],
    ["the frequency in its range", inRange],
    [
      "the frequency a multiple of its step",
      pacer.mode === "overdrive" || pacer.frequency % range.stepPerMin === 0,
    ],
    ["the intensity in its range", pacer.intensityMa <= PACER_RANGES.intensity.maxMa],
    ["the FIX prompt only in a demand mode", pacer.therapy !== "ecgPrompt" || pacer.mode !== "fix"],
  ];
}

/** The facts about what the machine shows of the pacer. */
function screenFacts(harness: Harness): readonly (readonly [string, boolean])[] {
  const { context } = snapshotOf(harness);
  const pacer = pacerOf(harness);
  const technical = context.messages.technical.map((entry) => entry.key);
  const looseEcg = pacer.therapy === "ecgPrompt" || pacer.therapy === "ecgPaused";
  return [
    [
      "the panel is hidden outside pacer mode",
      (pacer.panel === "hidden") === (context.mode !== "pacer"),
    ],
    [
      "a prompt over the basic panel only",
      pacer.prompt === undefined ||
        (pacer.therapy !== "ecgPrompt" && (pacer.panel === "basic" || pacer.panel === "hidden")),
    ],
    [
      "the ECG-loss text exactly in the ECG-loss states",
      technical.includes("noEcgCablePacerAlarm") === looseEcg,
    ],
    [
      "the circuit text exactly with the circuit open",
      technical.includes("pacerCircuitOpenAlarm") === (pacer.therapy === "circuitOpen"),
    ],
    [
      "an instruction in pacer mode",
      context.mode !== "pacer" || instructionOf(harness) !== undefined,
    ],
    ["seven labels", labelsOf(harness).length === 7],
    [
      "the 12-lead ECG open only in monitoring mode without an active pacer",
      context.ecg12.phase === "closed" ||
        (context.mode === "monitoring" && pacer.therapy === "inactive"),
    ],
  ];
}

/** The facts that must hold after every input, whatever the keys did; the list names the ones that do not. */
function violations(harness: Harness): readonly string[] {
  return [...valueFacts(pacerOf(harness)), ...screenFacts(harness)]
    .filter(([, holds]) => !holds)
    .map(([name]) => name);
}

/** Runs one seeded session and notes which states of the pacer it visited. */
function run(seed: number, steps: number, visited: Set<string>, broken: string[]): Harness {
  const next = generator(seed);
  const harness = pacerModeRig();
  for (let step = 0; step < steps; step += 1) {
    if (snapshotOf(harness).matches("off")) {
      powerOn(harness);
    }
    randomInput(harness, next);
    if (snapshotOf(harness).matches("on")) {
      broken.push(
        ...violations(harness).map((name) => `seed ${String(seed)} step ${String(step)}: ${name}`),
      );
      const pacer = pacerOf(harness);
      visited.add(`therapy:${pacer.therapy}`);
      visited.add(`panel:${pacer.panel}`);
      visited.add(`prompt:${pacer.prompt?.kind ?? "none"}`);
      visited.add(`mode:${pacer.mode}`);
      visited.add(`ecg12:${snapshotOf(harness).context.ecg12.phase}`);
    }
  }
  return harness;
}

describe("the pacer under random input", () => {
  it("C3-PAC-095 C3-PAC-096 C3-L12-051 after every key, detent, change of the patient and span of time the facts of the pacer hold and the reports agree with the state; the seeded runs visit every therapy state, the panels except the placement picture, the prompts except the FIX info and every mode", () => {
    const visited = new Set<string>();
    const broken: string[] = [];
    for (const seed of [1, 7, 13, 2026, 31_337]) {
      const harness = run(seed, 700, visited, broken);
      for (const report of pacingPayloads(harness)) {
        expect(report.rateBpm).toBeGreaterThanOrEqual(30);
        expect(report.rateBpm).toBeLessThanOrEqual(300);
        expect(report.currentMa).toBeLessThanOrEqual(150);
        if (!report.on) {
          expect(report.paused).toBe(false);
        }
      }
    }
    expect(broken).toEqual([]);
    expect([...visited].toSorted()).toEqual(
      expect.arrayContaining([
        "therapy:inactive",
        "therapy:running",
        "therapy:circuitOpen",
        "therapy:paused",
        "therapy:ecgPrompt",
        "therapy:ecgPaused",
        "panel:hidden",
        "panel:basic",
        "panel:editIntensity",
        "panel:editFrequency",
        "panel:modeSelect",
        "prompt:pause",
        "prompt:off",
        "prompt:continue",
        "prompt:defib",
        "mode:fix",
        "mode:demand",
        "mode:overdrive",
        "ecg12:closed",
        "ecg12:preview.filling",
      ]),
    );
  });

  it("C3-PAC-096 the reports alternate: nothing is sent twice in a row with the same values", () => {
    let total = 0;
    for (const seed of [3, 99, 4242]) {
      const reports = pacingPayloads(run(seed, 600, new Set<string>(), []));
      total += reports.length;
      reports.slice(1).forEach((report, index) => {
        expect(report).not.toEqual(reports.at(index));
      });
    }
    expect(total).toBeGreaterThan(10);
  });
});
