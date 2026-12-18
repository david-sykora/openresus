import { describe, expect, it } from "vitest";

import {
  OPEN_STATES,
  click,
  ecg12Of,
  dialPress,
  effectsOfType,
  lineKeysOf,
  observe,
  phaseOf,
  rotate,
  snapshotOf,
} from "./ecg12-rig.test-support.js";
import { press, release } from "./harness.test-support.js";
import { NOTICE } from "./notice-rig.test-support.js";

import type { Ecg12Phase } from "../ecg12/index.js";
import type { Harness } from "./harness.test-support.js";
import type { KeyName } from "./keys.js";

/** The inputs of the columns of the control matrix of 10. */
type Input = KeyName | "rotate" | "dialPress";

/** What a cell with an effect says: the state after it and what else changed. */
interface Expected {
  readonly phase: Ecg12Phase;
  readonly gain?: number;
  readonly lowPassHz?: number;
  readonly dialogRow?: "sex" | "age";
  readonly sex?: "male" | "female";
  /** The Not Implemented notice is shown (and nothing else is on the message line). */
  readonly notice?: true;
  /** The number of requests to open the shared view. */
  readonly openRequests?: number;
  /** The mode of the device after the key acted again (DG23). */
  readonly mode?: "aed" | "manual" | "pacer";
}

/** A cell: "-" is no effect anywhere, otherwise the expectation. */
type Cell = "-" | Expected;

/** One row of the matrix: a state and its cells in the order of the columns. */
interface Row {
  readonly state: string;
  readonly cells: readonly (readonly [Input, Cell])[];
}

function apply(harness: Harness, input: Input): void {
  if (input === "rotate") {
    rotate(harness, 1);
  } else if (input === "dialPress") {
    dialPress(harness);
  } else if (input === "on" || input === "monitor" || input === "home") {
    press(harness, input);
    release(harness, input);
  } else {
    click(harness, input);
  }
}

/** No input of the matrix opens a menu, a highlight or the NIBP interface in any region (UI01, UI05, UI24, NB01). */
function expectNoMenus(harness: Harness): void {
  const { ui, nibp } = snapshotOf(harness).context;
  expect([ui.highlight, ui.menu, ui.list, ui.softkeyMenu]).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  expect(nibp.ui).toBe("closed");
}

function expectCell(harness: Harness, cell: Expected): void {
  const ecg12 = ecg12Of(harness);
  expect(phaseOf(harness)).toBe(cell.phase);
  if (cell.gain !== undefined) {
    expect(ecg12.gain).toBe(cell.gain);
  }
  if (cell.lowPassHz !== undefined) {
    expect(ecg12.lowPassHz).toBe(cell.lowPassHz);
  }
  if (cell.dialogRow !== undefined) {
    expect(ecg12.dialogRow).toBe(cell.dialogRow);
  }
  if (cell.sex !== undefined) {
    expect(ecg12.sex).toBe(cell.sex);
  }
  if (cell.notice === true) {
    expect(lineKeysOf(harness)).toEqual([NOTICE]);
  }
  if (cell.openRequests !== undefined) {
    expect(effectsOfType(harness, "openTwelveLeadView")).toHaveLength(cell.openRequests);
  }
  if (cell.mode !== undefined) {
    expect(snapshotOf(harness).context.mode).toBe(cell.mode);
  }
}

const CLOSES: Cell = { phase: "closed" };

/** The mode keys close the 12-lead ECG and act again (DG23). */
const MODE_KEY_CELLS: readonly (readonly [Input, Cell])[] = [
  ["aed", { phase: "closed", mode: "aed" }],
  ["analyse", { phase: "closed", mode: "aed" }],
  ["manual", { phase: "closed", mode: "manual" }],
  ["charge", { phase: "closed", mode: "manual" }],
  ["pacer", { phase: "closed", mode: "pacer" }],
];

const PREVIEW_CELLS: readonly (readonly [Input, Cell])[] = [
  ["soft1", { phase: "preview.filling", gain: 2 }],
  ["soft2", { phase: "preview.filling", gain: 0.5 }],
  ["soft3", "-"],
  ["soft4", "-"],
  ["soft5", { phase: "preview.filling", lowPassHz: 40 }],
];

const SHUT_CELLS: readonly (readonly [Input, Cell])[] = [
  ["monitor", CLOSES],
  ["home", CLOSES],
  ...MODE_KEY_CELLS,
];

const DIALOG_IDLE_SOFTKEYS: readonly (readonly [Input, Cell])[] = [
  ["soft1", "-"],
  ["soft2", "-"],
  ["soft3", "-"],
  ["soft4", "-"],
  ["soft5", "-"],
];

const ROWS: readonly Row[] = [
  {
    state: "preview.filling",
    cells: [
      ...PREVIEW_CELLS,
      ["soft6", "-"],
      ["soft7", CLOSES],
      ["back", CLOSES],
      ...SHUT_CELLS,
      ["rotate", "-"],
      ["dialPress", "-"],
    ],
  },
  {
    state: "preview.ready",
    cells: [
      ...PREVIEW_CELLS,
      ["soft6", { phase: "patientData.select" }],
      ["soft7", CLOSES],
      ["back", CLOSES],
      ...SHUT_CELLS,
      ["rotate", "-"],
      ["dialPress", "-"],
    ],
  },
  {
    state: "patientData.select",
    cells: [
      ...DIALOG_IDLE_SOFTKEYS,
      ["soft6", { phase: "analysing" }],
      ["soft7", "-"],
      ["back", CLOSES],
      ...SHUT_CELLS,
      ["rotate", { phase: "patientData.select", dialogRow: "age" }],
      ["dialPress", { phase: "patientData.edit" }],
    ],
  },
  {
    state: "patientData.edit",
    cells: [
      ...DIALOG_IDLE_SOFTKEYS,
      ["soft6", { phase: "analysing" }],
      ["soft7", "-"],
      ["back", { phase: "patientData.select" }],
      ...SHUT_CELLS,
      ["rotate", { phase: "patientData.edit", sex: "female" }],
      ["dialPress", { phase: "patientData.select" }],
    ],
  },
  {
    state: "analysing",
    cells: [
      ...DIALOG_IDLE_SOFTKEYS,
      ["soft6", "-"],
      ["soft7", "-"],
      ["back", CLOSES],
      ...SHUT_CELLS,
      ["rotate", "-"],
      ["dialPress", "-"],
    ],
  },
  {
    state: "measured",
    cells: [
      ["soft1", { phase: "measured", notice: true }],
      ["soft2", "-"],
      ["soft3", { phase: "preview.filling", gain: 1, lowPassHz: 150 }],
      ["soft4", { phase: "destination.select" }],
      ["soft5", { phase: "measured", openRequests: 1 }],
      ["soft6", { phase: "measured", notice: true }],
      ["soft7", CLOSES],
      ["back", CLOSES],
      ...SHUT_CELLS,
      ["rotate", "-"],
      ["dialPress", "-"],
    ],
  },
];

describe.each(ROWS)("the control matrix of 10, row $state", (row) => {
  const state = OPEN_STATES.find((candidate) => candidate.name === row.state);

  it("the row is one of the states of the region", () => {
    expect(state).toBeDefined();
  });

  it.each(row.cells)(
    "DG03..DG24 C3-L12-016 C3-L12-047 C3-CTL-031 the input %s in the state " + row.state,
    (input, cell) => {
      const harness = state?.make();
      expect(harness).toBeDefined();
      if (harness === undefined) {
        return;
      }
      const before = observe(harness);

      apply(harness, input);

      if (cell === "-") {
        expect(observe(harness), "a cell - is no effect in any region").toEqual(before);
      } else {
        expectCell(harness, cell);
      }
      expectNoMenus(harness);
    },
  );

  it("PW15 PW21 C3-L12-049 On/Off opens Power off? over the 12-lead ECG, which keeps its state", () => {
    const harness = state?.make();
    expect(harness).toBeDefined();
    if (harness === undefined) {
      return;
    }
    const ecg12 = ecg12Of(harness);

    apply(harness, "on");

    expect(lineKeysOf(harness)).toEqual(["powerOff"]);
    expect(ecg12Of(harness)).toBe(ecg12);
  });
});
