import { describe, expect, it } from "vitest";

import { TWIST_AXIS, drawBeat, qtScale } from "./beat-render.js";
import { BEAT_TEMPLATES, templateById } from "./beat-templates.js";
import { ECG_LEADS } from "./ecg-lead.js";
import { ZERO_VECTOR, projectOnLead, rotateAboutAxis } from "./heart-vector.js";
import { leadValue, templateBeat } from "./measure/beat-fixtures.test-support.js";
import { pWavePeaksOf, qrsPeakToPeakMv } from "./measure/beat-measures.test-support.js";
import { frontalPAxisDeg } from "./measure/p-axis.test-support.js";
import { createVectorBuffer, projectBuffer } from "./vector-buffer.js";

import type { BeatDrawing } from "./beat-render.js";
import type { BeatTemplate, BeatTemplateId, TemplatePulse } from "./beat-template.js";
import type { EcgLead } from "./ecg-lead.js";

const WINDOW_MS = 1600;
const BEAT_AT_MS = 600;
const GRID = { startMs: 0, stepMs: 1, count: WINDOW_MS };
const PR_MS = 160;
const EINTHOVEN_TOLERANCE = 1e-9;

/** QRS duration of the catalogue rhythm each template serves. */
const TYPICAL_QRS_MS: ReadonlyMap<BeatTemplateId, number> = new Map<BeatTemplateId, number>([
  ["normal", 90],
  ["junctional", 90],
  ["bundle-branch-block", 140],
  ["right-bundle-branch-block", 130],
  ["flutter-conducted", 90],
  ["ventricular", 160],
  ["ventricular-tachycardia", 180],
  ["escape", 120],
  ["paced", 160],
]);

function qrsOf(template: BeatTemplate): number {
  return TYPICAL_QRS_MS.get(template.id) ?? 90;
}

function drawingOf(template: BeatTemplate, overrides: Partial<BeatDrawing> = {}): BeatDrawing {
  return {
    atMs: BEAT_AT_MS,
    pWaveAtMs: BEAT_AT_MS - PR_MS,
    qrsMs: qrsOf(template),
    template,
    intervalMs: 1000,
    scale: 1,
    part: "whole",
    ...overrides,
  };
}

function render(
  template: BeatTemplate,
  lead: EcgLead,
  overrides?: Partial<BeatDrawing>,
): Float64Array {
  const buffer = createVectorBuffer(WINDOW_MS);
  drawBeat(buffer, GRID, drawingOf(template, overrides));
  return projectBuffer(buffer, lead);
}

function span(samples: Float64Array, fromMs: number, toMs: number): readonly number[] {
  return Array.from(samples.subarray(fromMs, toMs));
}

function qrsSpan(template: BeatTemplate, lead: EcgLead): readonly number[] {
  return span(render(template, lead), BEAT_AT_MS - 5, BEAT_AT_MS + qrsOf(template) + 5);
}

function afterQrs(template: BeatTemplate, lead: EcgLead): readonly number[] {
  return span(render(template, lead), BEAT_AT_MS + qrsOf(template) + 20, WINDOW_MS - 100);
}

function templateOf(id: BeatTemplateId): BeatTemplate {
  return templateById(id);
}

describe("beat templates as data", () => {
  it("has one template for each of the nine morphologies", () => {
    const ids = BEAT_TEMPLATES.map((template) => template.id);

    expect(new Set(ids).size).toBe(9);
    expect([...ids].sort()).toEqual(
      [
        "bundle-branch-block",
        "escape",
        "flutter-conducted",
        "junctional",
        "normal",
        "paced",
        "right-bundle-branch-block",
        "ventricular",
        "ventricular-tachycardia",
      ].sort(),
    );
  });

  it("finds every template by its id", () => {
    for (const template of BEAT_TEMPLATES) {
      expect(templateById(template.id)).toBe(template);
    }
  });

  it("describes every pulse with positive widths and a finite heart vector that is not zero", () => {
    for (const template of BEAT_TEMPLATES) {
      for (const pulse of template.pulses) {
        expect(pulse.rise).toBeGreaterThan(0);
        expect(pulse.fall).toBeGreaterThan(0);
        expect(Math.hypot(pulse.vector.x, pulse.vector.y, pulse.vector.z)).toBeGreaterThan(0);
        expect(Number.isFinite(pulse.centre)).toBe(true);
        expect(Number.isFinite(pulse.vector.x + pulse.vector.y + pulse.vector.z)).toBe(true);
      }
    }
  });

  it("builds each template from P, Q, R, S, T and U waves where they are typical", () => {
    const waves = (id: BeatTemplateId): readonly string[] => [
      ...new Set(templateOf(id).pulses.map((pulse) => pulse.wave)),
    ];

    expect(waves("normal")).toEqual(["p", "q", "r", "s", "t", "u"]);
    expect(waves("junctional")).toEqual(["p", "q", "r", "s", "t", "u"]);
    expect(waves("flutter-conducted")).toEqual(["q", "r", "s", "t"]);
    expect(waves("bundle-branch-block")).toEqual(["p", "r", "s", "t"]);
    expect(waves("right-bundle-branch-block")).toEqual(["p", "q", "r", "t"]);
    expect(waves("ventricular")).toEqual(["r", "t"]);
    expect(waves("ventricular-tachycardia")).toEqual(["r", "t"]);
    expect(waves("escape")).toEqual(["q", "r", "t"]);
    expect(waves("paced")).toEqual(["r", "t"]);
  });

  it("builds the R wave of a left bundle branch block from several pulses (a notch)", () => {
    const rWaves = templateOf("bundle-branch-block").pulses.filter((pulse) => pulse.wave === "r");

    expect(rWaves.length).toBeGreaterThanOrEqual(2);
  });

  it("draws a normal beat with the P wave ahead of the QRS and an upright T wave in lead II", () => {
    const out = render(templateOf("normal"), "II");

    const pWave = span(out, BEAT_AT_MS - PR_MS, BEAT_AT_MS - PR_MS + 100);
    const tWave = span(out, BEAT_AT_MS + 150, BEAT_AT_MS + 400);
    expect(Math.max(...pWave)).toBeGreaterThan(0.1);
    expect(Math.min(...pWave)).toBeGreaterThan(-0.01);
    expect(Math.max(...tWave)).toBeGreaterThan(0.25);
  });

  it("keeps the lead II QRS of every template but the VT complex within 10 % of 1 mV peak to peak", () => {
    // The VT complex is one lobe of the QRS and one of the T wave; WC-02 holds its whole trace to 0.8 to 1.2 mV.
    for (const template of BEAT_TEMPLATES.filter(({ id }) => id !== "ventricular-tachycardia")) {
      // The QRS is read from its onset to 8 ms before the J point; the ST segment after it is not part of it.
      const drawn = templateBeat(template, qrsOf(template));
      const height = qrsPeakToPeakMv(drawn.leads.II, drawn.beat);

      expect(height, template.id).toBeGreaterThan(0.9);
      expect(height, template.id).toBeLessThan(1.1);
    }
  });

  it("gives the normal QRS an rS pattern in V1 and a tall R wave in V6", () => {
    const v1 = qrsSpan(templateOf("normal"), "V1");
    const v6 = qrsSpan(templateOf("normal"), "V6");

    expect(Math.min(...v1)).toBeLessThan(-0.7);
    expect(Math.max(...v1)).toBeGreaterThan(0.05);
    expect(Math.max(...v6)).toBeGreaterThan(0.8);
  });

  it("gives the normal QRS a small q wave in lead I", () => {
    const leadI = qrsSpan(templateOf("normal"), "I");

    expect(Math.min(...leadI)).toBeLessThan(-0.05);
    expect(Math.max(...leadI)).toBeGreaterThan(0.3);
  });

  it("inverts the P wave of a junctional beat and draws it after the QRS", () => {
    const template = templateOf("junctional");
    const out = render(template, "II", { pWaveAtMs: BEAT_AT_MS + qrsOf(template) });

    const pWave = span(out, BEAT_AT_MS + 90, BEAT_AT_MS + 90 + 100);
    expect(Math.min(...pWave)).toBeLessThan(-0.07);
  });

  it("draws a P wave only when the beat has one", () => {
    const template = templateOf("normal");
    const withP = render(template, "II");
    const withoutPBuffer = createVectorBuffer(WINDOW_MS);
    drawBeat(withoutPBuffer, GRID, {
      atMs: BEAT_AT_MS,
      qrsMs: qrsOf(template),
      template,
      intervalMs: 1000,
      scale: 1,
      part: "whole",
    });
    const withoutP = projectBuffer(withoutPBuffer, "II");

    expect(Math.max(...span(withP, 400, 480))).toBeGreaterThan(0.1);
    expect(Math.max(...span(withoutP, 400, 480).map(Math.abs))).toBeLessThan(1e-6);
  });

  it("gives the wide templates a T wave pointing the other way than the QRS in lead II", () => {
    // The escape beat shares the pulses of the right bundle-branch block, whose T wave is not discordant in lead II (WC-05).
    const discordant: readonly (readonly [BeatTemplateId, 1 | -1])[] = [
      ["bundle-branch-block", 1],
      ["ventricular", 1],
      ["paced", -1],
    ];

    for (const [id, sign] of discordant) {
      const template = templateOf(id);
      const qrs = qrsSpan(template, "II").map((value) => sign * value);
      const t = afterQrs(template, "II").map((value) => sign * value);

      expect(Math.max(...qrs), id).toBeGreaterThan(0.7);
      expect(Math.min(...t), id).toBeLessThan(-0.15);
    }
  });

  it("gives the ventricular and paced beats a QRS wider than 120 ms and the normal beat a narrow one", () => {
    expect(qrsOf(templateOf("ventricular"))).toBeGreaterThan(120);
    expect(qrsOf(templateOf("paced"))).toBeGreaterThan(120);
    expect(qrsOf(templateOf("bundle-branch-block"))).toBeGreaterThanOrEqual(120);
    expect(qrsOf(templateOf("right-bundle-branch-block"))).toBeGreaterThanOrEqual(120);
    expect(qrsOf(templateOf("normal"))).toBeLessThan(120);
  });

  it("shrinks the T wave of a flutter-conducted beat compared with a normal beat", () => {
    const flutter = Math.max(...afterQrs(templateOf("flutter-conducted"), "II"));
    const normal = Math.max(...afterQrs(templateOf("normal"), "II"));

    expect(flutter).toBeLessThan(normal / 2);
  });

  it("widens the complex with the QRS duration", () => {
    const template = templateOf("normal");
    const narrow = render(template, "II", { qrsMs: 80 });
    const wide = render(template, "II", { qrsMs: 160 });
    const above = (samples: Float64Array): number =>
      samples.subarray(BEAT_AT_MS - 10, BEAT_AT_MS + 200).filter((value) => value > 0.4).length;

    expect(above(wide)).toBeGreaterThan(above(narrow) * 1.5);
  });

  it("scales the whole beat with the amplitude factor", () => {
    const template = templateOf("normal");
    const unit = render(template, "II");
    const half = render(template, "II", { scale: 0.5 });

    expect(Math.max(...half)).toBeCloseTo(Math.max(...unit) / 2, 9);
  });
});

describe("timing of repolarisation", () => {
  it("shortens the QT stretch at fast rates and lengthens it at slow rates within limits", () => {
    expect(qtScale(1000)).toBe(1);
    expect(qtScale(500)).toBeLessThan(qtScale(1000));
    expect(qtScale(1500)).toBeGreaterThan(qtScale(1000));
    expect(qtScale(50)).toBe(0.6);
    expect(qtScale(10_000)).toBe(1.2);
  });

  it("moves the T wave closer to the QRS at a fast rate", () => {
    const template = templateOf("normal");
    const peakAt = (intervalMs: number): number => {
      const tail = render(template, "II", { intervalMs }).subarray(BEAT_AT_MS + 90 + 30, 1500);
      return tail.indexOf(Math.max(...tail));
    };

    expect(peakAt(400)).toBeLessThan(peakAt(1000));
  });

  it("draws the U wave only at slow rates", () => {
    const template = templateOf("normal");
    const uRegion = (intervalMs: number): number =>
      Math.max(...span(render(template, "II", { intervalMs }), BEAT_AT_MS + 90 + 400, 1500));
    const slow = uRegion(1200);
    const fast = uRegion(400);

    expect(slow).toBeGreaterThan(0.01);
    expect(fast).toBeLessThan(slow);
  });
});

describe("the junctional and the flutter-conducted beat share the normal QRS and T", () => {
  const normal = templateOf("normal");
  const isQrsOrT = (pulse: TemplatePulse): boolean => pulse.wave !== "p" && pulse.wave !== "u";
  // The J level pulse (wave t, 30 ms after J) belongs to the QRS group; the T wave pulses lie later.
  const isTWave = (pulse: TemplatePulse): boolean => pulse.wave === "t" && pulse.centre > 100;

  it("gives the junctional beat the Q, R, S and T pulses of the normal beat", () => {
    const shared = normal.pulses.filter(isQrsOrT);

    expect(templateOf("junctional").pulses.filter(isQrsOrT)).toEqual(shared);
    expect(shared.length).toBeGreaterThan(8);
  });

  it("keeps the retrograde P of the junctional beat negative in II, III and aVF and positive in aVR", () => {
    const template = templateOf("junctional");
    const withoutP: BeatTemplate = {
      ...template,
      pulses: template.pulses.filter((pulse) => pulse.wave !== "p"),
    };
    const start = BEAT_AT_MS + qrsOf(template);
    // The window holds the ST segment of the beat too; the P wave is what the beat adds to it.
    const pWindow = (lead: EcgLead): readonly number[] => {
      const drawing = { pWaveAtMs: start };
      const whole = span(render(template, lead, drawing), start + 20, start + 90);
      const rest = span(render(withoutP, lead, drawing), start + 20, start + 90);
      return whole.map((value, index) => value - (rest.at(index) ?? Number.NaN));
    };

    for (const lead of ["II", "III", "aVF"] as const) {
      expect(Math.min(...pWindow(lead)), lead).toBeLessThan(-0.03);
    }
    expect(Math.max(...pWindow("aVR"))).toBeGreaterThan(0.03);
  });

  it("gives the flutter-conducted beat the normal QRS and the T pulses of the normal beat at 0.4 of their size", () => {
    const flutter = templateOf("flutter-conducted").pulses;

    expect(flutter.filter((pulse) => !isTWave(pulse))).toEqual(
      normal.pulses.filter((pulse) => isQrsOrT(pulse) && !isTWave(pulse)),
    );
    const normalT = normal.pulses.filter(isTWave);
    const flutterT = flutter.filter(isTWave);
    expect(flutterT).toHaveLength(normalT.length);
    for (const [index, pulse] of flutterT.entries()) {
      const full = normalT.at(index);
      expect(pulse.vector.x).toBeCloseTo(0.4 * (full?.vector.x ?? Number.NaN), 12);
      expect(pulse.vector.y).toBeCloseTo(0.4 * (full?.vector.y ?? Number.NaN), 12);
      expect(pulse.vector.z).toBeCloseTo(0.4 * (full?.vector.z ?? Number.NaN), 12);
      expect(pulse.centre).toBe(full?.centre);
    }
  });

  it("keeps the T wave of the flutter-conducted beat at 0.4 of the normal one in every lead", () => {
    for (const lead of ECG_LEADS) {
      const flutterT = afterQrs(templateOf("flutter-conducted"), lead);
      const normalT = afterQrs(normal, lead);
      const peak = (values: readonly number[]): number =>
        Math.max(...values.map((value) => Math.abs(value)));

      expect(peak(flutterT), lead).toBeLessThan(0.45 * peak(normalT) + 0.02);
    }
  });
});

describe("NF-07 retrograde P wave of the junctional beat", () => {
  // The P pulse alone, so that the readings are the P wave and not the ST segment under it.
  const retrograde: BeatTemplate = {
    id: "junctional",
    pulses: templateOf("junctional").pulses.filter((pulse) => pulse.wave === "p"),
  };
  const drawn = templateBeat(retrograde, 90);
  const peaksOf = (lead: EcgLead): ReturnType<typeof pWavePeaksOf> =>
    pWavePeaksOf(leadValue(drawn.leads, lead), drawn.beat, drawn.pWaveAtMs ?? Number.NaN);

  it("NF-07 keeps lead II at -0.100 mV (bit-identical to the reference pulse)", () => {
    // The vector projects on lead II as the reference pulse did; the drawn peak lies between two samples.
    expect(retrograde.pulses).toHaveLength(1);
    expect(projectOnLead(retrograde.pulses.at(0)?.vector ?? ZERO_VECTOR, "II")).toBeCloseTo(
      -0.1,
      12,
    );
    expect(peaksOf("II").negativeMv).toBeCloseTo(-0.1, 5);
    expect(peaksOf("II").positiveMv).toBe(0);
  });

  it("NF-07 points the frontal P axis between -60 and -90 degrees", () => {
    const axis = frontalPAxisDeg(drawn.leads.I, drawn.leads.II, drawn.beat, drawn.pWaveAtMs ?? 0);

    expect(axis).toBeLessThanOrEqual(-60);
    expect(axis).toBeGreaterThanOrEqual(-90);
  });

  it("NF-07 makes the retrograde P positive in aVL and aVR and negative in III and aVF", () => {
    expect(peaksOf("aVL").positiveMv).toBeGreaterThan(0.03);
    expect(peaksOf("aVL").negativeMv).toBe(0);
    expect(peaksOf("aVR").positiveMv).toBeGreaterThan(0.03);
    expect(peaksOf("III").negativeMv).toBeLessThan(-0.03);
    expect(peaksOf("aVF").negativeMv).toBeLessThan(-0.03);
  });

  it("NF-07 shows the retrograde P in V1 between 0 and +0.05 mV", () => {
    expect(peaksOf("V1").positiveMv).toBeGreaterThan(0);
    expect(peaksOf("V1").positiveMv).toBeLessThanOrEqual(0.05);
    expect(peaksOf("V1").negativeMv).toBe(0);
  });
});

describe("beats seen in all leads", () => {
  it("gives I + III = II within 1e-9 for every sample of every template", () => {
    for (const template of BEAT_TEMPLATES) {
      const leadI = render(template, "I");
      const leadII = render(template, "II");
      const leadIII = render(template, "III");

      for (let ms = 0; ms < WINDOW_MS; ms += 1) {
        const difference = (leadI.at(ms) ?? 0) + (leadIII.at(ms) ?? 0) - (leadII.at(ms) ?? 0);
        expect(Math.abs(difference)).toBeLessThan(EINTHOVEN_TOLERANCE);
      }
    }
  });

  it("gives aVR + aVL + aVF = 0 for every sample of every template", () => {
    for (const template of BEAT_TEMPLATES) {
      const sum = new Float64Array(WINDOW_MS);
      for (const lead of ["aVR", "aVL", "aVF"] as const) {
        const samples = render(template, lead);
        samples.forEach((value, index) => {
          sum.fill((sum.at(index) ?? 0) + value, index, index + 1);
        });
      }

      expect(Math.max(...sum.map(Math.abs))).toBeLessThan(EINTHOVEN_TOLERANCE);
    }
  });

  it("shows the beat in every one of the twelve leads", () => {
    for (const lead of ECG_LEADS) {
      const samples = render(templateOf("normal"), lead);

      expect(Math.max(...samples.map(Math.abs)), lead).toBeGreaterThan(0.02);
    }
  });

  it("turns the direction of the ventricular part about the twist axis but not the P wave", () => {
    const template = templateOf("normal");
    const upright = render(template, "II");
    const turned = render(template, "II", { axisTurn: { angleDeg: 180 } });
    // The same turn written into the pulses: every vector but the P wave about the twist axis.
    const rotated = render(
      {
        id: template.id,
        pulses: template.pulses.map((pulse) =>
          pulse.wave === "p"
            ? pulse
            : { ...pulse, vector: rotateAboutAxis(pulse.vector, TWIST_AXIS, 180) },
        ),
      },
      "II",
    );

    const pRegion = (samples: Float64Array): readonly number[] => span(samples, 440, 540);
    const qrsRegion = (samples: Float64Array): readonly number[] => span(samples, 600, 690);
    expect(pRegion(turned)).toEqual(pRegion(upright));
    expect(Math.max(...qrsRegion(upright))).toBeGreaterThan(0.8);
    expect(
      Math.max(...turned.map((value, index) => Math.abs(value - (rotated.at(index) ?? 0)))),
    ).toBeLessThan(1e-9);
    expect(
      Math.max(
        ...qrsRegion(turned).map((value, index) =>
          Math.abs(value - (qrsRegion(upright).at(index) ?? 0)),
        ),
      ),
    ).toBeGreaterThan(0.5);
  });
});

describe("beats whose ventricular part is suppressed", () => {
  it("draws only the P wave of a beat with the atrial part only", () => {
    const template = templateOf("normal");
    const atrial = render(template, "II", { part: "atrial" });

    expect(Math.max(...span(atrial, 440, 540))).toBeGreaterThan(0.1);
    expect(Math.max(...span(atrial, 620, 1500).map(Math.abs))).toBeLessThan(1e-6);
  });

  it("draws neither QRS nor T wave for an event without a QRS", () => {
    const template = templateOf("normal");
    const out = render(template, "II", { qrsMs: 0, atMs: BEAT_AT_MS - PR_MS });

    expect(Math.max(...span(out, 440, 540))).toBeGreaterThan(0.1);
    expect(Math.max(...span(out, 620, 1500).map(Math.abs))).toBeLessThan(1e-6);
  });
});

interface QrsExtremes {
  readonly low: number;
  readonly high: number;
}

interface QrsSides {
  readonly q: number;
  readonly s: number;
}

describe("morphology of the normal beat", () => {
  const normal = templateOf("normal");
  const QRS_END_MS = BEAT_AT_MS + 90;

  /** Lowest and highest value of the QRS complex of a normal beat in a lead. */
  function qrsExtremes(lead: EcgLead): QrsExtremes {
    const values = qrsSpan(normal, lead);
    return { low: Math.min(...values), high: Math.max(...values) };
  }

  /** The lowest value before the largest deflection and the lowest one from it on. */
  function beforeAndAfterPeak(lead: EcgLead): QrsSides {
    const values = qrsSpan(normal, lead);
    const largest = values.reduce(
      (best, value) => (Math.abs(value) > Math.abs(best) ? value : best),
      0,
    );
    const peakAt = values.indexOf(largest);
    return {
      q: Math.min(...values.slice(0, peakAt + 1)),
      s: Math.min(...values.slice(peakAt)),
    };
  }

  it("gives lead II a small q and a small s around the tall R", () => {
    const { q, s } = beforeAndAfterPeak("II");
    const { high } = qrsExtremes("II");

    expect(q).toBeLessThan(-0.03);
    expect(q).toBeGreaterThan(-0.2);
    expect(s).toBeLessThan(-0.05);
    expect(s).toBeGreaterThan(-0.25);
    expect(high).toBeGreaterThan(0.7);
  });

  it("shows rS in V1, rS with a taller r in V2 and the transition (R about S) in V3", () => {
    const v1 = qrsExtremes("V1");
    const v2 = qrsExtremes("V2");
    const v3 = qrsExtremes("V3");

    expect(v1.high).toBeGreaterThan(0.04);
    expect(-v1.low).toBeGreaterThan(v1.high * 5);
    expect(v2.high).toBeGreaterThan(v1.high * 1.1);
    // The median ratio of S to R in V2 is 2.1 (twelve-lead.md section 3), so S is not asked to be 3 times R.
    expect(-v2.low).toBeGreaterThan(v2.high * 1.5);
    expect(v3.high / -v3.low).toBeGreaterThan(0.75);
    expect(v3.high / -v3.low).toBeLessThan(1.35);
  });

  it("shows qR in V4 to V6 with R above 1 mV in V4 and V5 and a tall R in V6", () => {
    const tall = (lead: EcgLead): number => qrsExtremes(lead).high;

    for (const lead of ["V4", "V5", "V6"] as const) {
      expect(beforeAndAfterPeak(lead).q).toBeLessThan(-0.05);
    }
    // The medians of R are 1.59 mV in V4 and 1.52 mV in V5 (twelve-lead.md section 3), so no growth from V4 to V5 is asked.
    expect(tall("V4")).toBeGreaterThan(1);
    expect(tall("V5")).toBeGreaterThan(1);
    expect(tall("V6")).toBeGreaterThan(0.8);
  });

  it("keeps the ST segment of the sinus beat isoelectric in lead II", () => {
    const st = span(render(normal, "II"), QRS_END_MS, QRS_END_MS + 40);

    expect(Math.max(...st.map(Math.abs))).toBeLessThan(0.02);
  });

  it("gives the sinus T wave a slower upstroke than downstroke", () => {
    const wave = span(render(normal, "II"), QRS_END_MS + 20, QRS_END_MS + 420);
    const top = Math.max(...wave);
    const peakAt = wave.indexOf(top);
    const threshold = top * 0.1;
    const startAt = wave.findIndex((value) => value > threshold);
    const endAt = peakAt + wave.slice(peakAt).findIndex((value) => value < threshold);

    expect(top).toBeGreaterThan(0.25);
    expect(peakAt - startAt).toBeGreaterThan((endAt - peakAt) * 1.4);
  });
});
