import { RATE_HZ } from "./ecg-fixtures.test-support.js";

/**
 * Spectral measurements of the continuous-signal tests (not exported from the package): the
 * strongest frequency of a signal, a Welch estimate of its power and two shape measures of the
 * spectrum. The samples are at {@link RATE_HZ}.
 */

/** The frequency between 1 and 12 Hz with the most power (Hann window, steps of 0.05 Hz). */
export function dominantFrequencyHz(samples: readonly number[]): number {
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  let strongest = 0;
  let strongestHz = 0;
  for (let hertz = 1; hertz <= 12; hertz += 0.05) {
    let real = 0;
    let imaginary = 0;
    samples.forEach((value, index) => {
      const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / samples.length);
      const angle = (2 * Math.PI * hertz * index) / RATE_HZ;
      real += hann * (value - mean) * Math.cos(angle);
      imaginary += hann * (value - mean) * Math.sin(angle);
    });
    const power = real * real + imaginary * imaginary;
    if (power > strongest) {
      strongest = power;
      strongestHz = hertz;
    }
  }
  return strongestHz;
}

/** Welch estimate (Hann segments of 2 s, half overlapping) of the power at the given frequencies. */
function welchPower(
  samples: readonly number[],
  frequenciesHz: readonly number[],
): readonly number[] {
  const length = 2 * RATE_HZ;
  const segments: (readonly number[])[] = [];
  for (let start = 0; start + length <= samples.length; start += length / 2) {
    const segment = samples.slice(start, start + length);
    const mean = segment.reduce((sum, value) => sum + value, 0) / length;
    segments.push(segment.map((value) => value - mean));
  }
  return frequenciesHz.map((hertz) =>
    segments.reduce((total, segment) => {
      let real = 0;
      let imaginary = 0;
      segment.forEach((value, index) => {
        const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / length);
        const angle = (2 * Math.PI * hertz * index) / RATE_HZ;
        real += hann * value * Math.cos(angle);
        imaginary += hann * value * Math.sin(angle);
      });
      return total + real * real + imaginary * imaginary;
    }, 0),
  );
}

/** Highest Welch power in 4 to 10 Hz divided by the median power there. */
export function spectralPeakOverMedian(samples: readonly number[]): number {
  const frequencies = Array.from({ length: 13 }, (_, bin) => 4 + bin * 0.5);
  const power = welchPower(samples, frequencies);
  const sorted = [...power].sort((a, b) => a - b);
  return Math.max(...power) / (sorted.at(Math.floor(sorted.length / 2)) ?? Number.NaN);
}

/** Share of the Welch power between 1 and 15 Hz that lies between the given frequencies. */
export function bandShare(samples: readonly number[], lowHz: number, highHz: number): number {
  const frequencies = Array.from({ length: 57 }, (_, bin) => 1 + bin * 0.25);
  const power = welchPower(samples, frequencies);
  const inside = frequencies.reduce(
    (sum, hertz, bin) => (hertz >= lowHz && hertz <= highHz ? sum + (power.at(bin) ?? 0) : sum),
    0,
  );
  return inside / power.reduce((sum, value) => sum + value, 0);
}
