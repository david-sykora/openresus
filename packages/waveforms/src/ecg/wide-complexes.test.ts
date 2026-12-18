import { describe, expect, it } from "vitest";

import { rhythmOf } from "../schedule/fixtures.test-support.js";
import { TWIST_AXIS, drawBeat } from "./beat-render.js";
import { templateById } from "./beat-templates.js";
import { fixtureNamed, sampleWindow } from "./ecg-fixtures.test-support.js";
import { ECG_LEADS } from "./ecg-lead.js";
import { projectOnLead, rotateAboutAxis } from "./heart-vector.js";
import { leadRecord, leadValue, templateBeat } from "./measure/beat-fixtures.test-support.js";
import {
  localExtrema,
  measureLead,
  qrsPeakToPeakMv,
  qrsSpanOf,
  stLevelMv,
  visibleQrs,
} from "./measure/beat-measures.test-support.js";
import {
  frontalQrsAxisDeg,
  isQrsPulse,
  netQrsMvMs,
  tWaveMvMs,
} from "./measure/net-qrs.test-support.js";
import { absPearson, rhythmWindow, wideRhythm } from "./measure/wide-rhythms.test-support.js";
import {
  breaksDiscordantT,
  isNarrowLead,
  narrowLeadReading,
} from "./measure/wide-shape.test-support.js";
import { PACE_PULSE_WIDTH_MS, PACE_SPIKE_MV, PACED_QRS_ONSET_MS } from "./pacing.js";
import { axisTurnFor, createRhythmModel } from "./rhythm-model.js";
import { createVectorBuffer, projectBuffer } from "./vector-buffer.js";

import type { BeatKind } from "../schedule/beat-event.js";
import type { BeatTemplate, BeatTemplateId } from "./beat-template.js";
import type { EcgLead } from "./ecg-lead.js";
import type { HeartVector } from "./heart-vector.js";
import type { LeadMeasures } from "./measure/beat-measures.test-support.js";
import type { WideRhythmId } from "./measure/wide-rhythms.test-support.js";

/**
 * WC-01 and WC-03 to WC-07: the wide complexes of ventricular origin in all twelve
 * leads, measured on the beat templates (`templateBeat`, 1000 Hz, one beat at a one second
 * interval) and on the catalogue rhythms (10 s windows at 500 Hz).
 */

/** QRS durations of the catalogue rhythms that draw the template (ms). */
const VT_QRS_MS: readonly number[] = [160, 180];
const IDIOVENTRICULAR_QRS_MS = 160;
const ESCAPE_QRS_MS = 120;
const PACED_QRS_MS = 160;

/** Leads whose absolute correlation with lead II must stay below this to count as different. */
const DIFFERENT_BELOW = 0.95;

interface Beat {
  readonly template: BeatTemplate;
  readonly measures: Readonly<Record<EcgLead, LeadMeasures>>;
  readonly qrsSpans: Readonly<Record<EcgLead, readonly number[]>>;
  readonly qrsMs: number;
}

function beatOf(id: BeatTemplateId, qrsMs: number): Beat {
  const template = templateById(id);
  const drawn = templateBeat(template, qrsMs);
  return {
    template,
    qrsMs,
    measures: leadRecord((lead) =>
      measureLead(leadValue(drawn.leads, lead), drawn.beat, drawn.tEndMs),
    ),
    qrsSpans: leadRecord((lead) => qrsSpanOf(leadValue(drawn.leads, lead), drawn.beat).values),
  };
}

function net(beat: Beat, lead: EcgLead): number {
  return netQrsMvMs(beat.template, lead, beat.qrsMs);
}

/** Time in milliseconds (1 ms samples) for which a deflection stays at or above half of its peak. */
function halfMaximumWidthMs(values: readonly number[]): number {
  const peak = Math.max(...values);
  return values.filter((value) => value >= peak / 2).length;
}

/** Leads in which the net QRS is at least 10 % of the largest one: the T wave must point against it there. */
function discordantProblems(beat: Beat): readonly string[] {
  const largest = Math.max(...ECG_LEADS.map((lead) => Math.abs(net(beat, lead))));
  return ECG_LEADS.filter((lead) => {
    const qrs = net(beat, lead);
    return Math.abs(qrs) >= 0.1 * largest && qrs * tWaveMvMs(beat.template, lead) >= 0;
  });
}

/** Three numbers: a vector product. */
type Triple = readonly [number, number, number];

function crossProduct(first: HeartVector, second: HeartVector): Triple {
  return [
    first.y * second.z - first.z * second.y,
    first.z * second.x - first.x * second.z,
    first.x * second.y - first.y * second.x,
  ];
}

describe("WC-01 monomorphic ventricular tachycardia in twelve leads", () => {
  describe.each(VT_QRS_MS.map((qrsMs) => [qrsMs] as const))("QRS %i ms", (qrsMs) => {
    const beat = beatOf("ventricular-tachycardia", qrsMs);

    it("WC-01 is a loop of two or three QRS pulses plus one discordant T pulse", () => {
      const qrsPulses = beat.template.pulses.filter(isQrsPulse);

      expect(qrsPulses.length).toBeGreaterThanOrEqual(2);
      expect(qrsPulses.length).toBeLessThanOrEqual(3);
      expect(beat.template.pulses.filter((pulse) => pulse.wave === "t")).toHaveLength(1);
      expect(discordantProblems(beat)).toEqual([]);
    });

    it("WC-01 turns in 3-D: the successive QRS vectors have cross products of one sense and a real area", () => {
      const vectors = beat.template.pulses.filter(isQrsPulse).map((pulse) => pulse.vector);
      const crosses = vectors.slice(1).map((vector, index) => {
        const { [index]: before } = vectors;
        return crossProduct(before ?? vector, vector);
      });
      const area = crosses.reduce<Triple>(
        (sum, cross) => [sum[0] + cross[0], sum[1] + cross[1], sum[2] + cross[2]],
        [0, 0, 0],
      );
      const areaLength = Math.hypot(...area);

      expect(areaLength).toBeGreaterThan(0.1);
      for (const cross of crosses) {
        expect(cross[0] * area[0] + cross[1] * area[1] + cross[2] * area[2]).toBeGreaterThan(0);
      }
    });

    it("WC-01 has a frontal QRS axis between -60 and -120 degrees (left superior)", () => {
      const axis = frontalQrsAxisDeg(beat.template, qrsMs);

      expect(axis).toBeLessThanOrEqual(-60);
      expect(axis).toBeGreaterThanOrEqual(-120);
    });

    it("WC-01 is net negative in II, III and aVF and net positive in aVR and V1", () => {
      for (const lead of ["II", "III", "aVF"] as const) {
        expect(net(beat, lead), lead).toBeLessThan(0);
      }
      expect(net(beat, "aVR")).toBeGreaterThan(0);
      expect(net(beat, "V1")).toBeGreaterThan(0);
    });

    it("WC-01 draws an R/S ratio below 1 in V6", () => {
      const { rMv, sMv } = beat.measures.V6;

      expect(sMv).toBeLessThan(0);
      expect(rMv / -sMv).toBeLessThan(1);
    });
  });

  it.each([["vt-pulse"], ["vt-pulseless"]] as const)(
    "WC-01 shows leads that differ: at least 8 of 11 leads correlate below 0.95 with lead II in %s (10 s)",
    (id) => {
      const { leads } = rhythmWindow(wideRhythm(id), ["ventricular"]);
      const differing = ECG_LEADS.filter((lead) => lead !== "II").filter(
        (lead) => absPearson(leadValue(leads, lead).samples, leads.II.samples) < DIFFERENT_BELOW,
      );

      expect(differing.length).toBeGreaterThanOrEqual(8);
    },
  );

  it("WC-01 is drawn for the rhythms vt-pulse and vt-pulseless from the template ventricular-tachycardia", () => {
    for (const id of ["vt-pulse", "vt-pulseless"] as const) {
      const rhythm = wideRhythm(id);
      const model = createRhythmModel(rhythm);

      expect(model.generator.id).toBe("ventricular");
      expect(rhythm.rateBpm ?? 0).toBeGreaterThanOrEqual(100);
    }
  });
});

/** The wide templates with the QRS durations of the catalogue rhythms that use them. */
const WIDE_CASES: readonly (readonly [BeatTemplateId, number])[] = [
  ["ventricular-tachycardia", 160],
  ["ventricular-tachycardia", 180],
  ["ventricular", IDIOVENTRICULAR_QRS_MS],
  ["escape", ESCAPE_QRS_MS],
  ["paced", PACED_QRS_MS],
];

describe("WC-03 visible QRS width of the wide templates", () => {
  const CASES = WIDE_CASES;

  it.each(CASES)("WC-03 shows %s with a QRS of %i ms within 10 %% of qrsMs", (id, qrsMs) => {
    const visible = visibleQrs(templateById(id), qrsMs);

    expect(visible.widthMs).toBeGreaterThanOrEqual(0.9 * qrsMs);
    expect(visible.widthMs).toBeLessThanOrEqual(1.1 * qrsMs);
  });

  it.each(CASES)(
    "WC-03 starts the visible QRS of %s with a QRS of %i ms no earlier than 10 %% of qrsMs before the onset",
    (id, qrsMs) => {
      const visible = visibleQrs(templateById(id), qrsMs);

      expect(visible.startMs).toBeGreaterThanOrEqual(-0.1 * qrsMs);
      expect(visible.endMs).toBeGreaterThan(0);
    },
  );
});

describe("WC-03 no step after J in the wide templates", () => {
  it.each(WIDE_CASES)(
    "WC-03 moves the level of %s with a QRS of %i ms by less than 0.05 mV from J to J + 8 ms in every lead",
    (id, qrsMs) => {
      const drawn = templateBeat(templateById(id), qrsMs);

      for (const lead of ECG_LEADS) {
        const signal = leadValue(drawn.leads, lead);
        expect(
          Math.abs(stLevelMv(signal, drawn.beat, 8) - stLevelMv(signal, drawn.beat, 0)),
          lead,
        ).toBeLessThan(0.05);
      }
    },
  );
});

describe("WC-04 idioventricular beats (template ventricular)", () => {
  const beat = beatOf("ventricular", IDIOVENTRICULAR_QRS_MS);

  it("WC-04 has an inferior frontal axis between +60 and +100 degrees", () => {
    const axis = frontalQrsAxisDeg(beat.template, IDIOVENTRICULAR_QRS_MS);

    expect(axis).toBeGreaterThanOrEqual(60);
    expect(axis).toBeLessThanOrEqual(100);
  });

  it("WC-04 draws QS or rS in V1 (r below 0.1 mV, S of at least 0.3 mV)", () => {
    const { V1: measures } = beat.measures;

    expect(measures.isQs || measures.rMv < 0.1).toBe(true);
    expect(measures.sMv).toBeLessThan(-0.3);
  });

  it.each(["V6", "II", "III", "aVF"] as const)("WC-04 draws a broad R in lead %s", (lead) => {
    const { [lead]: measures } = beat.measures;
    const { [lead]: values } = beat.qrsSpans;

    expect(measures.rMv).toBeGreaterThan(0.2);
    expect(halfMaximumWidthMs(values)).toBeGreaterThanOrEqual(0.35 * IDIOVENTRICULAR_QRS_MS);
  });

  it("WC-04 has a T wave that points against the QRS in every lead and an isoelectric segment before it", () => {
    expect(discordantProblems(beat)).toEqual([]);
    expect(beat.measures.II.t.peakMv).toBeLessThan(-0.15);
    expect(Math.abs(beat.measures.II.stJMv)).toBeLessThan(0.1);
  });
});

describe("WC-05 escape beats (template escape)", () => {
  const ventricularPulses = (id: BeatTemplateId): TemplateOf =>
    templateById(id).pulses.filter((pulse) => pulse.wave !== "p");
  type TemplateOf = readonly BeatTemplate["pulses"][number][];

  it("WC-05 is the QRS and T pulses of the right bundle-branch block, without its P wave", () => {
    expect(templateById("escape").pulses).toEqual(ventricularPulses("right-bundle-branch-block"));
    expect(templateById("escape").pulses.some((pulse) => pulse.wave === "p")).toBe(false);
  });

  describe("at 120 ms", () => {
    const beat = beatOf("escape", ESCAPE_QRS_MS);

    it("WC-05 shows a visible QRS width of 120 to 140 ms (the first criterion)", () => {
      const visible = visibleQrs(templateById("escape"), ESCAPE_QRS_MS);

      expect(visible.widthMs).toBeGreaterThanOrEqual(120);
      expect(visible.widthMs).toBeLessThanOrEqual(140);
    });

    it("WC-05 draws rsR' in V1 with R' taller than r and no Q", () => {
      const extrema = localExtrema(beat.qrsSpans.V1);
      const first = extrema.find((entry) => entry.kind === "max");
      const last = extrema.filter((entry) => entry.kind === "max").at(-1);

      expect(first?.value).toBeGreaterThan(0.1);
      expect(last?.value).toBeGreaterThan(1.3 * (first?.value ?? Infinity));
      expect(last?.value).toBeGreaterThan(0.6);
      expect(beat.measures.V1.q).toBeUndefined();
      expect(beat.measures.V1.sMv).toBeLessThan(-0.3);
    });

    it("WC-05 draws a wide S of at least 40 ms in I and V6 and keeps the septal q there", () => {
      for (const lead of ["I", "V6"] as const) {
        const { [lead]: measures } = beat.measures;

        expect(measures.sDurationMs, lead).toBeGreaterThanOrEqual(40);
        expect(measures.sMv, lead).toBeLessThan(-0.15);
        expect(measures.q?.depthMv ?? 0, lead).toBeGreaterThanOrEqual(0.02);
        expect(measures.q?.durationMs ?? Infinity, lead).toBeLessThan(30);
      }
    });

    it("WC-05 shows T negative in V1 and V2 and upright in I and V4 to V6", () => {
      expect(beat.measures.V1.t.peakMv).toBeLessThan(-0.1);
      expect(beat.measures.V2.t.peakMv).toBeLessThan(-0.1);
      for (const lead of ["I", "V4", "V5", "V6"] as const) {
        expect(leadValue(beat.measures, lead).t.peakMv, lead).toBeGreaterThan(0.1);
      }
    });
  });

  it("WC-05 draws the escape beats of the rhythm av-block-3 with this template", () => {
    const rhythm = wideRhythm("av-block-3");
    const { beats } = rhythmWindow(rhythm, ["escape"]);

    expect(createRhythmModel(rhythm).generator.id).toBe("av-block-3");
    expect(beats.length).toBeGreaterThanOrEqual(3);
    for (const beat of beats) {
      expect(beat.qrsMs).toBe(ESCAPE_QRS_MS);
    }
  });
});

describe("WC-06 paced complexes (template paced)", () => {
  const beat = beatOf("paced", PACED_QRS_MS);

  it("WC-06 has a left superior frontal axis between -30 and -90 degrees", () => {
    const axis = frontalQrsAxisDeg(beat.template, PACED_QRS_MS);

    expect(axis).toBeLessThanOrEqual(-30);
    expect(axis).toBeGreaterThanOrEqual(-90);
  });

  it("WC-06 draws QS in V1 and V2", () => {
    for (const lead of ["V1", "V2"] as const) {
      expect(leadValue(beat.measures, lead).isQs, lead).toBe(true);
      expect(leadValue(beat.measures, lead).sMv, lead).toBeLessThan(-0.3);
    }
  });

  it("WC-06 is net positive in I and aVL and net negative in II, III and aVF", () => {
    for (const lead of ["I", "aVL"] as const) {
      expect(net(beat, lead), lead).toBeGreaterThan(0);
    }
    for (const lead of ["II", "III", "aVF"] as const) {
      expect(net(beat, lead), lead).toBeLessThan(0);
    }
  });

  it("WC-06 has a T wave that points against the QRS (discordant ST-T) and no step after J", () => {
    expect(discordantProblems(beat)).toEqual([]);
    expect(beat.measures.II.t.peakMv).toBeGreaterThan(0.15);
    for (const lead of ECG_LEADS) {
      expect(Math.abs(leadValue(beat.measures, lead).stJMv), lead).toBeLessThan(0.1);
    }
  });

  describe("with a capturing pace pulse", () => {
    const pulseMs = 1000;
    const rhythm = rhythmOf(fixtureNamed("asystole"), 5);
    const pacing = { pulseTimesMs: [pulseMs], currentMa: 80, captureThresholdMa: 60 };

    function atMs(lead: EcgLead, timeMs: number): number {
      return sampleWindow(rhythm, 0, 2000, lead, { overlays: { pacing } }).at(timeMs / 4) ?? 0;
    }

    it("WC-06 keeps the spike of 2 mV and 20 ms in every lead", () => {
      for (const lead of ECG_LEADS) {
        expect(atMs(lead, pulseMs + 4), lead).toBeGreaterThan(PACE_SPIKE_MV - 0.1);
        expect(atMs(lead, pulseMs + 16), lead).toBeGreaterThan(PACE_SPIKE_MV - 0.1);
        expect(Math.abs(atMs(lead, pulseMs + PACE_PULSE_WIDTH_MS + 4)), lead).toBeLessThan(0.1);
      }
    });

    it("WC-06 starts the paced QRS 40 ms after the pulse and draws it in every lead", () => {
      expect(PACED_QRS_ONSET_MS).toBe(40);
      for (const lead of ECG_LEADS) {
        const samples = Array.from(sampleWindow(rhythm, 0, 2000, lead, { overlays: { pacing } }));
        const before = samples.slice((pulseMs + PACE_PULSE_WIDTH_MS) / 4, (pulseMs + 30) / 4);
        const during = samples.slice((pulseMs + 40) / 4, (pulseMs + 40 + PACED_QRS_MS) / 4);

        expect(Math.max(...before.map(Math.abs)), lead).toBeLessThan(0.1);
        expect(Math.max(...during) - Math.min(...during), lead).toBeGreaterThanOrEqual(0.1);
      }
    });
  });
});

describe("WC-07 polymorphic ventricular tachycardia", () => {
  const rhythm = wideRhythm("polymorphic-vt");
  const generator = createRhythmModel(rhythm).generator;
  const cycle = generator.id === "polymorphic-vt" ? generator.params.twistCycleBeats : 0;

  it("VW-04 WC-07 rotates beat n about the twist axis by 360 x (n mod cycle) / cycle degrees", () => {
    expect(cycle).toBe(10);
    for (const beatIndex of [0, 1, 4, 9, 10, 11, 27]) {
      expect(axisTurnFor(generator, beatIndex)).toEqual({
        angleDeg: (360 * (beatIndex % cycle)) / cycle,
      });
    }
  });

  it("VW-04 uses the unit axis (0, 0.7071, 0.7071), between inferior and anterior", () => {
    expect(TWIST_AXIS.x).toBe(0);
    expect(TWIST_AXIS.y).toBeCloseTo(0.7071, 4);
    expect(TWIST_AXIS.z).toBeCloseTo(0.7071, 4);
    expect(Math.hypot(TWIST_AXIS.x, TWIST_AXIS.y, TWIST_AXIS.z)).toBeCloseTo(1, 12);
  });

  it("WC-07 does not twist any other rhythm", () => {
    for (const id of ["vt-pulse", "idioventricular", "paced", "av-block-3"] as const) {
      expect(axisTurnFor(createRhythmModel(wideRhythm(id)).generator, 7)).toBeUndefined();
    }
  });

  it("VW-04 WC-07 draws a turned beat as the VT complex with every vector rotated about the twist axis", () => {
    const template = templateById("ventricular-tachycardia");
    const count = 800;
    const grid = { startMs: 0, stepMs: 1, count };
    const turned = createVectorBuffer(count);
    const rotated = createVectorBuffer(count);
    const base = { atMs: 100, qrsMs: 180, intervalMs: 300, scale: 1, part: "whole" } as const;

    drawBeat(turned, grid, { ...base, template, axisTurn: { angleDeg: 108 } });
    drawBeat(rotated, grid, {
      ...base,
      template: {
        id: template.id,
        pulses: template.pulses.map((pulse) => ({
          ...pulse,
          vector: rotateAboutAxis(pulse.vector, TWIST_AXIS, 108),
        })),
      },
    });

    for (const lead of ECG_LEADS) {
      const one = projectBuffer(turned, lead);
      const other = projectBuffer(rotated, lead);
      for (let index = 0; index < count; index += 1) {
        expect(Math.abs((one.at(index) ?? 0) - (other.at(index) ?? 0)), lead).toBeLessThan(1e-9);
      }
    }
  });

  it("VW-04 WC-07 shows a QRS peak to peak of at least 0.1 mV in every lead in every beat of 10 s", () => {
    const { leads, beats } = rhythmWindow(rhythm, ["ventricular"]);

    expect(beats.length).toBeGreaterThan(30);
    for (const lead of ECG_LEADS) {
      const smallest = Math.min(
        ...beats.map((beat) => qrsPeakToPeakMv(leadValue(leads, lead), beat)),
      );
      expect(smallest, lead).toBeGreaterThanOrEqual(0.1);
    }
  });
});

/** The QRS of one beat of the twist in one lead: its size and the sign of its main deflection. */
interface TurnedQrs {
  readonly peakToPeakMv: number;
  /** 1 when the highest value of the QRS is at least as far from the baseline as the lowest, otherwise -1. */
  readonly sign: number;
}

/** One ventricular rhythm with the template it draws and the QRS duration of its descriptor. */
interface VentricularCase {
  readonly rhythm: WideRhythmId;
  /** The beat kind whose QRS is measured. */
  readonly kind: BeatKind;
  readonly template: BeatTemplateId;
  readonly qrsMs: number;
}

/** The templates and rates of VW-01 and VW-02: VT at 150 bpm / 160 ms and 180 bpm / 180 ms, idioventricular and paced. */
const VENTRICULAR_CASES: readonly VentricularCase[] = [
  { rhythm: "vt-pulse", kind: "ventricular", template: "ventricular-tachycardia", qrsMs: 160 },
  { rhythm: "vt-pulseless", kind: "ventricular", template: "ventricular-tachycardia", qrsMs: 180 },
  { rhythm: "idioventricular", kind: "ventricular", template: "ventricular", qrsMs: 160 },
  { rhythm: "paced", kind: "paced", template: "paced", qrsMs: 160 },
];

/** Each case with each lead: one test per template, rate and lead. */
const VENTRICULAR_LEAD_CASES = VENTRICULAR_CASES.flatMap((entry) =>
  ECG_LEADS.map((lead) => [entry.rhythm, entry.qrsMs, lead, entry] as const),
);

describe("VW-01 no narrow lead", () => {
  const readings = new Map(
    VENTRICULAR_CASES.map((entry) => {
      const { leads, beats } = rhythmWindow(wideRhythm(entry.rhythm), [entry.kind]);
      return [
        entry.rhythm,
        {
          beats: beats.length,
          leads: leadRecord((lead) => narrowLeadReading(leadValue(leads, lead), beats)),
        },
      ] as const;
    }),
  );

  it.each(VENTRICULAR_LEAD_CASES)(
    "VW-01 %s (QRS %i ms) lead %s has a time above 0.05 mV of 0.75 qrsMs and a lobe of 0.3 qrsMs at half height, where its QRS is 0.25 mV",
    (rhythm, qrsMs, lead) => {
      const reading = leadValue(readings.get(rhythm)?.leads ?? leadRecord(() => undefined), lead);

      expect(reading).toBeDefined();
      if (reading !== undefined && reading.peakToPeakMv >= 0.25) {
        expect(reading.timeAboveMs, `${rhythm} ${lead} time above 0.05 mV`).toBeGreaterThanOrEqual(
          0.75 * qrsMs,
        );
        expect(reading.fwhmMs, `${rhythm} ${lead} FWHM`).toBeGreaterThanOrEqual(0.3 * qrsMs);
        expect(isNarrowLead(reading, qrsMs)).toBe(false);
      }
    },
  );

  it.each(VENTRICULAR_CASES.map((entry) => [entry.rhythm] as const))(
    "VW-01 reads at least 8 leads of %s at 0.25 mV or more, so the rule is not empty",
    (rhythm) => {
      const entry = readings.get(rhythm);
      const counted = ECG_LEADS.filter(
        (lead) => (entry === undefined ? 0 : leadValue(entry.leads, lead).peakToPeakMv) >= 0.25,
      );

      expect(entry?.beats ?? 0).toBeGreaterThanOrEqual(3);
      expect(counted.length).toBeGreaterThanOrEqual(8);
    },
  );

  it("VW-01 measures the escape beats of av-block-3 with the same reading and reports them (no assertion beyond measured)", () => {
    const { leads, beats } = rhythmWindow(wideRhythm("av-block-3"), ["escape"]);

    expect(beats.length).toBeGreaterThanOrEqual(3);
    for (const lead of ECG_LEADS) {
      const reading = narrowLeadReading(leadValue(leads, lead), beats);

      expect(
        Number.isFinite(reading.timeAboveMs + reading.fwhmMs + reading.peakToPeakMv),
        lead,
      ).toBe(true);
    }
  });
});

/** Other grids and window starts of the VW-01 reading: 1 kHz, and the window moved by 1 and 2 ms and to other beats. */
const WINDOW_VARIANTS: readonly (readonly [number, number])[] = [
  [500, 4001],
  [500, 4002],
  [1000, 4000],
  [1000, 2000],
  [1000, 4001],
  [500, 6003],
];

describe("VW-01 no narrow lead on other grids and windows", () => {
  it.each(
    VENTRICULAR_CASES.flatMap((entry) =>
      WINDOW_VARIANTS.map(
        ([rateHz, startMs]) => [entry.rhythm, entry.qrsMs, rateHz, startMs, entry] as const,
      ),
    ),
  )(
    "VW-01 %s (QRS %i ms) at %i Hz from %i ms has no narrow lead",
    (rhythm, qrsMs, rateHz, startMs, entry) => {
      const { leads, beats } = rhythmWindow(wideRhythm(rhythm), [entry.kind], { rateHz, startMs });

      expect(beats.length).toBeGreaterThanOrEqual(3);
      for (const lead of ECG_LEADS) {
        const reading = narrowLeadReading(leadValue(leads, lead), beats);

        expect(isNarrowLead(reading, qrsMs), `${rhythm} ${lead} ${JSON.stringify(reading)}`).toBe(
          false,
        );
      }
    },
  );
});

describe("VW-02 discordant T in wide complexes", () => {
  const beats = new Map(
    VENTRICULAR_CASES.map((entry) => [entry.rhythm, beatOf(entry.template, entry.qrsMs)] as const),
  );

  it.each(VENTRICULAR_LEAD_CASES)(
    "VW-02 %s (QRS %i ms) lead %s has a T of 0.1 mV against the larger of R and S where one of them is 0.5 mV",
    (rhythm, _qrsMs, lead) => {
      const measures = beats.get(rhythm)?.measures;

      expect(measures).toBeDefined();
      if (measures !== undefined) {
        expect(breaksDiscordantT(leadValue(measures, lead)), `${rhythm} ${lead}`).toBe(false);
      }
    },
  );

  it.each(VENTRICULAR_CASES.map((entry) => [entry.rhythm] as const))(
    "VW-02 applies to at least 4 leads of %s, so the rule is not empty",
    (rhythm) => {
      const measures = beats.get(rhythm)?.measures;
      const applying = ECG_LEADS.filter((lead) => {
        const { rMv, sMv } = leadValue(measures ?? leadRecord(() => ({ rMv: 0, sMv: 0 })), lead);
        return Math.max(rMv, -sMv) >= 0.5;
      });

      expect(applying.length).toBeGreaterThanOrEqual(4);
    },
  );
});

describe("VW-03 shape of the VT complex", () => {
  describe.each(VT_QRS_MS.map((qrsMs) => [qrsMs] as const))("QRS %i ms", (qrsMs) => {
    const beat = beatOf("ventricular-tachycardia", qrsMs);

    it("VW-03 keeps WC-01: axis, V1 net positive, V6 R/S below 1, inferior leads net negative, discordant T", () => {
      const axis = frontalQrsAxisDeg(beat.template, qrsMs);

      expect(axis).toBeLessThanOrEqual(-60);
      expect(axis).toBeGreaterThanOrEqual(-120);
      expect(net(beat, "V1")).toBeGreaterThan(0);
      expect(net(beat, "aVR")).toBeGreaterThan(0);
      for (const lead of ["II", "III", "aVF"] as const) {
        expect(net(beat, lead), lead).toBeLessThan(0);
      }
      expect(beat.measures.V6.rMv / -beat.measures.V6.sMv).toBeLessThan(1);
      expect(discordantProblems(beat)).toEqual([]);
    });

    it("VW-03 keeps WC-03: the visible QRS is within 10 % of qrsMs and starts no earlier than 10 % before the onset", () => {
      const visible = visibleQrs(beat.template, qrsMs);

      expect(visible.widthMs).toBeGreaterThanOrEqual(0.9 * qrsMs);
      expect(visible.widthMs).toBeLessThanOrEqual(1.1 * qrsMs);
      expect(visible.startMs).toBeGreaterThanOrEqual(-0.1 * qrsMs);
    });

    it("VW-03 keeps one lead II maximum and one minimum: the QRS lobe is negative and the T lobe positive", () => {
      expect(Math.min(...beat.qrsSpans.II)).toBeLessThan(-0.3);
      expect(beat.measures.II.t.peakMv).toBeGreaterThan(0.3);
    });
  });
});

describe("VW-05 idioventricular beat", () => {
  const beat = beatOf("ventricular", IDIOVENTRICULAR_QRS_MS);

  it("VW-05 draws R of at least 0.5 mV in V5 and V6", () => {
    expect(beat.measures.V5.rMv).toBeGreaterThanOrEqual(0.5);
    expect(beat.measures.V6.rMv).toBeGreaterThanOrEqual(0.5);
  });

  it("VW-05 keeps lead II of every pulse and the timing of the pulses of the reference (only the shifts off lead II differ)", () => {
    const expected = [
      { centre: 0.239, rise: 0.103, fall: 0.112, leadIIMv: 0.176 },
      { centre: 0.525, rise: 0.193, fall: 0.134, leadIIMv: 0.659 },
      { centre: 0.576, rise: 0.134, fall: 0.167, leadIIMv: 0.354 },
      { centre: 155.662, rise: 73.93, fall: 78.159, leadIIMv: -0.284 },
    ];

    expect(beat.template.pulses).toHaveLength(expected.length);
    for (const [index, pulse] of beat.template.pulses.entries()) {
      const want = expected.at(index);
      expect(pulse.centre).toBe(want?.centre);
      expect(pulse.rise).toBe(want?.rise);
      expect(pulse.fall).toBe(want?.fall);
      expect(projectOnLead(pulse.vector, "II")).toBeCloseTo(want?.leadIIMv ?? Number.NaN, 12);
    }
  });
});

describe("VW-06 paced beat", () => {
  const beat = beatOf("paced", PACED_QRS_MS);

  it.each(["V1", "V2", "V3"] as const)(
    "VW-06 draws a positive T in %s of at least 10 %% of the S wave",
    (lead) => {
      const { [lead]: measures } = beat.measures;

      expect(measures.t.peakMv).toBeGreaterThan(0);
      expect(measures.t.peakMv).toBeGreaterThanOrEqual(0.1 * -measures.sMv);
    },
  );

  it("VW-06 keeps the median over the beats of lead I, V4, V5 and aVR at the widths of VW-01", () => {
    const { leads, beats } = rhythmWindow(wideRhythm("paced"), ["paced"]);

    for (const lead of ["I", "V4", "V5", "aVR"] as const) {
      const reading = narrowLeadReading(leadValue(leads, lead), beats);

      expect(isNarrowLead(reading, PACED_QRS_MS), lead).toBe(false);
      expect(reading.fwhmMs, lead).toBeGreaterThanOrEqual(0.3 * PACED_QRS_MS);
    }
  });
});

describe("VW-04 polymorphic twist in all twelve leads", () => {
  const cycleBeats = 10;
  const qrsMs = 180;
  const intervalMs = 273;
  const template = templateById("ventricular-tachycardia");

  /** The QRS of beat n of the twist, drawn with the axis turn of the engine, in one lead. */
  function turnedQrs(beatIndex: number, lead: EcgLead): TurnedQrs {
    const count = 800;
    const buffer = createVectorBuffer(count);
    drawBeat(
      buffer,
      { startMs: 0, stepMs: 1, count },
      {
        atMs: 300,
        qrsMs,
        template,
        intervalMs,
        scale: 1,
        part: "whole",
        axisTurn: { angleDeg: (360 * beatIndex) / cycleBeats },
      },
    );
    const signal = { samples: projectBuffer(buffer, lead), startMs: 0, sampleRateHz: 1000 };
    const { values } = qrsSpanOf(signal, { onsetMs: 300, qrsMs });
    const highest = Math.max(...values);
    const lowest = Math.min(...values);
    return { peakToPeakMv: highest - lowest, sign: highest >= -lowest ? 1 : -1 };
  }

  it.each(ECG_LEADS.map((lead) => [lead] as const))(
    "VW-04 lead %s changes the polarity of its main QRS deflection at least twice over one twist cycle and has a QRS peak to peak ratio of at least 2",
    (lead) => {
      const beats = Array.from({ length: cycleBeats }, (_, index) => turnedQrs(index, lead));
      const changes = beats.filter(
        (beat, index) => beat.sign !== beats.at((index + 1) % cycleBeats)?.sign,
      ).length;
      const sizes = beats.map((beat) => beat.peakToPeakMv);

      expect(changes).toBeGreaterThanOrEqual(2);
      expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThanOrEqual(2);
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0.1);
    },
  );
});
