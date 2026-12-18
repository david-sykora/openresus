import { describe, expect, it } from "vitest";

import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";
import { pacingPulseCases } from "@openresus/protocol/testing";
import type { PacingPulseCase } from "@openresus/protocol/testing";

import { planCrossFade } from "../ecg/cross-fade.js";
import { createRhythmModel } from "../ecg/rhythm-model.js";
import { createBeatSchedule } from "../schedule/create-beat-schedule.js";
import { asystole, fibrillation, pea, rhythmNamed, sinus } from "./pulse-fixtures.test-support.js";
import { planPulseOnsets } from "./pulse-onsets.js";

import type { PulsePacing } from "./pulse-input.js";

const WINDOW = { fromMs: 0, toMs: 30_000 } as const;

function qrsOnsetsOf(name: string): readonly number[] {
  return createBeatSchedule(rhythmNamed(name))
    .beatsBetween(WINDOW.fromMs, WINDOW.toMs)
    .filter((event) => event.qrsMs > 0)
    .map((event) => event.at);
}

function pacing(overrides: Partial<PulsePacing> = {}): PulsePacing {
  return {
    pulseTimesMs: Array.from({ length: 12 }, (_, index) => 1000 + index * 1000),
    currentMa: 80,
    captureThresholdMa: 70,
    mechanicalCapture: true,
    ...overrides,
  };
}

describe("which beats make a pulse", () => {
  it("gives a pulse for every QRS of a perfusing rhythm, at the QRS onset of the ECG", () => {
    expect(planPulseOnsets({ rhythm: sinus() }, WINDOW)).toEqual(qrsOnsetsOf("sinus"));
  });

  it.each([
    ["pulseless electrical activity", pea()],
    ["ventricular fibrillation", fibrillation()],
    ["asystole", asystole()],
    ["pulseless ventricular tachycardia", rhythmNamed("ventricular tachycardia", "nonPerfusing")],
  ])("gives no pulse for %s", (_, rhythm) => {
    expect(planPulseOnsets({ rhythm }, WINDOW)).toEqual([]);
  });

  it("gives a pulse for a ventricular beat that does not conduct when the rhythm perfuses", () => {
    expect(planPulseOnsets({ rhythm: rhythmNamed("ventricular tachycardia") }, WINDOW)).toEqual(
      qrsOnsetsOf("ventricular tachycardia"),
    );
  });

  it("gives no pulse for a P wave that no QRS follows (dropped beat of a block)", () => {
    const events = createBeatSchedule(rhythmNamed("mobitz II")).beatsBetween(
      WINDOW.fromMs,
      WINDOW.toMs,
    );
    const onsets = planPulseOnsets({ rhythm: rhythmNamed("mobitz II") }, WINDOW);

    expect(events.some((event) => event.qrsMs === 0)).toBe(true);
    expect(onsets).toHaveLength(events.filter((event) => event.qrsMs > 0).length);
    expect(onsets.length).toBeLessThan(events.length);
  });

  it("gives the pulses of a window the pulses of any larger window", () => {
    const whole = planPulseOnsets({ rhythm: sinus() }, WINDOW);
    const part = planPulseOnsets({ rhythm: sinus() }, { fromMs: 9000, toMs: 17_000 });

    expect(part).toEqual(whole.filter((onset) => onset >= 9000 && onset < 17_000));
  });
});

describe("pulses across a rhythm change", () => {
  it("keeps the pulses of the old rhythm until the boundary of the ECG cross-fade and then follows the new one", () => {
    const previous = sinus();
    const current = pea(5000);
    const fade = planCrossFade(createRhythmModel(previous), createRhythmModel(current));

    const onsets = planPulseOnsets({ rhythm: current, previousRhythm: previous }, WINDOW);

    expect(fade.boundaryMs).toBeGreaterThanOrEqual(5000);
    expect(onsets.length).toBeGreaterThan(0);
    expect(onsets.every((onset) => onset < fade.boundaryMs)).toBe(true);
    expect(onsets).toContain(
      qrsOnsetsOf("sinus")
        .filter((onset) => onset < fade.boundaryMs)
        .at(-1),
    );
  });

  it("starts the pulses of a perfusing rhythm at the boundary after a rhythm without output", () => {
    const previous = fibrillation();
    const current = sinus(5000);

    const onsets = planPulseOnsets({ rhythm: current, previousRhythm: previous }, WINDOW);

    expect(onsets.at(0)).toBe(5160);
    expect(onsets.every((onset) => onset >= 5000)).toBe(true);
  });
});

describe("pulses and pacing", () => {
  it("gives a pulse 40 ms after every captured pace pulse when the heart contracts after capture", () => {
    const onsets = planPulseOnsets({ rhythm: asystole(), pacing: pacing() }, WINDOW);

    expect(onsets).toEqual(Array.from({ length: 12 }, (_, index) => 1040 + index * 1000));
  });

  it("gives no pulse for a captured complex without mechanical capture", () => {
    const withoutCapture = pacing({ mechanicalCapture: false });

    expect(planPulseOnsets({ rhythm: asystole(), pacing: withoutCapture }, WINDOW)).toEqual([]);
  });

  it("gives no pulse when the current is below the capture threshold", () => {
    const weak = pacing({ currentMa: 40 });

    expect(planPulseOnsets({ rhythm: asystole(), pacing: weak }, WINDOW)).toEqual([]);
  });

  it("takes the pulses of beats that pacing suppresses, even though the rhythm perfuses", () => {
    const fast = pacing({
      pulseTimesMs: Array.from({ length: 20 }, (_, index) => 800 + index * 700),
      mechanicalCapture: false,
    });

    const onsets = planPulseOnsets({ rhythm: sinus(), pacing: fast }, WINDOW);

    expect(onsets.length).toBeLessThan(qrsOnsetsOf("sinus").length);
    expect(onsets.every((onset) => qrsOnsetsOf("sinus").includes(onset))).toBe(true);
  });

  it("gives the pulses of a window the pulses of any larger window with pacing", () => {
    const rhythm = sinus();
    const input = {
      rhythm,
      pacing: pacing({ pulseTimesMs: pacing().pulseTimesMs.map((at) => at + 300) }),
    };
    const whole = planPulseOnsets(input, WINDOW);
    const part = planPulseOnsets(input, { fromMs: 9000, toMs: 17_000 });

    expect(part).toEqual(whole.filter((onset) => onset >= 9000 && onset < 17_000));
  });
});

describe("PM-04 paced pulses follow the pulse flag of the snapshot", () => {
  it("PM-04 gives no pulse for a captured complex when the snapshot says there is no pulse", () => {
    const silenced = pacing({ pulsePresent: false });

    expect(planPulseOnsets({ rhythm: asystole(), pacing: silenced }, WINDOW)).toEqual([]);
  });

  it("PM-04 gives the pulses of a captured complex when the flag is set or absent", () => {
    const expected = Array.from({ length: 12 }, (_, index) => 1040 + index * 1000);

    expect(
      planPulseOnsets({ rhythm: asystole(), pacing: pacing({ pulsePresent: true }) }, WINDOW),
    ).toEqual(expected);
    expect(planPulseOnsets({ rhythm: asystole(), pacing: pacing() }, WINDOW)).toEqual(expected);
  });

  it("PM-04 keeps the pulses of intrinsic beats that pacing does not suppress when the flag is unset", () => {
    const silenced = pacing({ pulsePresent: false, currentMa: 40 });

    expect(planPulseOnsets({ rhythm: sinus(), pacing: silenced }, WINDOW)).toEqual(
      qrsOnsetsOf("sinus"),
    );
  });
});

function rhythmOfCase(pulseCase: PacingPulseCase): PatientRhythm {
  switch (pulseCase.rhythm) {
    case "asystole":
      return asystole();
    case "pea":
      return pea();
    case "fibrillation":
      return fibrillation();
    case "sinusBradycardia":
      return PatientRhythmSchema.parse({ ...sinus(), rateBpm: 40 });
  }
}

describe("PM-04 pulses drawn from the expected snapshot of each case", () => {
  it.each(pacingPulseCases().map((pulseCase) => [pulseCase.name, pulseCase] as const))(
    "PM-04 %s: paced pulses are drawn exactly when the pulse flag is set",
    (_name, pulseCase) => {
      const rhythm = rhythmOfCase(pulseCase);
      const base = pacing({
        currentMa: pulseCase.pacing.currentMa,
        captureThresholdMa: pulseCase.pacingResponse.captureThresholdMa,
        mechanicalCapture: pulseCase.pacingResponse.mechanicalCapture,
      });
      const flag = pulseCase.expected.pulsePresent;

      const drawn = planPulseOnsets({ rhythm, pacing: { ...base, pulsePresent: flag } }, WINDOW);
      const silent = planPulseOnsets({ rhythm, pacing: { ...base, pulsePresent: false } }, WINDOW);

      expect(drawn.length > silent.length).toBe(flag);
      if (!flag) {
        expect(drawn).toEqual(silent);
      }
      if (!flag && rhythm.category === "nonPerfusing") {
        expect(drawn).toEqual([]);
      }
    },
  );
});

describe("pulses before a perfusing rhythm", () => {
  it("gives a perfusing rhythm pulses before its start, as if it had always run", () => {
    const onsets = planPulseOnsets({ rhythm: sinus(10_000) }, { fromMs: 0, toMs: 20_000 });
    const before = onsets.filter((onset) => onset < 10_000);

    expect(before.length).toBeGreaterThan(8);
    expect(before.at(-1) ?? 0).toBeGreaterThan(9000);
  });

  it("does not invent pulses before a rhythm without output or after one", () => {
    expect(planPulseOnsets({ rhythm: pea(10_000) }, { fromMs: 0, toMs: 20_000 })).toEqual([]);
    const afterFibrillation = planPulseOnsets(
      { rhythm: sinus(10_000), previousRhythm: fibrillation() },
      { fromMs: 0, toMs: 20_000 },
    );

    expect(afterFibrillation.every((onset) => onset >= 10_000)).toBe(true);
  });

  it("continues the pulses of a perfusing rhythm into the next perfusing rhythm without a gap", () => {
    const onsets = planPulseOnsets(
      { rhythm: { ...sinus(10_000), rateBpm: 130 }, previousRhythm: sinus() },
      { fromMs: 0, toMs: 20_000 },
    );
    const gaps = onsets.slice(1).map((onset, index) => onset - (onsets.at(index) ?? 0));

    expect(Math.max(...gaps)).toBeLessThan(1500);
    expect(Math.min(...gaps)).toBeGreaterThan(300);
  });

  it("gives the pulses of a window the pulses of any larger window before the start", () => {
    const rhythm = sinus(10_000);
    const whole = planPulseOnsets({ rhythm }, { fromMs: 0, toMs: 20_000 });
    const part = planPulseOnsets({ rhythm }, { fromMs: 6000, toMs: 12_000 });

    expect(part).toEqual(whole.filter((onset) => onset >= 6000 && onset < 12_000));
  });
});
