# Waveform engine

`@openresus/waveforms` turns a rhythm descriptor and parameters into samples. It is pure and
deterministic.

## Model

1. **Beat schedule.** `createBeatSchedule(rhythm)` takes the `rhythm` of a patient snapshot
   (generator descriptor, `rateBpm`, `seed`, `startedAtMs`) and returns `{ beatsBetween(t0, t1) }`,
   giving beat events (`{ at, kind, qrsMs, conducted, beatIndex, pWaveAt? }`) in session time. Rate
   variability and conduction patterns (e.g. Wenckebach cycles, dropped beats) are part of the
   schedule, driven by the seeded RNG. Same seed -> same beats on every device. Details: "Beat
   schedule" below.
2. **Beat morphology.** Each beat kind has a template: a sum of Gaussian/asymmetric pulses for P, Q,
   R, S, T in mV, defined in data. Every pulse, and every component of a continuous signal, carries
   one 3-D heart vector `(x, y, z)` in mV (x left, y inferior, z anterior); a lead is the dot
   product with a fixed lead vector (`LEAD_VECTORS`), so 12 leads are consistent by construction.
   - The lead matrix is in `twelve-lead.md` section 2 (ADR 0016): Einthoven limb leads and the Dower
     rows for V1 to V6. The one exception is the near-field chest term of the AF f-waves (ADR 0019:
     a per-lead share of one component in V1 and V2, never in a limb lead).
   - The normal, junctional, flutter-conducted and both bundle-branch block templates and
     the ventricular, ventricular tachycardia, escape and paced templates are tuned in all
     twelve leads ("Beats" below), and so are the continuous signals ("Continuous signals"
     below).
3. **Continuous rhythms** use seeded generators instead of beats: VF is the sum of three cycle
   sequences, the flutter waves a loop of two sawtooth components and the fibrillatory waves of
   atrial fibrillation two sums of wandering oscillators, each component a heart vector times its
   own seeded time course; asystole is the baseline wander alone.
4. **Overlays** are added after sampling: CPR compression artefact, motion noise, mains-like noise,
   shock artefact and amplifier recovery, pacing spikes, paced complexes.
5. **Other channels:** pleth (per beat, delayed ~200 ms from R, amplitude from perfusion) and
   capnogram (per breath from RR, plateau = EtCO2; during CPR small oscillations), both as functions
   of session time. There is no invasive pressure channel (a feature idea in `docs/ideas.md`).

## API

```ts
sampleEcg(input: EcgSampleInput): Float32Array   // rhythm, previousRhythm?, lead, t0Ms, count, sampleRateHz?, overlays?, pathology?
sampleEcgLeads(input: EcgLeadsSampleInput): EcgLeadSamples   // rhythm, leads, t0Ms, count, sampleRateHz?, overlays?, pathology?
samplePleth(input: PlethSampleInput): Float32Array
sampleCapnogram(input: CapnogramSampleInput): Float32Array
```

Sample rates: ECG 250 Hz, pleth 100 Hz, CO2 20 Hz.

`sampleEcgLeads` returns `{ leads, samples }`: the requested leads (non-empty, without duplicates)
in the order asked and one `Float32Array` per lead. Its input has no `previousRhythm`. Both
functions take the optional `pathology` (the snapshot's `ecgPathology`, validated with
`EcgPathologySchema`; see "ACS layers"). The heart vector API is `HeartVector`,
`LEAD_VECTORS` and `projectOnLead(vector, lead)`.

## Device-side coupling

- **Pacing:** the device passes its pace pulse times as an overlay input.
  - For each pulse, a spike is added; if `currentMa >= captureThresholdMa`, the next intrinsic beat
    inside the refractory window is suppressed and a paced complex (wide QRS, discordant T) is
    generated at the pulse.
  - With the optional `capturedPulseTimesMs` the capture is decided per pulse instead: the device
    records `flags.pacingCaptured` of the snapshot when it delivers a pulse and lists the times of
    the capturing pulses, so a redraw never changes a past pulse; the current and the
    threshold are then not used for the capture. The heart must still be out of its refractory
    period, as below.
  - With `spikes: false` no spike is added (the default is `true`); a device that draws its own pace
    marker sets it.
- **Refractory table:** `refractoryMsForRate(effectiveRate)` is the refractory period of the pacer
  (OQ-072): linear from 270 ms at 40 PPM to 180 ms at 170 PPM on the effective rate (the set rate,
  or a quarter of it during PAUSE), clamped to that range and rounded to whole milliseconds. The
  device gives it as `refractoryMs` of the overlay and uses it for its demand logic; the constants
  are `REFRACTORY_AT_SLOWEST_MS`, `REFRACTORY_AT_FASTEST_MS`, `REFRACTORY_SLOWEST_PPM` and
  `REFRACTORY_FASTEST_PPM`.
- **Sensing:** `sensedQrsBetween({ fromMs, toMs, pacing, beatsBetween })` is the
  one pure function that tells which QRS complexes a device with an ECG source on channel 1 senses
  in a period.
  - It plans the pacing with the same `planPacingForWindow` that `sampleEcg` draws from, so the
    paced complexes of capturing pulses are sensed (`paced: true`, 160 ms wide, 40 ms after the
    pulse) and the intrinsic beats whose ventricular part the plan suppresses are not.
  - Every other beat with a QRS is sensed, without an amplitude threshold and independent of the ECG
    size (OQ-330).
  - `sensedFromPlan(plan, intrinsic, window)` is the same rule over a plan the caller already has.
  - The QRS detector of the device and its demand pacing logic use it.
- **Shock artefact:** the device passes shock times; the engine adds a saturation and recovery
  segment. A device passes only the shocks it delivered itself (MonitorL15, MonitorC3, MonitorD3 and
  MonitorG1); the server does not publish shocks, and MonitorB8, which has no therapy, passes none.
- **Rhythm change:** when the snapshot rhythm changes, the engine cross-fades over 1 beat or 500 ms
  at the next beat boundary to avoid discontinuities.

## Beat schedule

`parseGenerator(descriptor)` validates a generator descriptor with a Zod schema per generator id
(strict: unknown or missing parameters are rejected) and returns the typed generator or throws a
`WaveformError`. The parameters per generator are those of the table in `physiology.md` ("Catalogue
data").

`createBeatSchedule(rhythm)` is a pure function of the rhythm. `beatsBetween(t0, t1)` returns the
events with `t0 <= at < t1` in order of `at`. The result of any window is independent of earlier
calls: randomness of beat `n` comes from the seed and the index `n` (`rng.fork("jitter:<n>")`),
never from a running stream. `beatsBetween(0, 10 s)` equals `beatsBetween(0, 3 s)` followed by
`beatsBetween(3 s, 10 s)`. A window may be at most one hour long.

### Event

- `at` is the onset of the QRS in whole milliseconds.
- `kind` is the origin of the beat (`sinus`, `atrial`, `junctional`, `ventricular`, `escape`,
  `paced`) and selects the morphology template.
- `qrsMs` is the QRS duration.
- `conducted` is true when the QRS follows an atrial impulse through the AV node.
- `pWaveAt` is the onset of the P wave of the beat, absent when the beat has none.
- `beatIndex` is the index of the event in its stream (the grid index the stream uses, 0 for the
  first beat of the rhythm), so the same beat has the same index in every window. For Mobitz I and
  II it counts P waves (`beatIndex % pWavesPerCycle` is the position in the cycle); a third-degree
  block counts its P waves and its escape beats separately. The polymorphic twist phase comes from it.

A P wave without a QRS (dropped beat of a second-degree block, independent atrial wave of a
third-degree block) is an event with `qrsMs` 0, `conducted` false and `pWaveAt` equal to `at`. No
event lies before `startedAtMs`, and the first beat of a rhythm lies exactly on it (the first P wave
for rhythms with P waves).

### Rate and variability

The grid of a rhythm is `60000 / rateBpm` ms apart. Beat `n` is moved off the grid by a seeded
displacement (zero for `n = 0`). `rateVariability` is the standard deviation of the beat interval
relative to its mean. In a sinus rhythm (`sinus`, `av-block-1`) half of the variance is respiratory
(a sine with a seeded period of 3 to 5 s and a seeded phase), half is beat-to-beat noise (normal,
cut at 3 standard deviations); in the other rhythms with a `rateVariability` it is all noise. The
displacement is limited so that two QRS complexes are never closer than 200 ms.

| Generator                               | Beats                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sinus`, `av-block-1`                   | `sinus` beats, conducted, P wave `prMs` before the QRS, respiratory variability                                                                                                                                                                                                                                                                               |
| `atrial-fibrillation`                   | `atrial` beats, conducted, no P wave, irregularly irregular (noise only)                                                                                                                                                                                                                                                                                      |
| `atrial-flutter`                        | `atrial` beats, conducted, no P wave; flutter waves at `atrialRateBpm` from the start; conducts in whole ratios: one QRS after every `ratio` waves with `ratio = clamp(round(atrialRateBpm / rateBpm), 1, 8)` (the `conductionRatio` parameter when the rhythm has no rate), so the ventricular rate is `atrialRateBpm / ratio` (300: 300, 150, 100, 75, ...) |
| `svt`                                   | `atrial` beats, conducted, no P wave                                                                                                                                                                                                                                                                                                                          |
| `junctional`                            | `junctional` beats, not conducted; `pWave: inverted` puts a P wave directly after the QRS (`at + qrsMs`), `absent` has none                                                                                                                                                                                                                                   |
| `wenckebach`                            | P waves at `rate * pWavesPerCycle / (pWavesPerCycle - 1)`; PR is `prStartMs + position * prIncrementMs`; the last P wave of a cycle is dropped                                                                                                                                                                                                                |
| `mobitz-2`                              | as `wenckebach` with the constant PR `prMs`                                                                                                                                                                                                                                                                                                                   |
| `av-block-3`                            | P-only events at `atrialRateBpm` (first one after a seeded fraction of a period), independent `escape` beats at `rateBpm`                                                                                                                                                                                                                                     |
| `ventricular`                           | `ventricular` beats, not conducted, no P wave                                                                                                                                                                                                                                                                                                                 |
| `polymorphic-vt`                        | regular `ventricular` beats; the twist (`twistCycleBeats`) is a morphology matter                                                                                                                                                                                                                                                                             |
| `paced`                                 | regular `paced` beats, no P wave                                                                                                                                                                                                                                                                                                                              |
| `fibrillation`, `asystole` (continuous) | no beats: the schedule is empty                                                                                                                                                                                                                                                                                                                               |

`createBeatSchedule` throws `WaveformError`: `INVALID_RATE` (a beat-based rhythm without a rate
above 0; a flutter may have no rate, but not a rate of 0), `INVALID_TIMING` (the pattern would put
QRS complexes closer than 200 ms), and the codes of `parseGenerator`.

## ECG sampling

`sampleEcg({ rhythm, previousRhythm?, lead, t0Ms, count, sampleRateHz?, overlays? })` returns
millivolts as a `Float32Array` for `[t0Ms, t0Ms + count / sampleRateHz)`, 250 Hz unless
`sampleRateHz` (25 to 2000) says otherwise. The result is a closed form of session time: any window,
asked in any order or in parts, gives the same samples (within 1e-6). Input is validated with Zod; a
violation throws `WaveformError` `INVALID_SAMPLE_INPUT` (unknown lead, invalid count or overlay, a
window too long for the schedule, a `previousRhythm` that starts after the current rhythm), and the
errors of `createBeatSchedule` pass through.

### Beats

Every event of the schedule is drawn with the template of its kind (`normal`, `junctional`,
`bundle-branch-block` = the left bundle-branch block, `right-bundle-branch-block`,
`flutter-conducted`, `ventricular`, `ventricular-tachycardia`, `escape`, `paced`): asymmetric
Gaussian pulses for P, Q, R, S, T (and U below 100 bpm), each with a heart vector. A lead shows the
dot product of the heart vector with the lead vector (`twelve-lead.md` section 2), so I + III = II
and aVR + aVL + aVF = 0 hold in every sample of the heart vector. The limb leads are the Einthoven
idealisation: the lead II vector points to 60 degrees in the frontal plane.

- **Normal beat.** The `normal` template is tuned to the adult male targets of `twelve-lead.md`
  section 3 (R-wave progression with the transition at V3 or V4, biphasic P in V1, septal q in I,
  aVL, V5 and V6, upright T in V2 to V6, the physiological J level of V1 to V4). The `junctional`
  and `flutter-conducted` beats share its QRS and T (the flutter-conducted T is the normal T at 0.4
  of its size). Every change of the three has a zero projection on lead II (`shiftOffLeadII` in
  `heart-vector.ts`), so no lead II golden of a narrow rhythm changed.
- **Simple QRS (NF-02 to NF-04).** The QRS is simple in every lead: at most three lobes of
  0.05 mV or more, lead III rS, I and aVL qRs without r', V1 to V3 rS or RS without q and r'. The J
  level of V1 to V4 is carried by the J level pulse alone (a short rise at the end of the QRS,
  decaying into the T wave; the terminal s pulse points back and carries none of it). R in V5 and V6
  is tuned in the widened windows of `twelve-lead.md` section 7.
- **P waves.** The sinus P wave (also the P of both bundle-branch blocks and the P-only events of
  the AV blocks) is largest in II: P in I at most 0.7 of it, in V3 to V6 lower, biphasic in V1,
  frontal axis 45 to 65 degrees (NF-05). The retrograde P of the junctional beat points up and to
  the left (frontal axis -60 to -90 degrees, lead II -0.100 mV, positive in aVL, 0 to
  +0.05 mV in V1; NF-07).
- **Bundle-branch blocks.** The left bundle-branch block has a broad notched R without q in I, aVL,
  V5 and V6 (R in aVL at least 0.6 of R in I), RS in V4 (R and S at least 0.3 mV), QS in V1 to V3, a
  lead III whose lobes are all at least 0.25 `qrsMs` wide at half height, and ST segment and T wave
  against the QRS (ST at J 10 % to 15 % of the deflection); its pulses are fitted in all leads,
  lead II included (NF-08). The right bundle-branch block has rsR' in V1, a wide S in I
  and V6 and T negative in V1 and V2.
- **Ventricular wide complexes.** They are written as a lead II voltage plus a shift off
  lead II per pulse (`alongLeadII`, `shiftOffLeadII`), so lead II is tuned on its own and the other
  eleven leads follow from the shifts.
  - The idioventricular beat (`ventricular`, QRS 160 ms) is left-bundle-branch-block-like with an
    inferior axis (+60 to +100 degrees; QS in V1 and V2, broad R in V6, II, III and aVF), an
    isoelectric segment and a discordant T (WC-04).
  - The escape beat is the QRS and T pulses of the right bundle-branch block, stretched to the
    beat's `qrsMs` (WC-05).
  - The paced beat is right ventricular apical pacing, left-bundle-branch-block-like with a left
    superior axis (-30 to -90 degrees; QS in V1 and V2, I and aVL net positive, II, III and aVF net
    negative) and a discordant ST-T; the spike stays the overlay's (WC-06). The paced T wave is
    positive in V1 to V3.
  - The visible QRS of each (the time in which the summed Q, R and S pulses are at least 2 % of
    their maximum) is within 10 % of `qrsMs` and starts no earlier than 10 % of `qrsMs` before the
    onset (WC-03).
  - Their QRS pulses scale with `qrsMs`; the QRS of the idioventricular, escape and paced templates
    is about 1 mV peak to peak in lead II at the reference amplitude (`amplitudeMv` 1); the QT
    interval follows the cube root of the beat interval.
- **No narrow lead (VW-01, VW-02, VW-03, VW-05, VW-06).** No lead of the VT, idioventricular
  and paced beats is narrow (the readings are in "Quality rules"): the three QRS pulses and the T
  pulse of the VT complex and the pulses of the paced complex are fitted as a whole for it, and
  the idioventricular pulses by their shifts off lead II.
- **Polymorphic VT.** It rotates every vector of the VT complex of beat `n` about the fixed unit
  axis `(0, 0.7071, 0.7071)` (between inferior and anterior; `TWIST_AXIS` in `beat-render.ts`) by
  `360 x (beatIndex mod twistCycleBeats) / twistCycleBeats` degrees (WC-07, VW-04;
  `rotateAboutAxis`, Rodrigues' formula in `heart-vector.ts`), without any change of amplitude. A
  turn about z would keep V1 to V3, which see almost only the z part, constant; about this axis
  every lead changes the polarity of its main QRS deflection at least twice over a twist cycle and
  has a QRS peak-to-peak ratio (largest over smallest beat) of at least 2, and lead II waxes and
  wanes by a factor of at least 3.
- **No pace spike of its own.** The template `paced` and the catalogue
  rhythm `paced` (`selectable: false`) draw no pace spike: they are shown with spikes only under a
  device's pacing overlay (TL-09), and the review page of the rhythm carries a note in its header
  (`NO PACE SPIKES: SHOWN ONLY UNDER A PACING OVERLAY`).

### One render for all leads

`sampleEcg` and `sampleEcgLeads` share one renderer. The rhythm, every pulse shape, every continuous
component, the noise overlays and the paced complexes are worked out once per call as a heart vector
over the window; each requested lead is then its projection plus the overlays of the amplifier (pace
markers and shock artefact, below). "Every continuous component" is every component of VF, of the
flutter waves and of the fibrillatory waves of atrial fibrillation: each once per call, whatever the
number of leads (CS-05). The leads of a record are simultaneous by construction. `sampleEcgLeads`
gives for every lead the samples of `sampleEcg` within 1e-6 mV.

Benchmark (`pnpm exec tsx tools/waveform-render/src/main.ts bench`, median of 7 runs, 12 leads x 10
s at 500 Hz, on an idle development machine with a load below 1; the target is for such a machine,
CS-05):

- atrial fibrillation, target below 120 ms: 76 to 77 ms in three runs (two components, 36 and 18
  oscillators, and the near-field term, which adds two chest additions that reuse the value of
  component 2);
- flutter 20.4 to 20.7 ms;
- VF 19.5 ms;
- the other catalogue rhythms 10 to 21 ms.

### VT complex

A `ventricular` beat at 100 bpm or more (the catalogue has VT at 100 to 250 and idioventricular
rhythm at 20 to 40) and every beat of `polymorphic-vt` use the template `ventricular-tachycardia`.
Idioventricular beats keep the `ventricular` template.

- **WC-01:** a 3-D loop of three QRS pulses that turn in one sense plus a discordant T pulse,
  right-bundle-branch-block-like with a left superior axis (frontal axis -60 to -120 degrees; V1 net
  positive; V6 with R/S below 1; II, III and aVF net negative; aVR net positive; at least 8 of the
  11 leads other than II correlate below 0.95 with lead II over 10 s).
- **WC-02:** in lead II the QRS is one smooth negative lobe and the T a positive lobe, so the trace
  has exactly one maximum and one minimum per complex, no jump or corner and no isoelectric segment
  at 150 bpm or more. It is 0.8 to 1.2 mV peak to peak at 150 to 200 bpm with `amplitudeMv` 1 (about
  0.9 mV; 0.8 at 250 bpm), a wider `qrsMs` gives a wider lobe, and the beat frequency carries at
  least 85 % of the lead II energy at 150 to 250 bpm (measured 0.86 to 0.98).
- **WC-03:** the visible QRS is within 10 % of `qrsMs` (VT 160 and 180 ms).
- **WC-07:** polymorphic VT rotates this complex per beat about the fixed axis `(0, 0.7071, 0.7071)`
  (see "Beats" above), and no lead is flat in it.
- **VW-03** fits the three QRS pulses and the T pulse as a whole (centre, rise, fall and
  both shifts of every pulse; the lead II value of each pulse stays within WC-02), so that no lead
  is a narrow spike (VW-01) and the T wave is discordant wherever the QRS is large (VW-02).

### Continuous signals

Every signal is a sum of components, each a heart vector times its own seeded time course, evaluated
once per call. In the lists the vectors are written as "lead II value, shift perpendicular to lead
II in the frontal plane (towards lead I), shift to the front" in millivolts per millivolt
(`alongLeadII`, `shiftOffLeadII`). A component that is perpendicular to lead II is invisible in lead
II.

#### VF (CS-01, CS-02)

`fibrillation` is three components, each a sequence of cycles on a seeded displaced grid, like the
beat schedule, from its own fork of the rhythm seed (`fibrillation`, `fibrillation-2`,
`fibrillation-3`).

- The cycle count is the phase of a slowly walking mean frequency (centred on `rateBpm` times 1,
  1.12 and 0.9, limited to 4 to 7 Hz).
- Each cycle lasts 130 to 280 ms and has its own seeded amplitude (a correlated walk, the strongest
  cycle of every block of 6 at the full target) and its own smooth biphasic shape (ratio of fall to
  rise, skew, positive share, a notch on some cycles).
- The envelope varies irregularly with no fixed period and it never repeats.
- The vectors are (1, -0.32, -0.40), (0, 0.05, -0.70) and (0, -0.95, 0.45): 61 to 84 degrees apart
  as lines and out of one plane (the volume they span is 0.78 of the product of their lengths).
- Lead II sees the first alone, so its peak to peak is `shockAdvisory.peakToPeakMv` in any window of
  4 s (within 10 %), coarse above 0.5 mV and fine below 0.3 mV, each class with its own
  irregularity.
- Every other lead has 0.58 to 1.64 times the lead II peak to peak in every 4 s window (at least
  0.25 is required) and all 11 differ from lead II (absolute correlation below 0.95 over 10 s; at
  most 0.94).

#### Flutter waves (CS-03, AW-03 and AW-04)

A loop of two sawtooth components on the schedule's wave grid, so every QRS starts on a wave onset:
a sawtooth with trough share 0.25 (its peak is 1.8 times the trough) along (-0.94, 0.47, 0.60) and
the same sawtooth along (0, -0.45, 0.30), 0.17 of a wave ahead of it.

- The waves run mirrored in time (each component at `sawtoothShape(1 - frac(position + delay))`, the
  true mirror of the sum): in II, III and aVF every wave descends slowly from its maximum to its
  minimum (164 of 200 ms, 82 % of the period; at least 70 % is required) and returns steeply, the
  usual picture (the steep stroke is the rise).
- In II, III and aVF every wave is predominantly negative (most negative deflection 1.8, 3.4 and 2.4
  times the most positive).
- In V1 it is predominantly positive (1.6 times) with 0.210 mV peak to peak (at
  least 0.15 is required); V2 to V4 are positive (0.237, 0.169 and 0.088 mV) and V5 and V6
  predominantly negative (0.128 and 0.148 mV).
- The anterior shifts do not change the six limb leads.
- The lead II wave peak to peak is 0.2632 mV, and 9 of the 11 other leads differ
  from lead II (V3 and aVF correlate above 0.95, aVR 0.945).

#### Atrial fibrillation (CS-04, AW-01)

Irregular fibrillatory waves of 350 to 600 per minute (sums of wandering oscillators without a
dominant frequency, no P waves) in two components:

- the fork `fibrillatory`: 36 oscillators, vector (1, -0.50, -0.10); lead II is 0.1 mV peak to
  peak;
- the fork `fibrillatory-2`: 18 oscillators, vector (0, -0.40, 0.45), perpendicular to lead II.

Component 2 carries the near-field chest term of ADR 0019: V1 gets 1.0 and V2 0.3 mV per mV of the
component on top of their projection, added to the chest leads only (`DipoleSignal.nearField`,
`addChestShape`, as the ACS chest corrections), evaluated once per call like the component itself. A
share for a limb lead is refused (`INVALID_GENERATOR_PARAMS`), so lead II (within
1e-12 mV) and the identities stay exact.

Peak to peak relative to lead II over 10 s, median (range) of the ten test seeds:

| Lead | Median (range)      |
| ---- | ------------------- |
| V1   | 1.64 (1.42 to 1.89) |
| III  | 1.10 (0.85 to 1.22) |
| aVF  | 1.01 (0.87 to 1.11) |
| V2   | 0.95 (0.83 to 1.11) |
| aVL  | 0.64 (0.53 to 0.76) |
| aVR  | 0.60                |
| V5   | 0.41                |
| V6   | 0.43                |
| I    | 0.36                |
| V3   | 0.30                |
| V4   | 0.23                |
| II   | 1.00                |

- V1 is the largest lead in every seed (at least 1.29 times the next one), and III is larger than I
  in every seed (at least 2.3 times).
- The medians of I, aVL, V5 and V6 stay at 0.66 or below (at most 0.8 is required), those of III and
  aVF above 1.0 (at least 0.9) and aVL is at least 0.5 in every seed (at least 0.25).
- At 250 and 1000 Hz and from other starts of the window the numbers move by 0.1 at most.
- At least 8 of the 11 other leads differ from lead II (absolute correlation below 0.95): III, aVR
  and aVF correlate above 0.95 in three seeds, the next lead, aVL, at 0.86 at most.
- The near-field term is needed because a pure dipole with the Dower rows cannot make V1 the largest
  lead and keep I, aVL, V5 and V6 small (ADR 0019).

#### Baseline wander and asystole (CS-06)

Every rhythm has a slow baseline wander; asystole is the wander alone, below 0.08 mV peak to peak in
every lead. Beat rhythms draw nothing before `startedAtMs`.

### Overlays

The overlays (`cpr`, `motion`, `mains`, `shocks`, `pacing`) are added to the signal in this order:

1. noise (a heart vector, shared by all leads through their lead vectors);
2. paced complexes (heart vectors);
3. pace markers (2 mV, 20 ms, in every lead; not a heart vector);
4. shock artefact (rail of 4 mV for 150 ms, then exponential recovery with 500 ms, over everything;
   its polarity per lead follows the projection of a fixed vector).

The identities I + III = II and aVR + aVL + aVF = 0 hold for the heart vector, not under a pace
marker or after a shock, which are voltages of the amplifier in every lead.

Pacing is decided in the order of time.

- A pulse captures when the current reaches the threshold (or its time is in `capturedPulseTimesMs`)
  and the ventricles are not refractory: no intrinsic QRS onset and no earlier paced QRS onset lies
  within the refractory period (250 ms unless `refractoryMs` is given) before it. Otherwise only its
  spike is drawn.
- A capturing pulse suppresses the ventricular part of an intrinsic beat whose QRS onset lies in the
  refractory period after the pulse (the P wave remains); a beat is drawn whole or without its
  ventricular part by its onset, never cut.
- The decisions start at a pulse that does not depend on earlier ones, so every window gets the same
  ones.

### Rhythm change

With `previousRhythm` the old rhythm continues until its next QRS onset after `rhythm.startedAtMs`
(at once for VF and asystole, after 1500 ms at the latest), then the signal crosses over with a
smooth step within one beat of the new rhythm or 500 ms, whichever is shorter. Leave
`previousRhythm` out once the change is over.

### Review

- **Golden snapshots.** `pnpm waveforms:golden` writes them to two folders:
  - `packages/waveforms/src/ecg/golden/`: lead II of every catalogue rhythm;
  - `packages/waveforms/src/ecg/golden-12/`: all twelve leads of `sinus`, `junctional`,
    `bundle-branch-block`, `right-bundle-branch-block`, `vt-pulse`, `idioventricular`, `av-block-3`,
    `paced`, `vf`, `atrial-fibrillation` and `atrial-flutter`, and, with an ECG pathology at the
    default ST value of the preset, `sinus-stemiProximalLad-4.5-acute` and `sinus-nsteLateral-1.5`
    (`GOLDEN_12_RHYTHM_IDS` and `GOLDEN_12_PATHOLOGY_FILES` of
    `tools/waveform-render/src/golden-12.ts`), 625 samples at 250 Hz rounded to 1e-4
    mV.
- **Check.** `pnpm waveforms:check` compares them with the generator (part of `pnpm verify`; 1e-6 mV
  for lead II, 1e-4 mV for the 12-lead files). It also reports a file in a golden folder that no
  catalogue rhythm or plan entry writes, and a figure folder that lacks a planned figure or holds a
  file the figure table does not plan.
- **Review pages.** The 12-lead review pages show the layout of `twelve-lead.md` TL-05 at 4 px per
  mm from `sampleEcgLeads` at 500 Hz, with an ECG pathology printed in the page header.
- **Figures.** `pnpm waveforms:figures` writes every figure set from one table (`figureSets()` of
  `tools/waveform-render/src/figure-sets.ts`; with set names such as `twelve-lead-acs` it writes only those):

  | Folder                                       | Figures                                                                                                                                                                                                                  |
  | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `docs/figures/lead-ii/`                      | the lead II strips (25 mm/s, 10 mm/mV)                                                                                                                                                                                   |
  | `docs/figures/channels/`                     | the channel strips (`pnpm waveforms:render` writes only this set and the one above)                                                                                                                                      |
  | `docs/figures/twelve-lead-supraventricular/` | the 12-lead pages of the narrow-complex rhythms, PEA and both bundle branch blocks                                                                                                                                       |
  | `docs/figures/twelve-lead-ventricular/`      | those of the wide-complex rhythms: `vt-pulse`, `vt-pulseless`, `polymorphic-vt`, `idioventricular`, `av-block-3`, `paced`                                                                                                |
  | `docs/figures/twelve-lead-continuous/`       | those of the continuous signals: `vf`, `vf-coarse`, `vf-fine`, `atrial-fibrillation`, `atrial-flutter`, `asystole` (atrial fibrillation and flutter only here)                                                           |
  | `docs/figures/twelve-lead-acs/`              | the 47 pages of the fifteen ACS presets on sinus rhythm: the eight STEMI presets in the five stages at their default ST value, the seven other presets in their natural state (`<rhythm>-<preset>[-<st>][-<stage>].png`) |

- **Figure test.** A test (`figure-check.test.ts`) compares every committed figure with what the
  tool draws now by its decoded pixels (not by the file bytes, which depend on the zlib build) and
  fails on a missing or unplanned file.
- **Single pages.** The subcommand `twelve-lead` (`--out <dir>` and at least one `--rhythm <id>`,
  `--preset <id>` with `--st <mm>` and `--stage <id>`) draws single pages into any folder inside the
  repository, for pages outside the committed sets.

## ACS layers

The acute coronary syndrome pattern of `twelve-lead.md` section 4 is drawn as layers on top of the
beats. The sections 5 to 7 of that document hold the data and the clinical checks; this
section describes the mechanics of `packages/waveforms/src/ecg/acs/`.

- **Input.** `sampleEcg` and `sampleEcgLeads` take `pathology?: EcgPathology` (the protocol type of
  the snapshot field `ecgPathology`: preset, `stMm`, stage, `sinceMs`, `previous`). It is validated
  with `EcgPathologySchema`; an invalid value throws `WaveformError` `INVALID_SAMPLE_INPUT`. The
  engine call sites of the devices (MonitorL15 channels, MonitorC3 curves and the gain `Auto`, and
  the ECG samplers of MonitorB8 and MonitorD3) build their query in a pure function that carries
  `snapshot.ecgPathology`.
- **Layer data.** One `LayerSet` per preset and stage (`acs/layer-data.ts`, internal):
  - an optional ST layer (`vectorMm`, `chestCorrectionMm` per chest lead, the optional
    `normalJOffsetMm` per chest lead, `shape`);
  - an optional T layer (one or more pulses, each with `vectorMm`, `offsetMs`, `widthFactor`,
    `chestCorrectionMm` and the optional flag `coupledToSt`);
  - an optional Q/R layer (`vectorMm` and the R loss with its optional
    `chestShare` of the six chest leads, and the optional R gain pulse `gain`);
  - the `stFactor` of the stage.

  `ACS_LAYER_TABLE` is a `Record` over the fifteen preset ids, built from the preset data and the
  model data (see "Preset data" below). The tests pass their own generic table to the
  renderer (`renderLeads(window, leads, table)`).

- **Scaling.** Amplitudes are in millimetres at 10 mm/mV in the data.
  - The ST layer and its chest correction are multiplied by `stMm / defaultStMm` (`defaultStMm` is
    `ECG_PATHOLOGY_PRESETS[preset].st.defaultMm` of protocol, tied to the JSON by
    `acs/preset-constants.test.ts`) and by the `stFactor` of the stage; each factor is 1 where
    `stMm` or the stage is `null`.
  - The part `normalJOffsetMm` of a chest correction (the deepened presets, see "ST and T data")
    is multiplied by the `stFactor` of the stage only, not by `stMm / defaultStMm`: it offsets the
    J level of the normal template, so the drawn total at J follows the ST value in proportion
    (the depression set in the control panel for `stemiPosterior` and `deWinter`) at every value.
  - The Q/R layer and a T pulse do not scale with `stMm` or the stage, and no layer scales with
    `amplitudeMv`, with the two exceptions of the next two points (a coupled T pulse and the held T
    pulse of a stage).
  - One exception is a T pulse that the model data marks as coupled to the ST layer
    (`coupledToSt`): it and its chest correction scale with `stMm / defaultStMm`
    (`stValueFactorOf`, 1 where `stMm` is `null`) but not with the stage factor, so that a pulse
    that compensates the terminal part of the ST change keeps its proportion at every ST value.
  - The other exception is the held T pulse: the STEMI stages other than `acute` hold their T peak
    (`holdsTPeak` of the layer set). The beat gets one more T pulse along the ST layer, of the
    template's main T shape with its peak at the T peak, that takes back what the ST value adds to
    the ST layer at the T peak over the default ST value (the ST scale minus the stage factor,
    times the value of the ST shape at the T peak). The ST change at J still follows the ST value,
    and the T wave of the stage (an inversion in `evolved`, a tall T in `hyperacute`, a terminal
    inversion in `reperfused`) keeps its height at every ST value. At the default ST value the
    pulse is 0 and is left out.
  - The shape of the ST envelope does not change.
- **ST layer.** `d(t)`, the signal with the pathology minus the signal without it:
  - is 0 up to the J point minus 8 ms (`J_UPSTROKE_MS`, so the R, S and Q of the QRS span do not see
    it);
  - rises as a half cosine to its full value at J, where every lead changes by
    `projection(vector, lead) + correction(lead)`;
  - keeps the shape up to the peak `Tp` of the main T pulse (J + 198 ms times the QT stretch of the
    beat);
  - returns to 0 as a half cosine at the T end, which is the QRS onset plus 396 ms times the
    stretch, so it stretches with the QT like the T wave.

  The T end has a floor of 40 ms times the stretch after `Tp`. It applies when the QRS lasts longer
  than 158 ms times the stretch (for example a QRS of 120 ms at 200 bpm: T end at onset + 265 ms,
  layer end at onset + 279 ms), and then the layer returns to 0 after the T end of the measures, not
  by it, so that a very wide QRS does not give a step. No catalogue rhythm with a gated template
  reaches it.

  The shapes, measured as the ratio of `d` to `d(J)` in V3 of the test layer at 60 beats per minute
  (J + 8, +20, +40, +80 ms, the middle of J..Tp at J + 99 ms, and Tp):

  | Shape                     | J+8   | J+20  | J+40  | J+80  | middle | Tp    | Rule                                      |
  | ------------------------- | ----- | ----- | ----- | ----- | ------ | ----- | ----------------------------------------- |
  | `straight`                | 1.000 | 1.000 | 1.000 | 1.000 | 1.000  | 1.000 | at J + 40 ms within 5 % of J              |
  | `straightOrConvex`        | 1.002 | 1.015 | 1.053 | 1.137 | 1.150  | 1.000 | straight or convex (the mild convex form) |
  | `convex`                  | 1.004 | 1.024 | 1.088 | 1.228 | 1.250  | 1.000 | middle at least 110 % of J                |
  | `concave`                 | 0.994 | 0.966 | 0.877 | 0.681 | 0.650  | 1.000 | middle at most 80 % of J                  |
  | `upsloping`               | 0.964 | 0.909 | 0.818 | 0.636 | 0.550  | 0.100 | at J + 80 ms at most 70 % of J            |
  | `horizontalOrDownsloping` | 1.022 | 1.055 | 1.109 | 1.208 | 1.247  | 1.350 | at J + 80 ms at least 110 % of J          |

  The bulge and the dip are a squared sine, so no shape has a step right after J (the level moves by
  at most 4 % within 8 ms and 10 % within 20 ms).

- **Chest corrections** (ST and T) are not heart vectors. They are added per lead to V1 to V6 after
  the projection (`VectorBuffer.chest`, `addChestOffsets`), never to a limb lead, so the identities
  I + III = II and aVR + aVL + aVF = 0 hold exactly with any layer (the amplifier samples excepted).
  A layer with chest corrections only leaves the limb leads bit for bit unchanged.
- **T layer.** Each pulse has the asymmetric Gaussian shape of the template's main T pulse (peak 198
  ms after the end of the QRS, widths 56 and 34 ms, `MAIN_T_*_MS` of `template-data-narrow.ts`),
  moved by `offsetMs` and widened by `widthFactor`, all stretched with the QT; a negative pulse
  after a positive one is a biphasic T.
- **Q/R layer:** one pulse anchored at the QRS onset, centre 20 ms and standard deviation 7.5 ms
  after it (`QR_CENTRE_MS` and `QR_SIGMA_MS` of `acs/layer-render.ts`, AM-01), not stretched with the QRS, so at least 98 % of its area lies
  in the first 40 ms of every QRS of the gated templates (tested at 60 to 150 ms); the R loss
  and the R gain pulse (see below).
- **Gating.** Layers apply to beats drawn with the templates `normal`, `junctional` and
  `flutter-conducted` only, by template and not by `conducted` (junctional beats are not conducted).
  Bundle-branch block, ventricular, ventricular tachycardia, escape and paced templates, captured
  paced complexes, a beat whose ventricular part pacing suppresses, P-only events, VF, asystole, the
  flutter and fibrillatory waves and every overlay are unchanged, bit for bit.
- **Change per beat.** A beat whose start lies before `pathology.sinceMs` is drawn whole with
  `pathology.previous`; every later beat with the current value. The start is the earliest part of
  the beat, `min(QRS onset, pWaveAt)`: the P wave for a beat with the P wave before its QRS, the QRS
  onset for a beat without a P wave and for a junctional beat whose P wave lies after the QRS. So a
  beat that is already running when the change arrives always finishes with the previous value. There is no
  ramp and no cross-fade (ADR 0017).
- **No pathology.** With `pathology` absent, or with the current and the previous preset `none`, or
  with a table that has no layer for them, the renderer draws without layers: every sample
  of every rhythm and overlay case is bit-identical to the rhythm alone.

### Preset data

The data of the fifteen presets has two sources.

- The **preset data** is `acs/preset-targets.json`:
  the ST vectors, the chest corrections, the ST shapes of the presets and stages, the stage factors,
  the territory leads, the T peak targets and the tolerances. `acs/preset-targets.ts` is its typed
  loader: a strict Zod schema (every field, no extra key) parses the file at load time and a
  mismatch throws `WaveformError` `INVALID_PRESET_DATA`; the tolerances are read as numbers
  (`stToleranceMm`, `tToleranceMm`).
- The **model data** is what the file does not hold and the engine chooses to meet the clinical
  checks of `twelve-lead.md` sections 5 to 7: the T pulses (`acs/acs-t-data.ts`, per preset or
  stage; `pulse(offset, width, [I, II, V1 .. V6])` gives the height of a pulse in the leads that are
  independent in the model, and `acs/model-data.ts` turns it into a heart vector and chest
  corrections) and the Q/R layers of the stages `evolved` and `old` (`acs/acs-qr-data.ts`).

`acs/layer-build.ts` joins both into `ACS_LAYER_TABLE`: the ST layer, its shape and the stage factor
come from the loader and are never copied into the model data.

#### ST and T data

The preset data (`twelve-lead.md`, sections 4 to 6):

- the V1 to V4 depression targets of `stemiPosterior`, `stemiInferiorRca`, `stemiInferolateralLcx`
  and `deWinter` (V1 to V6) are deepened by the normal J level so that the drawn total at J is the
  depression the preset means; the deepening is the field `normalJOffsetMm` of these presets (the
  negative normal J level of each lead), which does not scale with the ST value;
- the NSTE presets have identity-consistent T targets for all six limb leads (read at J + 198 ms);
- the stage `reperfused` has the factor 0.2 and the optional text `st` (the loader's stage schema
  accepts it; an unknown stage field is still refused);
- the posterior preset has its own rules for the stages `hyperacute` and `reperfused`.

The model data:

- A T pulse can be coupled to the ST layer (`coupledPulse` of `acs/model-data.ts`). The pulses of
  `nsteLateral` and `diffuseSubendocardial` and the compensating acute pulses of the RCA, LCx and
  posterior presets are, so that the terminal part of an ST change that the template's T wave does
  not outlast leaves no dip below the baseline in V1 to V3 and no limb lead turns twice, at every ST
  value. In a lead with a normal J offset a compensating pulse is split in two by the share of the
  offset in the ST change at J of that lead (`acs/layer-build.ts`): the coupled part scales with
  the ST value, the rest does not, so the pulse follows the ST change of its lead.
- Three readings serve the new rules and are in `acs/t-readings.test-support.ts`: the number of
  turns of the signal from J + 80 ms to the T end with a hysteresis of 0.3 mm (`tTurns`), the lowest
  value from J + 198 ms to the T end (`tTailMinMm`), and how far the signal rises again after its
  first maximum (`tReRiseMm`). The rules that use them are in
  `acs/terminal-t-rules.test-support.ts`.

#### R loss

The R loss is the part of the Q/R layer that lets a lead lose R amplitude (twelve-lead.md section 4
item 4).

- Each pulse of the QRS of the template (the waves q, r and s) gets, in its own position, the vector
  `-f x max(0, v . d) x d`: the share `f` of its component towards the infarct, along the unit
  direction `d`, is removed. It is a change of the QRS vectors, so the identities stay exact.
- It stops at the J point (the removed force is weighted 1 up to 8 ms before J and falls as a half
  cosine to 0 at J, the complement of the rise of the ST layer), so the ST level at J is the one of
  the ST layer and the R, S and Q wave of the QRS span (which ends 8 ms before J) see all of it.
- The model data of a stage gives `f` and `d`. The direction is model data and not the ST vector:
  each preset has the direction that gives two
  contiguous leads of its territory a Q of 40 ms or more or a QS complex.

#### Chest restore (AM-02)

The chest restore (`chestShare` of `QrSpec`) adds back to a chest lead a share of the force the loss
removed: for every removed pulse the lead gets `-s x` the projection of the removed vector on the
lead, as an addition to that lead alone (`addChestShape`, like the chest corrections). A share of 1
restores the lead fully, 0 leaves the loss and a negative share removes more.

- The shares are keyed `V1` to `V6` (a `Partial<Record<ChestLead, number>>`, so a share for a limb
  lead does not compile) and a limb lead never gets one, so the limb leads and the identities are
  exact.
- The high lateral preset uses it to take R from I, aVL and II only (R in V3 to V6 at 88 to 95 % of
  the normal R).
- The anterolateral preset uses negative shares in V2 and V3, so that V3 keeps its QS while a loss
  direction that spares lead II (R 93 %, q 16 ms) acts on it.

#### Early pulse

The early pulse of the Q/R layer follows the loss direction, not the opposite of the ST vector that
section 4 item 4 gives: the pulse and the loss together give the Q wave of the preset's own
direction. Its height for the proximal LAD and anteroseptal presets is chosen so that it draws a
Q wave of 20 to 26 ms and QS complexes without a spike.

- A QS complex of a territory lead is read by `qrsDipHighMm` (`acs/qr-readings.test-support.ts`: the
  highest value from the first sample at or below -0.5 mm to the lowest sample). The rule holds when
  the QRS minimum comes first after the -0.5 mm crossing, so a QS whose second dip is deeper than
  the first is rejected.
- The early pulse is narrow, so the high lateral preset has a W in lead I that the rule accepts: at
  500 Hz it reads -6.0 mm at 18 ms, 0.0 mm at 40 ms (the baseline) and -4.7 mm at 60 ms (the S wave
  of the template), and the first dip is 1.2 mm deeper (1.20 to 1.26 mm in every sampling of
  `acs/acs-qr-sampling.test.ts`).
- The aVL lead has a deep first dip of -5.1 mm, a notch up to -1.8 mm that stays below -0.5 mm and a
  second dip of -3.7 mm.
- The W of lead I is not handled (`docs/ideas.md`; a second or a wider early pulse would
  remove it); with two exactly equal dips the first would be the lowest sample and the QS would
  pass.

#### R gain pulse (AM-03)

The R gain pulse (`gain` of `QrSpec`) is a pulse of the same shape as the early pulse with its
centre and standard deviation in QRS units, drawn with the early pulse and not changed by the loss
(the loss removes only template pulses).

- The posterior preset uses it with a loss of half of the forces towards the back (a pure z
  direction: the limb leads have no z, so their R stays exactly the normal R): centre 0.43 and
  standard deviation 0.13 of the QRS, 7 mm anterior, which gives V1 a smooth R of 46 to 48 ms with
  two lobes and the upright T of the posterior rule. A pulse that starts earlier (centre 0.4,
  standard deviation 0.15 and wider) lifts the PR baseline and lowers the measured T by 0.05 mm.
- The inferolateral LCx preset uses a gain pulse (centre 0.4, standard deviation 0.15, 3.5 mm
  anterior) for a V1 R of 1.8 x the normal R.

#### How the tests measure

Every test of the presets (`acs/acs-preset-st.test.ts`, `acs-preset-t.test.ts`, `acs-anchors.test.ts`,
`acs-stages.test.ts`, `acs-classifier.test.ts`) measures the beat of `twelve-lead.md` section 1:
rhythm `sinus` at 60 beats per minute (QRS 90 ms, no rate variability, the fixed seed), no overlays,
the fourth beat sampled at 500 Hz, with the measures of `ecg/measure/beat-measures.test-support.ts`
(extended by `criteria.test-support.ts` for the contiguous-lead criteria and
`wave-shapes.test-support.ts` for the duration of the R wave and the order of the two parts of a
biphasic T). The classification of the whole is in `twelve-lead.md` section 7; this document does
not repeat it.

- A rule is a named check with a verdict (`acs/rule.test-support.ts`). The ST rules read the change
  the pathology adds (the beat with the pathology minus the same beat without it); the rules that
  name the STEMI criteria and the T peak read the total signal; a bound on an ST change is read with
  the ST tolerance of the preset data.
- The ST shape of a stage is measured on the ST layer alone.
- The T targets of the NSTE presets, limb leads included, and their anchor "T inverted" are read at
  J + 198 ms.
- A chest lead whose T peak target is negative, or that an anchor calls "T inverted", must also be
  below the baseline at the T peak time of the normal template (J + 198 ms; at least half the
  target's magnitude, 0.5 mm where the rule gives no number), so the depressed ST segment at J + 80
  ms alone does not count as an inverted T wave.
- The stage `old` reads "T between -1 mm and the normal T" over the whole T window.
- The posterior stage `acute` reads "positive terminal T" as no value below -0.1 mm between the
  highest value of the T window and its end and a T end of at least -0.1 mm.
- Every T pulse of the model data peaks inside the T window, J + 80 ms to the T end.

## Pleth and capnogram sampling

- `samplePleth({ rhythm, previousRhythm?, perfusionIndex, t0Ms, count, sampleRateHz?, cpr?, pacing? })`
  returns the pleth in perfusion index percent at 100 Hz.
- `sampleCapnogram({ seed, startedAtMs, rr, etco2, t0Ms, count, sampleRateHz?, cpr? })` returns the
  capnogram in mmHg at 20 Hz.

Every result is a `Float32Array` and a closed form of session time: any window, asked in any order
or in parts, gives the same samples (pleth within 1e-5, capnogram within 1e-4). Input is validated
with Zod; a violation throws `WaveformError` `INVALID_SAMPLE_INPUT` (a value outside the ranges of
the vitals, a window too long for the beat schedule, a `previousRhythm` that starts after the
current rhythm).

`pacing` is the pacing overlay of the ECG plus `mechanicalCapture` (whether the heart contracts
after electrical capture) and the optional `pulsePresent` (the `flags.pulsePresent` of the snapshot,
PM-04). There is no invasive pressure channel (a feature idea in
`docs/ideas.md`).

### Which beats make a pulse

The pulses follow the beat schedule and the pacing decisions of the ECG.

- Every QRS of a rhythm of the category `perfusing` makes a pulse, also a ventricular beat that is
  not conducted from the atria; a P wave without a QRS (a dropped beat) makes none.
- A rhythm of the category `nonPerfusing` (PEA, VF, pulseless VT, asystole) makes none.
- A captured paced complex makes a pulse (its QRS onset is 40 ms after the pace pulse, as in the
  ECG) when `mechanicalCapture` is true and `pulsePresent` is not `false`, whatever the rhythm
  underneath (the patient model decides which rhythms allow mechanical capture, `physiology.md`),
  and a beat that pacing suppresses makes none.
- The flag keeps the curves in step with the numbers of the patient model: the model reports a pulse
  for a captured heart only when the paced systolic pressure reaches the pulse threshold
  (`physiology.md`), and the device passes that flag with the pacing overlay, so a paced complex
  gives a pleth pulse exactly when SpO2 and the blood pressure are shown. An absent flag does not
  silence the paced pulses; the flag has no effect on intrinsic beats.
- With `previousRhythm` the pulses of the old rhythm continue until the same boundary the ECG uses,
  then those of the new one start.

### Pleth

One pulse per beat, its foot 200 ms after the QRS onset (the delay is data). The trace is 0 at the
foot and `perfusionIndex` at the peak. With the beat length `T`:

- the upstroke from the foot to the peak takes 0.15 `T` (at least 80 ms, at most 180 ms) as a half
  cosine, so foot and peak are rounded;
- the dicrotic notch lies 0.125 `T` after the peak at 75 % of the pulse height, followed by a small
  rise of 4.5 % of the height (the dicrotic wave, 0.09 `T` after the notch);
- then a nearly linear decline to 0 at the end of the beat (rounded over the last 6 % of `T`), with
  no flat diastolic segment.

All pieces are cubic Hermite segments that share their knots, so the trace has no jump and no corner
from beat to beat. A perfusion index of 0 or `null` gives a flat trace. During CPR every compression
gives a pulse of at most 0.5 times the quality (percent); where a beat and a compression overlap the
higher counts. A perfusing rhythm is in steady state from the first sample.

### Compressions

Compression `n` starts at `n * 60000 / rateCpm` from session time 0 and has the size the ECG
artefact gives it, so one compression has the same size in every channel; the pulse is the positive
lobe of the artefact.

### Capnogram

Breath `n` starts at `startedAtMs + n * 60000 / rr`, moved by a seeded displacement of up to 10 % of
the interval (none for the first breath). With the breath period `T` and `etco2` `E`, a breath has:

- an inspiratory baseline of 0;
- an S-shaped upstroke (phase II, smooth start and end) to 0.9 `E` in 0.08 `T` (at least 120 ms, at
  most 350 ms);
- a plateau (phase III) that rises linearly from 0.9 `E` to `E` at the end of the exhalation, which
  takes 0.5 `T`, and that the upstroke joins with the slope of the plateau (no corner at the
  shoulder);
- a downstroke from `E` to 0.1 `E` in 0.06 `T` (at least 100 ms, at most 250 ms);
- a rounded foot that reaches 0 within another 150 ms.

The strokes and the foot shorten at very fast rates so a breath stays whole. The maximum of a breath
is `E`. During CPR the plateau dips by up to 15 % of `etco2` between compressions, scaled by the
quality. A patient who does not breathe (`rr` 0 or `null`) gives a small pulse with every
compression that peaks at 15 % of `etco2` and returns to 0 between compressions, so the trace does
not look like breathing; without compressions, or with `etco2` 0 or `null`, the trace is flat at 0.
The seed should stay the same while the patient breathes on.

### Review of the two channels

`pnpm waveforms:golden` writes the golden snapshots of the two channels to `golden/` folders beside
their code, `pnpm waveforms:check` compares them with the generator (part of `pnpm verify`), and
`pnpm waveforms:render` writes the PNG strips (ECG, pleth and capnogram of one case) to
`docs/figures/channels/`.

## Quality rules

### Golden tests

For each catalogue rhythm, a 10 s lead II strip at a fixed seed is snapshot-tested (numeric arrays,
tolerance 1e-6) and rendered to PNG for human review in `docs/figures/lead-ii/`. A subset of rhythms
and two ACS presets also have a 12-lead golden (`golden-12/`, tolerance 1e-4 mV, all files together
under 1 MB), and the 12-lead review pages are in the figure sets of `pnpm waveforms:figures`.

### 12-lead rules

- The normal beat meets the targets of `twelve-lead.md` section 3 in all twelve leads (P5 to P95,
  medians within 25 %, shape rules).
- No lead of any template is flat (QRS peak to peak at least 0.1 mV), and the visible QRS (the time
  in which the length of the summed Q, R and S pulses of the template is at least 2 % of its
  maximum) starts no earlier than 10 % of `qrsMs` before the QRS onset.
- The measurements are pure functions in `packages/waveforms/src/ecg/measure/`
  (`beat-measures.test-support.ts`): R, S and Q are read from the QRS onset to 8 ms before the J
  point (the ST upstroke belongs to the segment).
- The simple-QRS rules of the normal beat use three more readings of the same folder;
  `simple-qrs-rules.test-support.ts` holds the limits:
  - the QRS lobes: the QRS span split at the sign changes of the signal minus the baseline, each
    part keeping its extreme; parts under 0.05 mV in magnitude are dropped and remaining neighbours
    of the same sign merge; the count is the number of phases, and a lobe has a width at half of its
    extreme;
  - the r': the highest value after the S within the QRS span, 0 if there is none;
  - the frontal P axis: the angle of x = P area of lead I and y = (2 x P area of II - P area of I) /
    sqrt 3 over the 100 ms after the P onset.
- Over the whole catalogue (CS-07, `tools/waveform-render/src/catalogue-no-flat-lead.test.ts`, so a
  new rhythm is covered automatically): in every beat of every beat rhythm (10 s, default
  parameters) the QRS peak to peak is at least 0.1 mV in every lead (polymorphic VT too since
  VW-04, 0.24 mV at the least), VF as in "Continuous signals", asystole is exempt (below
  0.08 mV in every lead).

### Wide complexes

No lead of the templates `ventricular-tachycardia` (150 bpm / 160 ms and 180 bpm / 180 ms),
`ventricular` and `paced` is a narrow spike, and their T wave is discordant where the QRS is large
(`measure/wide-shape.test-support.ts`). Readings: the rhythm at its catalogue rate and `qrsMs`,
fixed seed, 500 Hz, the beats of a 10 s window, the median over the beats, baseline as in
`twelve-lead.md` section 1.

- **VW-01:** every lead whose QRS peak to peak is at least 0.25 mV has a time above 0.05 mV of at
  least 0.75 `qrsMs` (the milliseconds from 20 ms before the onset to J in which the deflection is
  larger than 0.05 mV in magnitude) and a dominant lobe (the QRS lobe with the largest extreme) of
  at least 0.3 `qrsMs` at half of its extreme. VW-01 also holds on other grids and with the window
  moved, not only on the 500 Hz fixture window: the tests `VW-01 ... at <rate> Hz from <start> ms`
  read 500 Hz from 4001, 4002 and 6003 ms and 1 kHz from 4000, 2000 and 4001 ms, each of the four
  rhythms with the reading "no narrow lead".
- **VW-02,** read on the template beat (1000 Hz, one beat at a one second interval): in every lead
  whose R or magnitude of S is at least 0.5 mV, the T peak has the sign opposite to the larger of R
  and S and a magnitude of at least 0.1 mV.
- The `escape` template is measured with the VW-01 reading and the numbers are not a rule.
- **VW-04,** polymorphic VT: over the beats of one twist cycle every lead changes the polarity of
  its main QRS deflection (the extreme with the larger magnitude) at least twice and the largest QRS
  peak to peak over the smallest is at least 2.

### Continuous 12-lead rules

In `continuous-twelve-lead.test.ts`:

- the AF f-waves meet AW-01 (above, read as peak to peak over 10 s relative to lead II over the ten
  seeds of the test, at 250 and 1000 Hz and from two starts of the window);
- the flutter waves meet AW-03 (descent from maximum to minimum at least 70 % of the period in II,
  III and aVF; lead II peak to peak within 1 % of 0.2632 mV) and AW-04 (V1 at least 0.15 mV and
  predominantly positive; V5 and V6 predominantly negative; the anterior shifts leave the limb leads
  unchanged within 1e-12 mV).

### Property tests

HR from the beat schedule matches `rateBpm` within the rhythm's variability; amplitude of VF
coarse/fine matches its descriptor.
