import type { EcgPathologyPresetId } from "@openresus/protocol";

import {
  aVrBetween,
  aVrOverV1,
  biphasicTerminalNegative,
  changeAtMost,
  deepInversion,
  deeperThan,
  deepestIn,
  depressed,
  depressionInSixLeads,
  elevated,
  flatOrDownsloping,
  higherThan,
  invertedT,
  limbBelow,
  maximumIn,
  mildDepression,
  noPathologicalQ,
  noStChange,
  noStemi,
  notDepressed,
  notElevated,
  rPreserved,
  tOverQrs,
  uprightT,
  upslopingDepression,
  v3OverIii,
} from "./anchor-builders.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { Rule } from "./rule.test-support.js";

/**
 * The rules of the anchor table of `docs/architecture/twelve-lead.md` section 5.4 for each preset,
 * one rule per entry of the table; the building blocks are in `anchor-builders.test-support.ts`.
 */

const INFERIOR_LEADS: readonly EcgLead[] = ["II", "III", "aVF"];

/** The rules of the anchor table of section 5.4 for each preset. */
export const ANCHOR_RULES: Readonly<Record<EcgPathologyPresetId, readonly Rule[]>> = {
  stemiProximalLad: [
    maximumIn(["V2", "V3"]),
    elevated(["aVL", "aVR"]),
    depressed(INFERIOR_LEADS, 1),
    elevated(["V1"], 2.5),
  ],
  stemiAnteroseptal: [
    elevated(["V1", "V2", "V3", "V4"], 1),
    maximumIn(["V2", "V3"]),
    notElevated(["aVL"]),
    notDepressed(INFERIOR_LEADS),
  ],
  stemiAnterolateral: [elevated(["V2", "V3", "V4", "V5", "V6", "I", "aVL"]), mildDepression("III")],
  stemiHighLateral: [
    elevated(["I", "aVL", "V2"]),
    depressed(["III", "aVF"]),
    notElevated(["V3", "V4"]),
  ],
  stemiInferiorRca: [
    higherThan("III", "II", false),
    deeperThan("aVL", "I"),
    v3OverIii("0.50 to 1.20", (ratio) => ratio >= 0.5 && ratio <= 1.2),
  ],
  stemiInferiorRcaRv: [
    higherThan("III", "II", false),
    deeperThan("aVL", "I"),
    elevated(["V1"], 1),
    v3OverIii("below 0.50", (ratio) => ratio < 0.5),
  ],
  stemiInferolateralLcx: [
    higherThan("II", "III", true),
    elevated(["V5", "V6"]),
    depressed(["V1", "V2", "V3"]),
    v3OverIii("above 1.20", (ratio) => ratio > 1.2),
  ],
  stemiPosterior: [deepestIn("V2"), uprightT(["V1", "V2", "V3"]), limbBelow(0.5), noStemi()],
  deWinter: [upslopingDepression(), aVrBetween(0.5, 1), noStemi()],
  hyperacuteT: [
    tOverQrs(["V1", "V2", "V3", "V4"]),
    changeAtMost(0.5),
    noStemi(),
    noPathologicalQ(),
  ],
  wellensA: [
    biphasicTerminalNegative(["V2", "V3"], -1),
    noStChange(),
    rPreserved(),
    noPathologicalQ(),
  ],
  wellensB: [deepInversion(["V2", "V3"], -5), noStChange(), rPreserved(), noPathologicalQ()],
  nsteLateral: [
    flatOrDownsloping(["V4", "V5", "V6", "I", "II"]),
    elevated(["aVR"]),
    invertedT(["V4", "V5", "V6"]),
    noStemi(),
  ],
  nsteInferior: [flatOrDownsloping(INFERIOR_LEADS), invertedT(["III", "aVF"]), noStemi()],
  diffuseSubendocardial: [depressionInSixLeads(), aVrOverV1(), noStemi()],
};
