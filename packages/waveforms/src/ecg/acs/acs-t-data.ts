import type { EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { coupledPulse, pulse } from "./model-data.js";

import type { TPulseSpec } from "./model-data.js";

/**
 * The T pulses of the ACS presets, as model data: what the T layer of
 * `docs/architecture/twelve-lead.md` section 4 adds to the template's T wave so that the T peak
 * targets of section 5.3 and the T rules of sections 5.4 and 6 hold. A pulse is `pulse(offset in
 * ms, width factor, [I, II, V1, V2, V3, V4, V5, V6])`: the height it gives the leads that are
 * independent in the model, in millimetres, shaped like the template's main T pulse; the other
 * limb leads follow from I and II. `coupledPulse` makes a pulse that scales with the ST value like the
 * ST layer: the acute pulses that compensate the end of a depression in V1 to V3 and
 * the pulses of the NSTE presets. The values were fitted against the measures of the preset tests
 * (`preset-readings.test-support.ts`) and are pinned by them.
 */

/** The T pulses of one preset: of its natural state, or of the stages that have any. */
export interface PresetTPulses {
  /** The pulses of a preset without stages. */
  readonly natural?: readonly TPulseSpec[];
  /** The pulses of each stage of a STEMI preset (the stage `acute` of stemiProximalLad has none: its ST layer merges the T wave). */
  readonly stages?: Readonly<Partial<Record<EcgPathologyStage, readonly TPulseSpec[]>>>;
}

export const ACS_T_PULSES: Readonly<Record<EcgPathologyPresetId, PresetTPulses>> = {
  stemiProximalLad: {
    stages: {
      hyperacute: [pulse(40, 1.15, [1.1, 0.7, 2.9, 6.2, 7.6, 6.2, 4.4, 0])],
      evolved: [pulse(20, 1, [-2.4, 1, -4.2, -6.4, -8.1, -7.4, -6.1, 0])],
      old: [pulse(0, 1, [-0.4, 0.2, -1.3, -3.8, -4.4, -3.2, -2.2, 0])],
      reperfused: [pulse(70, 1, [-2.2, 0.5, -2.8, -3.2, -3.4, -3.3, -3.1, 0])],
    },
  },
  stemiAnteroseptal: {
    stages: {
      hyperacute: [pulse(40, 1.15, [0, -0.1, 3.3, 6.4, 7.9, 6.3, -0.1, 0])],
      evolved: [pulse(20, 1, [0, -0.2, -3.8, -6.3, -7.7, -7.2, -0.3, 0])],
      old: [pulse(0, 1, [0, 0, -1.2, -3.7, -4.3, -3.2, 0, 0])],
      reperfused: [pulse(70, 1, [0, -0.2, -2.7, -3.1, -3.3, -3.3, -0.3, 0])],
    },
  },
  stemiAnterolateral: {
    stages: {
      hyperacute: [pulse(40, 1.15, [2.1, 1.05, -0.2, 6.7, 8, 6, 4.1, 2.3])],
      evolved: [pulse(20, 1, [-3.8, -1.6, -0.5, -5.8, -7.5, -7.6, -6.6, -5.2])],
      old: [pulse(0, 1, [-0.8, -0.4, -0.1, -3.6, -4.3, -3.3, -2.3, -1.4])],
      reperfused: [pulse(70, 1, [-2.2, -0.6, -1.1, -3.1, -3.3, -3.3, -3.2, -2.9])],
    },
  },
  stemiHighLateral: {
    stages: {
      hyperacute: [pulse(40, 1.15, [2.1, 1, 0, 4, -0.1, 0, -0.1, -0.1])],
      evolved: [pulse(20, 1, [-4.6, -0.8, 0, -5.4, -0.2, 0, -0.2, -0.2])],
      old: [pulse(0, 1, [-1.1, -0.3, 0, -3.5, 0, 0, 0, 0])],
      reperfused: [pulse(70, 1, [-3.1, -1.3, 0, -3, -0.3, 0, -0.2, -0.3])],
    },
  },
  stemiInferiorRca: {
    stages: {
      acute: [coupledPulse(30, 1, [0, 0, 1.3, 1.5, 1.4, 0, 0, 0])],
      hyperacute: [pulse(40, 1.15, [-0.6, 2.2, 0.2, 0.4, 0.4, 0.2, -0.1, -0.1])],
      evolved: [pulse(20, 1, [-0.5, -5.1, 0.4, 0.7, 0.7, 0.3, -0.2, -0.2])],
      old: [pulse(0, 1, [-0.2, -1.3, 0.1, 0.1, 0.1, 0, 0, 0])],
      reperfused: [
        pulse(70, 1, [-0.3, -3.1, 0, 0, 0, 0, -0.2, -0.3]),
        pulse(25, 1, [0, 0, 0.6, 0, 0, 0, 0, 0]),
      ],
    },
  },
  stemiInferiorRcaRv: {
    stages: {
      hyperacute: [pulse(40, 1.15, [-0.6, 2.2, 3.5, 0, 0.1, 0, 0, -0.1])],
      evolved: [pulse(20, 1, [-0.2, -5.1, -3.6, 0, 0.2, 0, 0, -0.1])],
      old: [pulse(0, 1, [-0.1, -1.2, -1.1, 0, 0, 0, 0, 0])],
      reperfused: [pulse(70, 1, [-0.3, -3.1, -2.7, 0, 0.3, 0, 0, -0.2])],
    },
  },
  stemiInferolateralLcx: {
    stages: {
      acute: [coupledPulse(30, 1, [0, 0, 1.65, 2.9, 2.7, 0, 0, 0])],
      hyperacute: [pulse(40, 1.15, [0.5, 2.4, 0.5, 0.8, 0.7, 0.2, 4.4, 2.2])],
      evolved: [pulse(20, 1, [-1, -5.1, 0.8, 1.4, 1.2, 0.3, -6.1, -5.4])],
      old: [pulse(0, 1, [-0.3, -1.2, 0.1, 0.2, 0.2, 0, -2.2, -1.4])],
      reperfused: [
        pulse(70, 1, [-0.4, -3.1, 0, 0, 0, 0, -3.1, -3]),
        pulse(25, 1, [0, 0, 0.6, 0, 0, 0, 0, 0]),
      ],
    },
  },
  stemiPosterior: {
    stages: {
      hyperacute: [pulse(0, 1, [0, 0, 0.5, -0.7, -1.2, 0, 0, 0])],
      acute: [coupledPulse(30, 1, [0, 0, 1.8, 2.8, 1.7, 0, 0, 0])],
      evolved: [pulse(40, 1, [0, 0, 2.4, 3, 0, 0, 0, 0])],
      old: [pulse(40, 1, [0, 0, 1, 0, 0, 0, 0, 0])],
      reperfused: [pulse(20, 1.1, [0, 0, 2.5, 3.5, 2, 0, 0, 0])],
    },
  },
  deWinter: { natural: [pulse(40, 1, [0, -0.2, 5.1, 10.7, 8.6, 6.6, 4.3, 2.4])] },
  hyperacuteT: { natural: [pulse(40, 1, [0, 0, 3.5, 7.7, 6.6, 3.7, 1.9, 0.5])] },
  wellensA: { natural: [pulse(1, 0.64, [0, 0, 0, -5.75, -7.85, -6.45, 0, 0])] },
  wellensB: { natural: [pulse(0, 1, [0, 0, -2.5, -9.2, -10.5, -9.8, -5.4, 0])] },
  // One monophasic pulse per NSTE preset: the heights give the limb and chest targets of section 5.3
  // at J + 198 ms within a few tenths of a millimetre (the pulse peaks at or shortly before it). nsteLateral and
  // diffuseSubendocardial are coupled to the ST layer: uncoupled, nsteLateral turns twice in aVF at 5 mm
  //  and the diffuse V3 dips to -0.28 mm after J + 198 ms at 5 mm. nsteInferior is not coupled: no
  // rule needs it, and coupled its inferior T would reach -16 mm at 5 mm. The offset and width of the inferior and
  // diffuse pulses are the ones with the largest margin to the turn rule (the diffuse limb heights trade 0.75 mm
  // of the target for it).
  nsteLateral: { natural: [coupledPulse(0, 1, [-2.15, -0.45, 0, 0, 0, -4.25, -3.4, -2])] },
  nsteInferior: { natural: [pulse(-12, 1, [-1.2, -2.65, 0, 0, 0, 0, 0, 0])] },
  diffuseSubendocardial: {
    natural: [coupledPulse(-6, 1.1, [-1.47, -1.86, 0, 0.86, 1.92, -2.43, -1.07, -0.15])],
  },
};
