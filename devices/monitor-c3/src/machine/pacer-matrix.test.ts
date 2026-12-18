import { describe, expect, it } from "vitest";

import { press, release } from "./harness.test-support.js";
import { KEY_NAMES } from "./keys.js";
import {
  PADS_OFF,
  changePatient,
  click,
  pacerModeRig,
  pacerOf,
  pacerRig,
  runningRig,
  send,
  snapshotOf,
} from "./pacer-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { Harness } from "./harness.test-support.js";
import type { KeyName } from "./keys.js";

/** The state of the device after an input: `mode|panel|therapy|prompt|power prompt|mode of the pacer|intensity/frequency`. */
function observe(harness: Harness): string {
  const { context } = snapshotOf(harness);
  const pacer = pacerOf(harness);
  const snapshot = snapshotOf(harness);
  let power = "none";
  if (snapshot.matches({ on: { prompt: { offPrompt: "pacer" } } })) {
    power = "offPacer";
  } else if (snapshot.matches({ on: { prompt: { offPrompt: "normal" } } })) {
    power = "off";
  }
  return [
    context.mode,
    pacer.panel,
    pacer.therapy,
    pacer.prompt?.kind ?? "-",
    power,
    pacer.mode,
    `${String(pacer.intensityMa)}/${String(pacer.frequency)}`,
  ].join("|");
}

/** The input of one column of the control matrix of 09. */
type Input = KeyName | "rotate" | "dialPress";

function apply(harness: Harness, input: Input): void {
  if (input === "rotate") {
    send(harness, { type: "dial.rotate", delta: 1 });
  } else if (input === "dialPress") {
    send(harness, { type: "dial.press" });
  } else if (input === "monitor" || input === "home" || input === "on") {
    press(harness, input);
    release(harness, input);
  } else {
    click(harness, input);
  }
}

const LEAD_II_OFF: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
};

/** A state of the pacer and the cells of its row in the matrix: the observation after each input. */
interface Row {
  readonly name: string;
  readonly make: () => Harness;
  readonly cells: Readonly<Partial<Record<Input, string>>>;
}

function selecting(field: "soft3" | "soft5"): Harness {
  const harness = pacerModeRig();
  click(harness, field);
  return harness;
}

function inPrompt(...keys: readonly KeyName[]): Harness {
  const harness = runningRig();
  for (const key of keys) {
    click(harness, key);
  }
  return harness;
}

function inactive(): Harness {
  return pacerModeRig();
}

const AED_FROM_INACTIVE = "aed|hidden|inactive|-|none|demand|0/70";
const MANUAL_FROM_INACTIVE = "manual|hidden|inactive|-|none|demand|0/70";

/** The inputs that leave the state untouched in a row: listed once per row as `same`. */
const ROWS: readonly Row[] = [
  {
    name: "placement",
    make: (): Harness => {
      const harness = pacerRig();
      click(harness, "pacer");
      return harness;
    },
    cells: {
      pacer: "monitoring|hidden|inactive|-|none|demand|0/70",
      monitor: "monitoring|hidden|inactive|-|none|demand|0/70",
      aed: AED_FROM_INACTIVE,
      analyse: AED_FROM_INACTIVE,
      manual: MANUAL_FROM_INACTIVE,
      charge: MANUAL_FROM_INACTIVE,
      shock: "pacer|placement|inactive|-|none|demand|0/70",
      on: "pacer|placement|inactive|-|off|demand|0/70",
      back: "pacer|placement|inactive|-|none|demand|0/70",
      home: "pacer|placement|inactive|-|none|demand|0/70",
      soft3: "pacer|placement|inactive|-|none|demand|0/70",
      soft4: "pacer|basic|inactive|-|none|demand|0/70",
      soft5: "pacer|placement|inactive|-|none|demand|0/70",
      soft6: "pacer|placement|inactive|-|none|demand|0/70",
      soft7: "pacer|placement|inactive|-|none|demand|0/70",
      rotate: "pacer|placement|inactive|-|none|demand|0/70",
      dialPress: "pacer|placement|inactive|-|none|demand|0/70",
    },
  },
  {
    name: "basic, inactive",
    make: inactive,
    cells: {
      pacer: "monitoring|hidden|inactive|-|none|demand|0/70",
      monitor: "monitoring|hidden|inactive|-|none|demand|0/70",
      aed: AED_FROM_INACTIVE,
      analyse: AED_FROM_INACTIVE,
      manual: MANUAL_FROM_INACTIVE,
      charge: MANUAL_FROM_INACTIVE,
      shock: "pacer|basic|inactive|-|none|demand|0/70",
      on: "pacer|basic|inactive|-|off|demand|0/70",
      back: "pacer|basic|inactive|-|none|demand|0/70",
      home: "pacer|basic|inactive|-|none|demand|0/70",
      soft3: "pacer|editIntensity|inactive|-|none|demand|0/70",
      soft4: "pacer|modeSelect|inactive|-|none|demand|0/70",
      soft5: "pacer|editFrequency|inactive|-|none|demand|0/70",
      soft6: "pacer|basic|inactive|-|none|demand|0/70",
      soft7: "pacer|basic|inactive|-|none|demand|0/70",
      rotate: "pacer|basic|inactive|-|none|demand|0/70",
      dialPress: "pacer|basic|inactive|-|none|demand|0/70",
    },
  },
  {
    name: "intensity selected",
    make: (): Harness => selecting("soft3"),
    cells: {
      pacer: "monitoring|hidden|inactive|-|none|demand|0/70",
      monitor: "monitoring|hidden|inactive|-|none|demand|0/70",
      aed: AED_FROM_INACTIVE,
      manual: MANUAL_FROM_INACTIVE,
      shock: "pacer|editIntensity|inactive|-|none|demand|0/70",
      on: "pacer|editIntensity|inactive|-|off|demand|0/70",
      back: "pacer|basic|inactive|-|none|demand|0/70",
      home: "pacer|basic|inactive|-|none|demand|0/70",
      soft3: "pacer|editIntensity|inactive|-|none|demand|0/70",
      soft4: "pacer|modeSelect|inactive|-|none|demand|0/70",
      soft5: "pacer|editFrequency|inactive|-|none|demand|0/70",
      soft6: "pacer|editIntensity|inactive|-|none|demand|0/70",
      soft7: "pacer|basic|inactive|-|none|demand|0/70",
      rotate: "pacer|editIntensity|running|-|none|demand|10/70",
      dialPress: "pacer|basic|inactive|-|none|demand|0/70",
    },
  },
  {
    name: "frequency selected",
    make: (): Harness => selecting("soft5"),
    cells: {
      pacer: "monitoring|hidden|inactive|-|none|demand|0/70",
      aed: AED_FROM_INACTIVE,
      shock: "pacer|editFrequency|inactive|-|none|demand|0/70",
      on: "pacer|editFrequency|inactive|-|off|demand|0/70",
      back: "pacer|basic|inactive|-|none|demand|0/70",
      home: "pacer|basic|inactive|-|none|demand|0/70",
      soft3: "pacer|editIntensity|inactive|-|none|demand|0/70",
      soft4: "pacer|modeSelect|inactive|-|none|demand|0/70",
      soft5: "pacer|editFrequency|inactive|-|none|demand|0/70",
      soft7: "pacer|basic|inactive|-|none|demand|0/70",
      rotate: "pacer|editFrequency|inactive|-|none|demand|0/75",
      dialPress: "pacer|basic|inactive|-|none|demand|0/70",
    },
  },
  {
    name: "mode selection",
    make: (): Harness => {
      const harness = pacerModeRig();
      click(harness, "soft4");
      return harness;
    },
    cells: {
      pacer: "monitoring|hidden|inactive|-|none|demand|0/70",
      monitor: "monitoring|hidden|inactive|-|none|demand|0/70",
      aed: AED_FROM_INACTIVE,
      manual: MANUAL_FROM_INACTIVE,
      shock: "pacer|modeSelect|inactive|-|none|demand|0/70",
      on: "pacer|modeSelect|inactive|-|off|demand|0/70",
      back: "pacer|basic|inactive|-|none|demand|0/70",
      home: "pacer|basic|inactive|-|none|demand|0/70",
      soft3: "pacer|basic|inactive|-|none|fix|0/70",
      soft4: "pacer|modeSelect|inactive|-|none|demand|0/70",
      soft5: "pacer|modeSelect|inactive|-|none|demand|0/70",
      soft7: "pacer|modeSelect|inactive|-|none|demand|0/70",
      rotate: "pacer|modeSelect|inactive|-|none|demand|0/70",
      dialPress: "pacer|modeSelect|inactive|-|none|demand|0/70",
    },
  },
  {
    name: "basic, running",
    make: runningRig,
    cells: {
      pacer: "monitoring|hidden|running|-|none|demand|10/70",
      monitor: "monitoring|hidden|running|-|none|demand|10/70",
      aed: "pacer|basic|running|defib|none|demand|10/70",
      analyse: "pacer|basic|running|defib|none|demand|10/70",
      manual: "pacer|basic|running|defib|none|demand|10/70",
      charge: "pacer|basic|running|defib|none|demand|10/70",
      shock: "pacer|basic|running|-|none|demand|10/70",
      on: "pacer|basic|running|-|offPacer|demand|10/70",
      back: "pacer|basic|running|-|none|demand|10/70",
      home: "pacer|basic|running|-|none|demand|10/70",
      soft3: "pacer|editIntensity|running|-|none|demand|10/70",
      soft4: "pacer|modeSelect|running|-|none|demand|10/70",
      soft5: "pacer|editFrequency|running|-|none|demand|10/70",
      soft6: "pacer|basic|running|pause|none|demand|10/70",
      soft7: "pacer|basic|running|off|none|demand|10/70",
      rotate: "pacer|basic|running|-|none|demand|10/70",
      dialPress: "pacer|basic|running|-|none|demand|10/70",
    },
  },
  {
    name: "basic, circuit open",
    make: (): Harness => {
      const harness = runningRig();
      changePatient(harness, PADS_OFF);
      return harness;
    },
    cells: {
      pacer: "monitoring|hidden|circuitOpen|-|none|demand|10/70",
      aed: "pacer|basic|circuitOpen|defib|none|demand|10/70",
      on: "pacer|basic|circuitOpen|-|offPacer|demand|10/70",
      soft3: "pacer|editIntensity|circuitOpen|-|none|demand|10/70",
      soft4: "pacer|modeSelect|circuitOpen|-|none|demand|10/70",
      soft5: "pacer|editFrequency|circuitOpen|-|none|demand|10/70",
      soft6: "pacer|basic|circuitOpen|pause|none|demand|10/70",
      soft7: "pacer|basic|circuitOpen|off|none|demand|10/70",
    },
  },
  {
    name: "basic, paused",
    make: (): Harness => inPrompt("soft6", "soft3"),
    cells: {
      pacer: "monitoring|hidden|paused|-|none|demand|10/70",
      monitor: "monitoring|hidden|paused|-|none|demand|10/70",
      manual: "pacer|basic|paused|defib|none|demand|10/70",
      on: "pacer|basic|paused|-|offPacer|demand|10/70",
      soft3: "pacer|basic|paused|-|none|demand|10/70",
      soft4: "pacer|basic|paused|continue|none|demand|10/70",
      soft5: "pacer|basic|paused|-|none|demand|10/70",
      soft6: "pacer|basic|paused|-|none|demand|10/70",
      soft7: "pacer|basic|paused|off|none|demand|10/70",
      rotate: "pacer|basic|paused|-|none|demand|10/70",
    },
  },
  {
    name: "basic, ECG-loss paused",
    make: (): Harness => {
      const harness = runningRig();
      changePatient(harness, LEAD_II_OFF);
      click(harness, "soft5");
      return harness;
    },
    cells: {
      pacer: "monitoring|hidden|ecgPaused|-|none|demand|10/70",
      charge: "pacer|basic|ecgPaused|defib|none|demand|10/70",
      on: "pacer|basic|ecgPaused|-|offPacer|demand|10/70",
      soft3: "pacer|basic|ecgPaused|-|none|demand|10/70",
      soft4: "pacer|basic|ecgPaused|continue|none|demand|10/70",
      soft7: "pacer|basic|ecgPaused|off|none|demand|10/70",
    },
  },
  {
    name: "FIX prompt after a loss of lead II",
    make: (): Harness => {
      const harness = runningRig();
      changePatient(harness, LEAD_II_OFF);
      return harness;
    },
    cells: {
      pacer: "monitoring|hidden|ecgPaused|-|none|demand|10/70",
      monitor: "monitoring|hidden|ecgPaused|-|none|demand|10/70",
      aed: "pacer|basic|ecgPaused|defib|none|demand|10/70",
      manual: "pacer|basic|ecgPaused|defib|none|demand|10/70",
      shock: "pacer|basic|ecgPaused|-|none|demand|10/70",
      on: "pacer|basic|ecgPaused|-|offPacer|demand|10/70",
      back: "pacer|basic|ecgPaused|-|none|demand|10/70",
      home: "pacer|basic|ecgPaused|-|none|demand|10/70",
      soft3: "pacer|basic|running|-|none|fix|10/70",
      soft4: "pacer|basic|ecgPrompt|-|none|demand|10/70",
      soft5: "pacer|basic|ecgPaused|-|none|demand|10/70",
      soft6: "pacer|basic|ecgPrompt|-|none|demand|10/70",
      rotate: "pacer|basic|ecgPaused|-|none|demand|10/70",
      dialPress: "pacer|basic|ecgPaused|-|none|demand|10/70",
    },
  },
  {
    name: "Pause pacing?",
    make: (): Harness => inPrompt("soft6"),
    cells: {
      pacer: "monitoring|hidden|running|-|none|demand|10/70",
      monitor: "monitoring|hidden|running|-|none|demand|10/70",
      aed: "pacer|basic|running|defib|none|demand|10/70",
      analyse: "pacer|basic|running|defib|none|demand|10/70",
      manual: "pacer|basic|running|defib|none|demand|10/70",
      charge: "pacer|basic|running|defib|none|demand|10/70",
      shock: "pacer|basic|running|-|none|demand|10/70",
      on: "pacer|basic|running|-|offPacer|demand|10/70",
      back: "pacer|basic|running|-|none|demand|10/70",
      home: "pacer|basic|running|-|none|demand|10/70",
      soft3: "pacer|basic|paused|-|none|demand|10/70",
      soft4: "pacer|basic|running|pause|none|demand|10/70",
      soft5: "pacer|basic|running|-|none|demand|10/70",
      soft6: "pacer|basic|running|pause|none|demand|10/70",
      soft7: "pacer|basic|running|pause|none|demand|10/70",
      rotate: "pacer|basic|running|-|none|demand|10/70",
      dialPress: "pacer|basic|running|-|none|demand|10/70",
    },
  },
  {
    name: "Continue pacing?",
    make: (): Harness => inPrompt("soft6", "soft3", "soft4"),
    cells: {
      pacer: "monitoring|hidden|paused|-|none|demand|10/70",
      aed: "pacer|basic|paused|defib|none|demand|10/70",
      on: "pacer|basic|paused|-|offPacer|demand|10/70",
      back: "pacer|basic|paused|-|none|demand|10/70",
      soft3: "pacer|basic|running|-|none|demand|10/70",
      soft5: "pacer|basic|paused|-|none|demand|10/70",
      soft7: "pacer|basic|paused|continue|none|demand|10/70",
    },
  },
  {
    name: "Switch off pacer? with Yes and No",
    make: (): Harness => inPrompt("soft7"),
    cells: {
      pacer: "monitoring|hidden|running|-|none|demand|10/70",
      manual: "pacer|basic|running|defib|none|demand|10/70",
      on: "pacer|basic|running|-|offPacer|demand|10/70",
      shock: "pacer|basic|running|-|none|demand|10/70",
      home: "pacer|basic|running|-|none|demand|10/70",
      soft3: "pacer|basic|inactive|-|none|demand|0/70",
      soft5: "pacer|basic|running|-|none|demand|10/70",
      soft6: "pacer|basic|running|off|none|demand|10/70",
      dialPress: "pacer|basic|running|-|none|demand|10/70",
    },
  },
  {
    name: "Switch off pacer? with OK and Cancel",
    make: (): Harness => inPrompt("aed"),
    cells: {
      pacer: "monitoring|hidden|running|-|none|demand|10/70",
      monitor: "monitoring|hidden|running|-|none|demand|10/70",
      aed: "pacer|basic|running|defib|none|demand|10/70",
      analyse: "pacer|basic|running|defib|none|demand|10/70",
      manual: "pacer|basic|running|defib|none|demand|10/70",
      charge: "pacer|basic|running|defib|none|demand|10/70",
      shock: "pacer|basic|running|-|none|demand|10/70",
      on: "pacer|basic|running|-|offPacer|demand|10/70",
      back: "pacer|basic|running|-|none|demand|10/70",
      home: "pacer|basic|running|-|none|demand|10/70",
      soft3: "pacer|basic|running|defib|none|demand|10/70",
      soft4: "aed|hidden|inactive|-|none|demand|0/70",
      soft5: "pacer|basic|running|defib|none|demand|10/70",
      soft7: "pacer|basic|running|-|none|demand|10/70",
      rotate: "pacer|basic|running|-|none|demand|10/70",
    },
  },
  {
    name: "monitoring mode with the pacer running",
    make: (): Harness => {
      const harness = runningRig();
      click(harness, "monitor");
      return harness;
    },
    cells: {
      pacer: "pacer|basic|running|-|none|demand|10/70",
      monitor: "monitoring|hidden|running|-|none|demand|10/70",
      aed: "monitoring|hidden|running|defib|none|demand|10/70",
      analyse: "monitoring|hidden|running|defib|none|demand|10/70",
      manual: "monitoring|hidden|running|defib|none|demand|10/70",
      charge: "monitoring|hidden|running|defib|none|demand|10/70",
      shock: "monitoring|hidden|running|-|none|demand|10/70",
      on: "monitoring|hidden|running|-|offPacer|demand|10/70",
    },
  },
];

/** Every input of the matrix, to turn the name of a cell back into the input. */
const INPUTS: readonly Input[] = [...KEY_NAMES, "rotate", "dialPress"];

describe("the control matrix of the pacer", () => {
  for (const row of ROWS) {
    for (const [name, expected] of Object.entries(row.cells)) {
      it(`C3-CTL-019 C3-CTL-057 C3-PAC-095 ${row.name}: ${name} gives ${expected}`, () => {
        const input = INPUTS.find((candidate) => candidate === name);
        if (input === undefined) {
          throw new Error(`The matrix has no input ${name}.`);
        }
        const harness = row.make();
        apply(harness, input);
        expect(observe(harness)).toBe(expected);
      });
    }
  }
});
