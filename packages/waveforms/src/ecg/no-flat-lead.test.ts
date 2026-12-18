import { describe, expect, it } from "vitest";

import { templateById } from "./beat-templates.js";
import { ECG_LEADS } from "./ecg-lead.js";
import { leadValue, templateBeat } from "./measure/beat-fixtures.test-support.js";
import { qrsPeakToPeakMv, visibleQrs } from "./measure/beat-measures.test-support.js";
import { rhythmWindow, wideRhythm } from "./measure/wide-rhythms.test-support.js";

import type { BeatKind } from "../schedule/beat-event.js";
import type { BeatTemplateId } from "./beat-template.js";
import type { WideRhythmId } from "./measure/wide-rhythms.test-support.js";

/** Smallest QRS peak to peak in every lead in millivolts (twelve-lead.md section 3). */
const MIN_PEAK_TO_PEAK_MV = 0.1;

/** How much earlier than the QRS onset the visible QRS may start, as a share of the QRS duration. */
const MAX_EARLY_START_SHARE = 0.1;

interface TemplateCase {
  readonly id: BeatTemplateId;
  /** QRS durations of the catalogue rhythms that use the template, in milliseconds. */
  readonly qrsMs: readonly number[];
}

/**
 * The beat templates and the QRS durations the catalogue draws them with (CS-07 checks the whole
 * catalogue in `tools/waveform-render`).
 */
const CASES: readonly TemplateCase[] = [
  { id: "normal", qrsMs: [80, 90, 120] },
  { id: "junctional", qrsMs: [90] },
  { id: "flutter-conducted", qrsMs: [90] },
  { id: "bundle-branch-block", qrsMs: [140] },
  { id: "right-bundle-branch-block", qrsMs: [130] },
  { id: "ventricular-tachycardia", qrsMs: [160, 180] },
  { id: "ventricular", qrsMs: [160] },
  { id: "escape", qrsMs: [120] },
  { id: "paced", qrsMs: [160] },
];

describe("no flat lead", () => {
  it.each(CASES.flatMap(({ id, qrsMs }) => qrsMs.map((value) => [id, value] as const)))(
    "gives template %s with a QRS of %i ms at least 0.1 mV peak to peak in every lead",
    (id, qrsMs) => {
      const drawn = templateBeat(templateById(id), qrsMs);

      for (const lead of ECG_LEADS) {
        expect(
          qrsPeakToPeakMv(leadValue(drawn.leads, lead), drawn.beat),
          `${id} ${lead}`,
        ).toBeGreaterThanOrEqual(MIN_PEAK_TO_PEAK_MV);
      }
    },
  );

  it.each(CASES.flatMap(({ id, qrsMs }) => qrsMs.map((value) => [id, value] as const)))(
    "starts the visible QRS of %s with a QRS of %i ms no earlier than 10 % of qrsMs before the onset",
    (id, qrsMs) => {
      const visible = visibleQrs(templateById(id), qrsMs);

      expect(visible.startMs).toBeGreaterThanOrEqual(-MAX_EARLY_START_SHARE * qrsMs);
      expect(visible.endMs).toBeGreaterThan(0);
    },
  );
});

interface RhythmCase {
  readonly id: WideRhythmId;
  /** The beat kind whose QRS is measured (the other events of the rhythm are P waves). */
  readonly kind: BeatKind;
}

/** The catalogue rhythms with ventricular wide complexes. */
const RHYTHM_CASES: readonly RhythmCase[] = [
  { id: "vt-pulse", kind: "ventricular" },
  { id: "vt-pulseless", kind: "ventricular" },
  { id: "idioventricular", kind: "ventricular" },
  { id: "av-block-3", kind: "escape" },
  { id: "paced", kind: "paced" },
];

describe("no flat lead in the wide-complex rhythms", () => {
  it.each(RHYTHM_CASES.map(({ id, kind }) => [id, kind] as const))(
    "gives every beat of %s at least 0.1 mV QRS peak to peak in every lead (10 s)",
    (id, kind) => {
      const { leads, beats } = rhythmWindow(wideRhythm(id), [kind]);

      expect(beats.length).toBeGreaterThanOrEqual(3);
      for (const lead of ECG_LEADS) {
        for (const beat of beats) {
          expect(
            qrsPeakToPeakMv(leadValue(leads, lead), beat),
            `${id} ${lead} at ${String(beat.onsetMs)}`,
          ).toBeGreaterThanOrEqual(MIN_PEAK_TO_PEAK_MV);
        }
      }
    },
  );

  it("gives polymorphic-vt a QRS peak to peak of at least 0.1 mV in every lead in every beat of 10 s (the form of WC-07 after the axis turn of VW-04)", () => {
    const { leads, beats } = rhythmWindow(wideRhythm("polymorphic-vt"), ["ventricular"]);

    expect(beats.length).toBeGreaterThan(30);
    for (const lead of ECG_LEADS) {
      for (const beat of beats) {
        expect(
          qrsPeakToPeakMv(leadValue(leads, lead), beat),
          `${lead} at ${String(beat.onsetMs)}`,
        ).toBeGreaterThanOrEqual(MIN_PEAK_TO_PEAK_MV);
      }
    }
  });
});
