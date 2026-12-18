import { describeGoldens } from "../pulse/golden-suite.test-support.js";
import { CapnogramSampleInputSchema } from "./capnogram-input.js";
import cprNoVentilation from "./golden/cpr-no-ventilation.json" with { type: "json" };
import cpr from "./golden/cpr.json" with { type: "json" };
import noPulse from "./golden/no-pulse.json" with { type: "json" };
import normal from "./golden/normal.json" with { type: "json" };
import { sampleCapnogram } from "./sample-capnogram.js";

/**
 * Golden snapshots of the capnogram: ten seconds from session time 0 at 20 Hz
 * for normal breathing, no pulse, CPR with ventilation and CPR without it.
 * The files are written by `pnpm waveforms:golden`. Tolerance: 1e-4 mmHg.
 */
describeGoldens({
  channel: "capnogram",
  inputSchema: CapnogramSampleInputSchema,
  sample: sampleCapnogram,
  tolerance: 1e-4,
  sampleCount: 200,
  names: ["normal", "no-pulse", "cpr", "cpr-no-ventilation"],
  shiftName: "normal",
  files: [normal, noPulse, cpr, cprNoVentilation],
});
