import { describeGoldens } from "../pulse/golden-suite.test-support.js";
import cpr from "./golden/cpr.json" with { type: "json" };
import noPulse from "./golden/no-pulse.json" with { type: "json" };
import normal from "./golden/normal.json" with { type: "json" };
import pacedCapture from "./golden/paced-capture.json" with { type: "json" };
import { PlethSampleInputSchema } from "./pleth-input.js";
import { samplePleth } from "./sample-pleth.js";

/**
 * Golden snapshots of the pleth: ten seconds from session time 0 at 100 Hz.
 * The files are written by `pnpm waveforms:golden` (`tools/waveform-render`);
 * the descriptor of each query is stored in its file, so the engine does not
 * depend on the physiology package. Tolerance: 1e-5 percent of perfusion index.
 */
describeGoldens({
  channel: "pleth",
  inputSchema: PlethSampleInputSchema,
  sample: samplePleth,
  tolerance: 1e-5,
  sampleCount: 1000,
  names: ["normal", "no-pulse", "cpr", "paced-capture"],
  shiftName: "normal",
  files: [normal, noPulse, cpr, pacedCapture],
});
