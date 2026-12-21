# 12-lead ECG and acute coronary syndrome

The binding reference for three things the device specifications share:
the 12-lead lead system of the waveform engine, the acute coronary syndrome (ACS) pathology with its
presets and stages, and the shared 12-lead view of the device page.

Device behaviour (keys, prompts, timings, messages) stays in `docs/devices/<id>/`. The
`10-twelve-lead.md` files of MonitorL15, MonitorC3 and MonitorB8 point here for the view and the
signal. MonitorD3 (MD-24) and MonitorG1 (G1-PLT-070) have no 12-lead, so they have no such file and
none of the rules below applies to them.

The sources of the clinical numbers are in "Sources". The machine-readable copy of the preset data
is `packages/waveforms/src/ecg/acs/preset-targets.json`; the engine and the tests read it. Where this
document and the JSON differ, the JSON wins and the difference is a documentation bug.

Evidence tags:

- **[D]**: measured in the open PTB-XL / PTB-XL+ data (CC BY 4.0, see "Sources"); the per-lead
  features of PTB-XL+ that hold the ST level at J and at J + 80 ms, adult men with a normal ECG
  unless stated.
- **[G]**: guideline or consensus.
- **[S]**: clinical study.
- **[M]**: model value chosen for this simulator.

Presets are didactic types, not a diagnosis of the culprit artery: every artery can produce almost
every pattern.

Units: amplitudes in mm at 10 mm/mV (1 mm = 0.1 mV) unless a column says mV; times in ms.

## 1. Measurement definitions

These definitions are used by every test and every table below.

| Term                | Definition                                                                                                                                                                                                                                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Baseline            | Mean of the 20 ms before the QRS onset (PR segment). Tests measure on rhythm `sinus` at 60 bpm, seed fixed, without overlays.                                                                                                                                                                                                                   |
| J point             | QRS onset + the QRS duration of the beat (`qrsMs` of the beat schedule).                                                                                                                                                                                                                                                                        |
| QRS span            | R, S and Q are read from the QRS onset to 8 ms before the J point (`J_UPSTROKE_MS`), so that an ST shift at J is not read as an r or s wave.                                                                                                                                                                                                    |
| ST at J, ST60, ST80 | Signal minus baseline at the J point, J + 60 ms and J + 80 ms.                                                                                                                                                                                                                                                                                  |
| T peak              | Signed extreme of the signal minus baseline between J + 80 ms and the T end; a biphasic T has a positive and a negative peak. The T targets of the NSTE presets (section 5.3) are read at J + 198 ms instead: the signal minus baseline at the T-peak time of the normal template (the peak of its main T pulse, 198 ms after J at one second). |
| Q wave              | Initial negative deflection of the QRS; duration from the QRS onset to the first zero crossing; depth relative to the baseline.                                                                                                                                                                                                                 |
| QS                  | QRS without any positive deflection above 0.1 mm.                                                                                                                                                                                                                                                                                               |
| Contiguous leads    | aVL-I-(-aVR)-II-aVF-III in the frontal plane; V1-V2-V3-V4-V5-V6.                                                                                                                                                                                                                                                                                |
| STEMI criteria [G]  | ST elevation at J in 2 contiguous leads: >= 1 mm in every lead except V2-V3; in V2-V3 >= 2 mm (men >= 40 years), the simulator's reference patient.                                                                                                                                                                                             |
| ST depression [G]   | Horizontal or downsloping ST depression at J >= 0.5 mm in 2 contiguous leads (ST80 not above ST at J).                                                                                                                                                                                                                                          |
| T inversion [G]     | T peak <= -1 mm in 2 contiguous leads with a dominant R or R/S > 1.                                                                                                                                                                                                                                                                             |
| Pathological Q [G]  | Duration >= 40 ms and depth >= 25 % of the R amplitude in 2 contiguous leads, or QS (Fifth Universal Definition of MI, 2026).                                                                                                                                                                                                                   |

## 2. Lead system (ADR 0016)

Every pulse of a beat template and every component of a continuous signal carries one 3-D
heart vector `(x, y, z)` in mV: x points to the patient's left, y down (inferior), z to the
front (anterior). A lead value is the dot product with a fixed lead vector:

| Lead               | x      | y      | z      | Source                                                                   |
| ------------------ | ------ | ------ | ------ | ------------------------------------------------------------------------ |
| I                  | 1      | 0      | 0      | Einthoven idealisation                                                   |
| II                 | 0.5    | 0.8660 | 0      | Einthoven idealisation                                                   |
| III, aVR, aVL, aVF | -      | -      | -      | derived: III = II - I, aVR = -(I + II)/2, aVL = I - II/2, aVF = II - I/2 |
| V1                 | -0.515 | 0.157  | 0.917  | Dower forward matrix, Z sign turned to anterior                          |
| V2                 | 0.044  | 0.164  | 1.387  | Dower                                                                    |
| V3                 | 0.882  | 0.098  | 1.277  | Dower                                                                    |
| V4                 | 1.213  | 0.127  | 0.601  | Dower                                                                    |
| V5                 | 1.125  | 0.127  | 0.086  | Dower                                                                    |
| V6                 | 0.831  | 0.076  | -0.230 | Dower                                                                    |

The Dower values were checked against the published inverse matrix: their pseudo-inverse reproduces
all 24 inverse coefficients to three decimals. Two misprints of one review table (V5 x 2.125 and
V4 z -0.604) are corrected above.

The limb leads keep the Einthoven idealisation, so that the frontal plane of every existing
template, and with it every lead II golden snapshot, stays unchanged when the representation changes.
Einthoven's and Goldberger's identities hold by construction in every sample of the heart
vector.

Two things are not plain projections:

- **Atrial fibrillation** (ADR 0019). The fibrillatory waves add a share of one component
  to V1 and V2 only, a near-field term as the chest corrections of section 4 are. No limb lead gets
  it, so lead II and the identities stay exact.
- **Amplifier samples.** They are not projections and are excluded: the pace marker adds the same
  voltage to every lead (TL-09), and the shock rail and its recovery set each lead on its own.

## 3. Normal 12-lead targets [D]

The normal template (`normal`) is tuned to the medians of adult men with a normal ECG
in PTB-XL (n = 3 495) and must stay inside the P5-P95 range in every lead. Values in mV
(P5 / median / P95):

| Lead | R                  | S                     | T                     | ST at J              | ST80                 |
| ---- | ------------------ | --------------------- | --------------------- | -------------------- | -------------------- |
| I    | 0.36 / 0.77 / 1.31 | -0.29 / -0.05 / 0     | 0.10 / 0.22 / 0.41    | -0.03 / 0.01 / 0.05  | -0.01 / 0.03 / 0.09  |
| II   | 0.35 / 0.80 / 1.53 | -0.32 / -0.04 / 0     | 0.13 / 0.26 / 0.47    | -0.03 / 0.01 / 0.06  | -0.01 / 0.04 / 0.10  |
| III  | 0.03 / 0.20 / 1.09 | -0.88 / -0.13 / 0     | -0.14 / 0.05 / 0.23   | -0.03 / 0.00 / 0.04  | -0.04 / 0.00 / 0.05  |
| aVR  | 0 / 0.04 / 0.20    | -1.14 / 0 / 0         | -0.41 / -0.24 / -0.13 | -0.05 / -0.01 / 0.02 | -0.09 / -0.04 / 0.01 |
| aVL  | 0.06 / 0.43 / 1.02 | -0.49 / -0.07 / 0     | -0.05 / 0.09 / 0.25   | -0.03 / 0.00 / 0.03  | -0.02 / 0.01 / 0.06  |
| aVF  | 0.05 / 0.45 / 1.29 | -0.43 / -0.05 / 0     | -0.01 / 0.15 / 0.33   | -0.03 / 0.01 / 0.05  | -0.02 / 0.02 / 0.07  |
| V1   | 0.03 / 0.16 / 0.43 | -1.44 / -0.81 / -0.23 | -0.15 / 0.08 / 0.30   | 0.00 / 0.04 / 0.09   | -0.01 / 0.05 / 0.13  |
| V2   | 0.16 / 0.55 / 1.28 | -2.23 / -1.17 / -0.46 | 0.20 / 0.55 / 0.99    | 0.01 / 0.09 / 0.20   | 0.06 / 0.17 / 0.34   |
| V3   | 0.34 / 0.99 / 2.00 | -1.80 / -0.93 / -0.29 | 0.26 / 0.58 / 1.02    | -0.01 / 0.07 / 0.17  | 0.04 / 0.15 / 0.31   |
| V4   | 0.76 / 1.59 / 2.68 | -1.22 / -0.53 / 0     | 0.21 / 0.47 / 0.88    | -0.03 / 0.03 / 0.11  | 0.01 / 0.09 / 0.21   |
| V5   | 0.85 / 1.52 / 2.38 | -0.64 / -0.20 / 0     | 0.16 / 0.35 / 0.68    | -0.04 / 0.01 / 0.07  | -0.01 / 0.05 / 0.14  |
| V6   | 0.62 / 1.15 / 1.87 | -0.29 / 0 / 0         | 0.11 / 0.25 / 0.50    | -0.03 / 0.01 / 0.05  | -0.02 / 0.03 / 0.09  |

Global medians [D]: QRS 96 ms, PR 158 ms, QT 396 ms, frontal QRS axis 33 degrees, T axis 39 degrees.
The transition zone (first chest lead with R >= |S|) is V3 or V4 in 79 % of men.

Shape rules:

- P positive in I, II and aVF, negative in aVR, biphasic (positive then negative) in V1 [G].
- Septal q (< 30 ms, < 25 % of R) in I, aVL, V5 and V6 [G].
- No Q >= 30 ms outside III, aVR and V1.
- T positive in I, II and V2-V6 and negative in aVR [G].

No lead of any template is flat: the QRS peak-to-peak is at least 0.1 mV in every lead of every
template. The amplitude of a beat scales with `amplitudeMv` of the rhythm (1 = the
values above).

## 4. ACS pathology (ADR 0017)

The pathology is a property of the patient, not of the rhythm: the snapshot field `ecgPathology`
(protocol) keeps its value across rhythm changes. It holds:

- the preset;
- `stMm`, the ST value in mm in the preset's reference lead (ignored for presets without an ST
  value);
- the stage (STEMI presets only);
- `sinceMs`, the session time of the last change;
- `previous`, the previous value.

The beat that is running when a change arrives is drawn whole with the previous value, and the next
beat starts with the new one. There is no ramp.

The pathology changes beats whose QRS comes from the atria through the normal conduction system: the
templates `normal`, `junctional` and `flutter-conducted` (sinus rhythms, atrial fibrillation and
flutter, SVT, AV blocks, junctional rhythm). It does not change bundle-branch block, ventricular,
escape, paced and polymorphic beats, VF, asystole or the continuous signals. On those rhythms the
device shows no pathology and the control-panel card says so.

Layers, added to the beat after its template:

1. **ST layer.** A plateau pulse that starts at the J point and runs into the T wave, along
   the preset's ST vector, scaled by `stMm / defaultStMm` and the stage factor, with the shape
   of the preset or stage (`concave`, `straight`, `convex`, `upsloping`,
   `horizontalOrDownsloping`). It stretches with the QT of the beat.
2. **Chest correction.** A per-chest-lead ST offset (`chestCorrectionMm`) for the part of the
   pattern that one dipole cannot produce (near-field effects such as ST elevation in V2
   without V3-V5 in a high lateral infarction). It never changes a limb lead, so the
   identities stay exact. It scales like the ST layer.
3. **T layer.** Changes of the T wave per preset and stage (tall broad T, inversion, biphasic
   T), as a T-shaped pulse along a T vector plus chest corrections; targets in sections 5 and 6.
   A T pulse does not scale with the ST value or the stage unless the model data marks it as
   coupled to the ST layer. A coupled pulse scales with `stMm / defaultStMm`
   (1 for a preset without an ST value), not with the stage factor, so that a pulse that
   compensates the terminal part of the ST change keeps its proportion at every ST value. Coupled
   are the compensating acute pulses of `stemiPosterior`, `stemiInferiorRca` and
   `stemiInferolateralLcx` and the pulses of `nsteLateral` and `diffuseSubendocardial`. In a lead
   with a normal J offset only the share of the ST change without the offset is coupled; the rest
   of the pulse does not scale. In the stages other than `acute` a STEMI preset holds its T peak: a
   T pulse along the ST layer, peaking at the T peak, takes back what the ST value adds to the ST
   layer at the T peak over the default value, so the T wave of the stage keeps its height at
   every ST value. The shape of the ST envelope does not change.
4. **Q/R layer.** For the stages `evolved` and `old`, three parts that remove the initial forces
   towards the infarct, so that territory leads get pathological Q waves or QS and lose R
   amplitude:
   - **Early pulse, timed in milliseconds.** A pulse along the loss direction whose peak lies 20 ms
     after the QRS onset with a standard deviation of 7.5 ms. It does not stretch with the QRS, so a
     Q wave has the same duration in a narrow and a wide QRS; at least 98 % of its area lies in the
     first 40 ms of every QRS of the gated templates.
   - **R loss with a chest restore.** The share of every QRS force of the template that points
     towards the infarct (a unit direction per preset) is removed. A chest lead can get a share of
     the removed force back (`V1` to `V6`; 1 restores the lead fully, 0 leaves the loss, a negative
     share removes more), so the loss reaches the leads of the territory without taking R from the
     neighbouring chest leads. A limb lead never gets a share, so the loss stays an exact change of
     the heart vector and the identities hold.
   - **R gain pulse.** An optional pulse of the shape of the early pulse whose centre and width are
     fractions of the QRS (centre 0.4 to 0.43, standard deviation 0.13 to 0.15) along an anterior
     heart vector, for the presets whose R grows: `stemiPosterior` (with a loss of the forces towards
     the back) and `stemiInferolateralLcx`. A gain along z leaves every limb lead as it is.

The ST change at J that the pathology adds to lead `L` is
`((projection(stVector, L) + correction(L) - offset(L)) * stMm / defaultStMm + offset(L)) * stageFactor`,
where `offset(L)` is the normal J offset of a deepened lead (`normalJOffsetMm` of the preset data,
0 in every other lead). The preset tables
below list it for the default ST value and the stage `acute` (STEMI) or the natural state (other
presets). The normal beat keeps its own physiological J level (section 3). Rules that name the
STEMI, ST depression or T inversion criteria of section 1 apply to the total signal; every other ST
rule of sections 5 to 7 applies to the change.

For `stemiPosterior`, `deWinter`, `stemiInferiorRca` and `stemiInferolateralLcx` the depression
targets of V1 to V4 (V1 to V6 for `deWinter`) are the intended total at J minus the normal
template's J level, rounded to 0.05 mm, so that the drawn total at J is the
depression the preset means. The deepening, the negative J level of each lead, is the field
`normalJOffsetMm` of the preset data; it does not scale with the ST value, so the drawn total at J
follows the ST value in proportion at every value. Those J levels are V1 +0.55, V2 +0.86, V3 +0.81, V4 +0.40,
V5 +0.08 and V6 -0.13 mm; the template keeps its J levels within 0.1 mm of these values. The NSTE presets
and V3 of `stemiInferiorRcaRv` are not deepened. Section 3 lists PTB-XL medians, not these template
levels.

## 5. ACS presets

Fifteen presets. The instructor chooses one, sets the ST value of its reference lead where the preset has one, and the stage for STEMI presets. Protocol ids, labels, the STEMI subset, the ST ranges and the defaults live in `packages/protocol`. The vectors and corrections live in the JSON and are applied by the engine.

| Id                      | Group      | Pattern                                                                                       | Reference lead | Default ST | ST range (step)     |
| ----------------------- | ---------- | --------------------------------------------------------------------------------------------- | -------------- | ---------- | ------------------- |
| `stemiProximalLad`      | stemi      | STEMI anterior, proximal LAD (before the first septal and diagonal branch)                    | V3             | 4.5 mm     | 0.5-10.0 mm (0.5)   |
| `stemiAnteroseptal`     | stemi      | STEMI anteroseptal (mid LAD)                                                                  | V2             | 3.5 mm     | 0.5-10.0 mm (0.5)   |
| `stemiAnterolateral`    | stemi      | STEMI anterolateral (LAD with diagonal or lateral involvement)                                | V3             | 3.0 mm     | 0.5-10.0 mm (0.5)   |
| `stemiHighLateral`      | stemi      | STEMI high lateral (first diagonal branch)                                                    | aVL            | 1.5 mm     | 0.5-10.0 mm (0.5)   |
| `stemiInferiorRca`      | stemi      | STEMI inferior (distal RCA)                                                                   | III            | 2.0 mm     | 0.5-10.0 mm (0.5)   |
| `stemiInferiorRcaRv`    | stemi      | STEMI inferior with right-ventricular involvement (proximal RCA)                              | III            | 2.5 mm     | 0.5-10.0 mm (0.5)   |
| `stemiInferolateralLcx` | stemi      | STEMI inferolateral (LCx)                                                                     | II             | 1.5 mm     | 0.5-10.0 mm (0.5)   |
| `stemiPosterior`        | stemi      | STEMI isolated posterior (LCx or posterolateral branch)                                       | V2             | 2.0 mm     | 0.5-10.0 mm (0.5)   |
| `deWinter`              | equivalent | de Winter pattern (proximal LAD occlusion equivalent)                                         | V3             | 2.0 mm     | 0.5-5.0 mm (0.5)    |
| `hyperacuteT`           | equivalent | hyperacute T waves, anterior (earliest LAD occlusion)                                         | V2             | -          | fixed (no ST value) |
| `wellensA`              | equivalent | Wellens type A (biphasic T V2-V3, pain-free)                                                  | V2             | -          | fixed (no ST value) |
| `wellensB`              | equivalent | Wellens type B (deep symmetric T inversion V2-V3, pain-free)                                  | V2             | -          | fixed (no ST value) |
| `nsteLateral`           | nste       | NSTE-ACS, lateral subendocardial ischaemia                                                    | V5             | 1.5 mm     | 0.5-2.0 mm (0.5)    |
| `nsteInferior`          | nste       | NSTE-ACS, inferior subendocardial ischaemia                                                   | aVF            | 1.0 mm     | 0.5-5.0 mm (0.5)    |
| `diffuseSubendocardial` | nste       | diffuse subendocardial ischaemia with ST elevation in aVR (left main or three-vessel disease) | V5             | 2.5 mm     | 0.5-5.0 mm (0.5)    |

The range of `nsteLateral` ends at 2 mm: its T pulse is coupled to the ST layer, and above 2 mm the
T inversion grows beyond the pattern (V4 about -8 mm at 3 mm) or a limb T turns twice.

### 5.1 ST change at the J point, default ST value, acute stage or natural state [M]

The change the pathology adds to the ST level at J (the beat with the pathology minus the same beat without it); the normal beat keeps its own J level (section 3). Limb leads follow from I and II exactly; chest leads are the projection plus the chest correction. Positive = elevation. The V1 to V4 values of `stemiPosterior`, `deWinter`, `stemiInferiorRca` and `stemiInferolateralLcx` are deepened by the normal J level (section 4).

| Id                      |     I |    II |  III |   aVR |   aVL |   aVF |    V1 |    V2 |   V3 |    V4 |   V5 |    V6 |
| ----------------------- | ----: | ----: | ---: | ----: | ----: | ----: | ----: | ----: | ---: | ----: | ---: | ----: |
| `stemiProximalLad`      |  +0.5 |  -1.5 |   -2 |  +0.5 | +1.25 | -1.75 |  +2.5 |    +4 | +4.5 |  +2.5 |   +1 |     0 |
| `stemiAnteroseptal`     |     0 |  +0.3 | +0.3 | -0.15 | -0.15 |  +0.3 |  +1.5 |  +3.5 | +3.5 |    +2 | +0.5 |     0 |
| `stemiAnterolateral`    |    +1 |  +0.5 | -0.5 | -0.75 | +0.75 |     0 |  +0.5 |  +2.5 |   +3 |    +3 |   +2 |    +1 |
| `stemiHighLateral`      |  +1.2 |  -0.6 | -1.8 |  -0.3 |  +1.5 |  -1.2 |     0 |  +1.5 | +0.3 |     0 | +0.3 |  +0.5 |
| `stemiInferiorRca`      |  -0.5 |  +1.5 |   +2 |  -0.5 | -1.25 | +1.75 | -1.05 | -1.85 |   -2 |  -0.9 | +0.3 |  +0.5 |
| `stemiInferiorRcaRv`    |    -1 |  +1.5 | +2.5 | -0.25 | -1.75 |    +2 |    +1 |     0 | -0.3 |     0 |    0 |  +0.3 |
| `stemiInferolateralLcx` |  +0.5 |  +1.5 |   +1 |    -1 | -0.25 | +1.25 | -1.55 | -2.85 | -2.8 |  -0.9 |   +1 |  +1.5 |
| `stemiPosterior`        | +0.25 | +0.25 |    0 | -0.25 | +0.12 | +0.12 | -1.55 | -2.85 | -2.3 |  -0.9 |    0 |  +0.3 |
| `deWinter`              |  -0.5 |    -1 | -0.5 | +0.75 |     0 | -0.75 |  -1.5 |    -3 |   -3 | -2.75 |   -2 | -1.25 |
| `hyperacuteT`           |     0 |     0 |    0 |     0 |     0 |     0 | +0.25 |  +0.5 | +0.5 | +0.25 |    0 |     0 |
| `wellensA`              |     0 |     0 |    0 |     0 |     0 |     0 |     0 |     0 |    0 |     0 |    0 |     0 |
| `wellensB`              |     0 |     0 |    0 |     0 |     0 |     0 |     0 |     0 |    0 |     0 |    0 |     0 |
| `nsteLateral`           | -0.75 | -0.75 |    0 | +0.75 | -0.38 | -0.38 |     0 |     0 | -0.5 |  -1.5 | -1.5 |    -1 |
| `nsteInferior`          |     0 |    -1 |   -1 |  +0.5 |  +0.5 |    -1 |     0 |     0 |    0 |  -0.5 | -0.5 |  -0.5 |
| `diffuseSubendocardial` |    -1 |  -1.5 | -0.5 | +1.25 | -0.25 |    -1 |  +0.5 |  -0.5 | -1.5 |  -2.5 | -2.5 |    -2 |

### 5.2 Vectors and chest corrections [M]

ST vector in mm (x, y, z) at the default ST value; chest corrections in mm added to V1-V6.

| Id                      | ST vector             |    V1 |    V2 |    V3 |    V4 |    V5 |    V6 | Territory leads (STEMI) |
| ----------------------- | --------------------- | ----: | ----: | ----: | ----: | ----: | ----: | ----------------------- |
| `stemiProximalLad`      | (0.50, -2.02, 3.25)   |  +0.1 |  -0.2 | +0.11 |  +0.2 | +0.41 | +0.49 | aVL, V1, V2, V3, V4, V5 |
| `stemiAnteroseptal`     | (0.00, 0.35, 2.44)    | -0.79 | +0.06 | +0.35 | +0.49 | +0.25 | +0.53 | V1, V2, V3, V4          |
| `stemiAnterolateral`    | (1.00, 0.00, 1.69)    | -0.54 | +0.11 | -0.04 | +0.77 | +0.73 | +0.56 | I, V2, V3, V4, V5, V6   |
| `stemiHighLateral`      | (1.20, -1.39, 0.32)   | +0.54 | +1.23 | -1.03 | -1.47 |  -0.9 | -0.32 | I, aVL, V2              |
| `stemiInferiorRca`      | (-0.50, 2.02, -0.88)  | -0.82 | -0.94 | -0.63 | -0.02 | +0.68 | +0.56 | II, III, aVF            |
| `stemiInferiorRcaRv`    | (-1.00, 2.31, 0.10)   | +0.03 | -0.48 | +0.22 | +0.86 | +0.82 | +0.98 | II, III, aVF, V1        |
| `stemiInferolateralLcx` | (0.50, 1.44, -1.72)   | +0.06 | -0.72 | -1.18 | -0.65 |  +0.4 | +0.58 | II, III, aVF, V5, V6    |
| `stemiPosterior`        | (0.25, 0.14, -1.33)   | -0.23 | -1.04 | -0.84 | -0.42 | -0.19 | -0.22 | V1, V2, V3              |
| `deWinter`              | (-0.50, -0.87, -1.28) | -0.44 | -1.06 | -0.84 | -1.26 | -1.22 | -1.06 | -                       |
| `hyperacuteT`           | (0.00, 0.00, 0.35)    | -0.07 | +0.01 | +0.04 | +0.04 | -0.03 | +0.08 | -                       |
| `wellensA`              | (0.00, 0.00, 0.00)    |     0 |     0 |     0 |     0 |     0 |     0 | -                       |
| `wellensB`              | (0.00, 0.00, 0.00)    |     0 |     0 |     0 |     0 |     0 |     0 | -                       |
| `nsteLateral`           | (-0.75, -0.43, -0.04) | -0.28 | +0.16 | +0.25 | -0.51 |  -0.6 | -0.35 | -                       |
| `nsteInferior`          | (0.00, -1.16, 0.09)   |  +0.1 | +0.07 |     0 | -0.41 | -0.36 | -0.39 | -                       |
| `diffuseSubendocardial` | (-1.00, -1.16, -0.29) | +0.43 | +0.14 | -0.13 | -0.97 |  -1.2 | -1.15 | -                       |

### 5.3 T waves and ST shape of the presets without stages [M]

T peak targets in mm (signed, total signal); leads not listed stay within 1 mm of the normal template. The targets of the NSTE presets are read at J + 198 ms (section 1).

| Id                      | ST shape                | T peak targets                                                                   |
| ----------------------- | ----------------------- | -------------------------------------------------------------------------------- |
| `deWinter`              | upsloping               | V1 +5, V2 +12, V3 +12, V4 +10, V5 +7, V6 +4                                      |
| `hyperacuteT`           | concave                 | V1 +4, V2 +10, V3 +11, V4 +8, V5 +5                                              |
| `wellensA`              | straight                | V2 -2, V3 -2, V4 -1                                                              |
| `wellensB`              | straight                | V1 -2, V2 -6, V3 -7, V4 -5, V5 -2                                                |
| `nsteLateral`           | horizontalOrDownsloping | I -0.5, II +1.5, III +2, aVR -0.5, aVL -1.25, aVF +1.75, V4 -1.5, V5 -2, V6 -1.5 |
| `nsteInferior`          | horizontalOrDownsloping | I +1.5, II -0.5, III -2, aVR -0.5, aVL +1.75, aVF -1.25                          |
| `diffuseSubendocardial` | horizontalOrDownsloping | I -0.5, II -0.5, III 0, aVR +0.5, aVL -0.25, aVF -0.25, V4 -1, V5 -1, V6 -1      |

The aVR target of `diffuseSubendocardial` follows from I and II by Goldberger's identity
(aVR = -(I + II) / 2): with the T inverted in I and II the T in aVR is upright, so aVR cannot stay
within 1 mm of the normal template.

The NSTE presets:

- The six limb targets of each preset satisfy Einthoven's and Goldberger's identities (III = II - I,
  aVR = -(I + II) / 2, aVL = I - II / 2, aVF = II - I / 2), so that the fitted T pulse does not draw
  a two-phase limb T wave with a late wave.
- The limb targets are read, like the chest targets, at J + 198 ms: the signal minus baseline there
  is within 1 mm + 15 % of the target. The anchor "T inverted" of section 5.4 is read there too.
- Each preset has one T pulse, coupled to the ST layer (section 4) for `nsteLateral` and
  `diffuseSubendocardial`.
- At the minimum, default and maximum ST value no limb lead has a two-phase T: from J + 80 ms to the
  T end the signal turns at most once, with a hysteresis of 0.3 mm.

In `wellensA` the positive part of the biphasic T in V2 and V3 rises at least 1.0 mm above the total
ST at J of the lead before the negative part, so that it is a wave and not a shelf.

### 5.4 Clinical anchors of the presets

Each preset satisfies the published rules below at its default ST value (acute stage for
STEMI). Tests check them (section 7).

| Id                      | Rules the table satisfies                                                                                                               | Sources                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `stemiProximalLad`      | Max elevation V2-V3 [D]; elevation in aVL and aVR; inferior depression >= 1 mm; V1 >= 2.5 mm (occlusion before the first septal branch) | [D] PTB-XL, [S] Engelen 1999, [S] Zimetbaum 2003 |
| `stemiAnteroseptal`     | Elevation V1-V4 with maximum V2-V3; no elevation in aVL; inferior leads not depressed                                                   | [S] Engelen 1999                                 |
| `stemiAnterolateral`    | Elevation V2-V6, I and aVL; mild reciprocal depression in III                                                                           | [D] PTB-XL ALMI vector                           |
| `stemiHighLateral`      | Elevation I, aVL and V2; depression III and aVF; V3-V4 not elevated ("South African flag")                                              | [S] Birnbaum 1996, [G] UDMI 2026                 |
| `stemiInferiorRca`      | III > II; depression aVL deeper than I; ratio of V3 depression to III elevation 0.5-1.2                                                 | [S] Kosuge 1998, [S] Zimetbaum 2003              |
| `stemiInferiorRcaRv`    | III > II; depression aVL deeper than I; V1 elevated >= 1 mm; ratio V3 / III < 0.5                                                       | [S] Kosuge 1998, [S] Zehender 1993               |
| `stemiInferolateralLcx` | II >= III; elevation V5-V6; depression V1-V3; ratio V3 / III > 1.2                                                                      | [S] Kosuge 1998, [S] Fiol 2004                   |
| `stemiPosterior`        | Maximal depression in V1-V4 (V2); upright T in V1-V3; limb leads < 0.5 mm; no lead meets the STEMI criteria                             | [G] ESC 2023, [S] Meyers 2021                    |
| `deWinter`              | Upsloping J depression 1-3 mm V1-V6 into tall symmetric T; aVR elevated 0.5-1 mm; no STEMI criteria                                     | [S] de Winter 2008                               |
| `hyperacuteT`           | T / QRS peak-to-peak >= 0.36 in at least one of V1-V4; ST change <= 0.5 mm; no lead meets the STEMI criteria; no Q                      | [S] Klein 2015, [G] UDMI 2026                    |
| `wellensA`              | Biphasic T in V2-V3 with a terminal negative part <= -1 mm; no ST change, total ST < 1 mm; R preserved; no Q                            | [S] de Zwaan 1982                                |
| `wellensB`              | Deep symmetric T inversion V2-V3 (<= -5 mm); no ST change, total ST < 1 mm; R preserved; no Q                                           | [S] de Zwaan 1982                                |
| `nsteLateral`           | Horizontal or downsloping depression >= 0.5 mm in V4-V6, I and II; aVR elevated; T inverted V4-V6; no STEMI criteria                    | [D] PTB-XL ISCAL / INJAL, [G] UDMI 2026          |
| `nsteInferior`          | Horizontal or downsloping depression >= 0.5 mm in II, III and aVF; T inverted III and aVF; no STEMI criteria                            | [D] PTB-XL ISCIN, [G] UDMI 2026                  |
| `diffuseSubendocardial` | Depression >= 1 mm in >= 6 leads; aVR elevated >= 1 mm and >= V1; no STEMI criteria                                                     | [G] ESC 2023, [S] Yamaji 2001                    |

Measured acute anterior and inferior infarction in PTB-XL [D] (median ST at J in mm, "Stadium
I"): anterior V1 1.1, V2 2.2, V3 2.3, V4 1.3 (P95 V3 5.0); inferior III 1.1, aVF 0.9, II 0.6,
aVL -0.8, I -0.5. The default values above lie between these medians and the 95th percentile,
so the presets show a clear acute presentation that can be made subtler with the ST value.

## 6. Stages of the STEMI presets [M]

The stage applies to the eight STEMI presets only. The ST factor multiplies the acute ST of section 5.1. Territory leads are the leads with an acute ST elevation of at least 1 mm (section 5.2); the posterior preset uses V1-V3 and its own rules in the last table.

| Stage        | ST factor | ST shape         | T wave                                                                                                                                                  | Q and R                                                                                                                                                 |
| ------------ | --------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hyperacute` | 0.25      | concave          | tall broad symmetric T in every territory lead: T peak >= 1.6 x the normal-template T of that lead and T/QRS peak-to-peak >= 0.36 in the reference lead | none                                                                                                                                                    |
| `acute`      | 1.0       | straightOrConvex | T upright in every territory lead, peak >= the normal-template T of that lead, merged into the ST segment                                               | none (no Q >= 40 ms in territory leads)                                                                                                                 |
| `evolved`    | 0.5       | convex           | T inverted: peak <= -1.0 mm in at least two territory leads                                                                                             | pathological Q in at least two contiguous territory leads: duration >= 40 ms and depth >= 25 % of the R amplitude, or QS; anterior presets: QS in V1-V2 |
| `old`        | 0.1       | straight         | T between -1.0 mm and the normal-template T in territory leads                                                                                          | as evolved                                                                                                                                              |
| `reperfused` | 0.2       | straight         | terminal T inversion (biphasic T) with the negative part <= -1.0 mm in at least two territory leads                                                     | no pathological Q (Q < 40 ms)                                                                                                                           |

| Posterior preset, stage | Rule                                                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `evolved`               | V1-V2: R duration >= 40 ms and R/S >= 1 with upright T >= 2 mm (posterior Q equivalent); V1 QRS with at most 2 lobes; R in every limb lead within 10 % of the normal template |
| `old`                   | as evolved                                                                                                                                                                    |
| `hyperacute`            | T upright in V1-V3; T peak in V2-V3 <= 0.8 x the normal-template T of that lead; ST change at J in V2 <= -0.5 mm                                                              |
| `acute`                 | T upright (positive terminal T) in V1-V3                                                                                                                                      |
| `reperfused`            | T upright in V1-V3; T peak in V1-V2 >= 1.3 x the normal-template T of that lead                                                                                               |

Contiguous leads are those of section 1 (aVL, I, -aVR, II, aVF, III and V1 to V6): a QS in III and
V1 is not a pair, a QS in III and aVF is.

In the stages `evolved` and `old` a QS complex of a territory lead is read from the first time the
signal reaches -0.5 mm. The QRS minimum must come first: the signal stays at or below -0.5 mm from
that crossing to its lowest value in the QRS. Only a later dip that is deeper than the first fails.
A signal that dips, returns above -0.5 mm and dips again to a lower value is rejected; a W whose
first dip is the deeper one passes (`qrsDipHighMm` of `waveforms.md`).

In the stage `reperfused` no lead pair meets the STEMI criteria of section 1 (total signal) at the
default ST value (the factor 0.2).

For presets whose reference lead is depressed (`stemiPosterior`, `deWinter`, the NSTE presets) the
ST value is the depth of the depression in that lead. At the default value the drawn depth at J in
the reference lead is the ST value; at other values the drawn depth at J follows the ST value in
proportion (the normal J offset of section 4 does not scale).

## 7. Validation rules

| Rule         | Check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identities   | I + III = II and aVR + aVL + aVF = 0 within 1e-6 mV in every sample of every rhythm and preset, except the amplifier samples (pace marker, shock rail and recovery)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Normal       | Every value of section 3 within its P5-P95 range; medians within 25 % (R in V5 and V6 from 35 % below to 25 % above the median, 0.988 to 1.90 mV and 0.7475 to 1.4375 mV); shape rules of section 3; a simple QRS (at most 3 lobes of 0.05 mV or more in every lead, lead III rS without r' of 0.04 mV or more, no r' of 0.05 mV or more in I, aVL, V1 to V3, no q of 0.03 mV or deeper in V2 and V3, ST at J of V1 to V4 within 0.1 mm of the levels of section 4); a sinus P wave largest in II (P in I at most 0.7 x II, V3 to V6 below II, V1 biphasic, frontal axis 45 to 65 degrees) and a retrograde P of the junctional beat with a frontal axis of -60 to -90 degrees, positive in aVL |
| No flat lead | QRS peak-to-peak >= 0.1 mV in every lead of every template and rhythm                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Preset ST    | ST change at J (with minus without the pathology) of every lead within the JSON tolerance (0.25 mm + 5 %) at the default ST value and at 2 other values of the range; for a lead with a normal J offset the expected change is (target - offset) x value / default + offset                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Preset T     | T peak targets of section 5.3 within 1 mm + 15 % (the NSTE targets, limb leads included, read at J + 198 ms); no two-phase limb T in the NSTE presets and no terminal dip below -0.1 mm in V1 to V3 where the ST change is negative, at the minimum, default and maximum ST value                                                                                                                                                                                                                                                                                                                                                                                                               |
| Anchors      | Every rule of section 5.4                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Stages       | Every rule of section 6 for every STEMI preset, the ST rule of `reperfused` and the posterior rules of `hyperacute` and `reperfused` included; the T rules of the stages hyperacute, evolved and reperfused also at the minimum and maximum ST value (the posterior preset in hyperacute only at the default)                                                                                                                                                                                                                                                                                                                                                                                   |
| Classifier   | STEMI presets except `stemiPosterior` meet the STEMI criteria (section 1) in the acute stage at the default ST value; the other presets do not; NSTE presets meet the ST depression or T inversion criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| No pathology | With `ecgPathology` absent or `none` every sample equals the engine without the layers (bit-identical goldens)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Gating       | Ventricular, escape, paced, bundle-branch-block and polymorphic beats and VF and asystole are unchanged by any preset                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## 8. Shared 12-lead view (ADR 0018)

The view is a simulator element of the device page, the same for the three monitor models with a
12-lead: MonitorL15, MonitorC3 and MonitorB8. MonitorD3 (MD-24) and
MonitorG1 have none. The view is not a replica of any device's printout and never shows
interpretation statements, measurements (intervals, axes), ST values or quality annotations. Its
code lives in `packages/device-sdk/src/twelve-lead/` (entry `@openresus/device-sdk/twelve-lead`);
the device host mounts it. The device specs cite the requirement IDs `TL-xx`.

| ID    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TL-01 | A 12-lead **record** is created by the device when its acquisition completes (MonitorL15 after `Analyzing 12-Lead`, MonitorC3 after the analysis, MonitorB8 at the end of its short analysis) and holds: record id (UUID from the device's `Rng`), device instance id, session time of the window start, window length 10 000 ms, acquisition time, age (years) and sex as entered or defaulted (with a flag "default"), and the signal segments of the window (section 9).        |
| TL-02 | Records live in the memory of the device page for the lifetime of the page; a reload or a new device instance starts with none. They are never sent to the server; the device sends only the device action `twelveLeadAcquired` (run-record row).                                                                                                                                                                                                                                  |
| TL-03 | The view is a sheet over the device page, drawn in its own overlay stage of 1920 x 1080 stage px (`FixedStage`, transparent, over the device stage, ADR 0026), outside the device art, with a 50 % dark scrim over the whole page. It is drawn at 7 stage px of the overlay per mm, has no zoom and no scrolling, and is closed by a close button (top right) or the Escape key.                                                                                                   |
| TL-04 | Paper: white background, minor grid lines every 1 mm (pink, 1 px), major lines every 5 mm (darker pink, 2 px), the trace black, 2 px wide, sampled at 500 Hz. The view does not follow the dark theme. (The classic look; colours are tokens of the SDK module, no device colours.)                                                                                                                                                                                                |
| TL-05 | Layout: 25 mm/s and 10 mm/mV for every lead. Three rows of four 2.5 s columns, `I aVR V1 V4` / `II aVL V2 V5` / `III aVF V3 V6`, each column the consecutive quarter of the same 10 s window, then a fourth row with lead II over the whole 10 s. Each row starts with a 1 mV x 200 ms calibration pulse; a short vertical mark separates the columns; each cell has its lead label at its top left. Row pitch 30 mm; traces are not clipped at row borders but at the sheet edge. |
| TL-06 | Header line (one row above the grid), in the language of the device page: title "12-lead ECG" and the record number of this page (`#n`), heart rate, `25 mm/s`, `10 mm/mV`, `0.05-150 Hz`, the acquisition time as the device clock shows it (HH:MM:SS), age and sex; an age or sex the device defaulted carries the suffix "(default)". Nothing else.                                                                                                                             |
| TL-07 | Heart rate: from the QRS onsets in the window (`sensedQrsBetween` of the waveforms engine, paced complexes included): `round(60 000 x (n - 1) / (last - first))` per minute for n >= 2 onsets, otherwise `---`.                                                                                                                                                                                                                                                                    |
| TL-08 | A lead whose electrodes were off during part of the window shows a dashed line at the baseline for that part (all three models with a 12-lead). A lead never acquired (cable not attached) is dashed for the whole window.                                                                                                                                                                                                                                                         |
| TL-09 | Pace pulses of the window are drawn as part of the signal (the engine's spikes, 2 mV, 20 ms), whatever the device draws on its own screen; no pacemaker-detection arrows.                                                                                                                                                                                                                                                                                                          |
| TL-10 | The same record content gives the same view for every monitor model with a 12-lead: the view depends only on the record, not on the device id (test: identical SVG for a record from MonitorL15 and one from MonitorC3 with the same inputs, except the header number; the lockstep journey compares the two sheets of one record and stays a pair, MonitorB8 has its own 12-lead journeys).                                                                                       |
| TL-11 | A button "Records (n)" sits in the bottom-right corner of the device page, 24 px from its edges in CSS px, outside every stage and the device art (ADR 0026); it appears once the page has a record and opens a list (newest first: `#n`, acquisition time, model name) from which a record opens in the view. The button is not shown while there is no record.                                                                                                                   |
| TL-12 | The device asks the host to open the view for a record (MonitorL15 auto print, MonitorC3 softkey `Print`, MonitorB8 key `Print`); a request while a view is open replaces its content. Opening or closing the view never changes the device state, and the device keeps running under the scrim.                                                                                                                                                                                   |
| TL-13 | Texts are i18n keys of the device page namespace (cs and en); numbers use the locale's decimal separator.                                                                                                                                                                                                                                                                                                                                                                          |

Transmission of a 12-lead: the record of the shared view is also what a transmission sends.

- MonitorL15 sends the latest 12-lead of the patient record from the `Transmit` menu or, with auto
  transmit on, at the end of the analysis.
- MonitorC3 sends the measured 12-lead ECG with `Send`.
- MonitorB8 has no transmission (its `Send to Server` keys are greyed, B8-L12-021).

The transmission is simulated on the device (phases, symbol, texts). The server receives one
`reportTransmitted { reportKind: "twelveLead", site, at }` per transmission and shows it in the
chronology of the Debriefing. It stores no report and no receiving-station view. The
record list of the device stays in the device page memory (L15-L12-011).

## 9. Signal history

Each of the three monitors with a 12-lead keeps a history of the inputs that decide its ECG:

- segments
  `{ fromMs, rhythm, ecgPathology, cpr { inProgress, quality }, motion, ecgNoise, ecgLeads }`, keyed
  by the session time the device applied them (consecutive identical segments are merged);
- the pace pulses with their capture decisions, `refractoryMs` and the shock times it used for its
  own channels (the shocks the device delivered; MonitorL15 and MonitorC3 keep them);
- per-electrode off intervals, mapped to leads by the device's own electrode table.

The history covers at least the last 60 s (the MonitorL15 noise pause can last 30 s). A record
freezes the part of the history that covers its window.

The re-sampler draws a record with `sampleEcgLeads` segment by segment with the rule of the live
samplers (the input in force at time t, no `previousRhythm`). Lead II of a record therefore equals
what the device drew on its lead II channel for the same window within 1e-6 mV when the device drew
lead II with the same overlays. The live samplers are not switched to the history.

## 10. Sources

Guidelines and definitions [G]:

- Mills NL et al. Fifth Universal Definition of Myocardial Infarction (2026). Eur Heart J
  2026;47:5911-5958, https://doi.org/10.1093/eurheartj/ehag101 (also in Glob Heart and JACC).
- Thygesen K et al. Fourth universal definition of myocardial infarction (2018). Eur Heart J
  2019;40:237-269.
- Byrne RA et al. 2023 ESC Guidelines for the management of acute coronary syndromes. Eur Heart J
  2023;44:3720-3826.
- 2025 ACC/AHA/ACEP/NAEMSP/SCAI guideline for the management of patients with acute coronary
  syndromes.
- AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram
  (Kligfield 2007, part I; Wagner GS et al. 2009, part VI).

Studies [S]:

- Engelen DJ et al. 1999. Occlusion site in the left anterior descending artery. J Am Coll Cardiol
  34:389-395, https://doi.org/10.1016/S0735-1097(99)00197-7.
- Zimetbaum PJ, Josephson ME. 2003. Use of the electrocardiogram in acute myocardial infarction.
  N Engl J Med 348:933-940, https://doi.org/10.1056/NEJMra022700.
- Birnbaum Y et al. 1996. ST elevation in lead aVL. Am Heart J 131:38-42,
  https://doi.org/10.1016/S0002-8703(96)90048-4.
- Kosuge M et al. 1998. Site of the occlusion in inferior infarction (ratio V3 / III). Am J Cardiol
  82:1318-1322, https://doi.org/10.1016/S0002-9149(98)00634-1.
- Fiol M et al. 2004. Proximal and distal right coronary or circumflex occlusion. Ann Noninvasive
  Electrocardiol 9:383-388, https://doi.org/10.1111/j.1542-474X.2004.94585.x.
- Zehender M et al. 1993. Right ventricular infarction in inferior infarction. N Engl J Med
  328:981-988, https://doi.org/10.1056/NEJM199304083281401.
- Yamaji H et al. 2001. aVR in left main occlusion. J Am Coll Cardiol 38:1348-1354,
  https://doi.org/10.1016/S0735-1097(01)01563-7.
- Meyers HP et al. 2021. ST depression maximal in V1 to V4 is specific for occlusion myocardial
  infarction. J Am Heart Assoc 10:e022866, https://doi.org/10.1161/JAHA.121.022866.
- de Winter RJ et al. 2008. A new ECG sign of proximal LAD occlusion. N Engl J Med 359:2071-2073,
  https://doi.org/10.1056/NEJMc0804737.
- de Zwaan C, Bar FW, Wellens HJ. 1982. ECG pattern of a critical stenosis high in the left anterior
  descending artery. Am Heart J 103:730-736, https://doi.org/10.1016/0002-8703(82)90480-X.
- Klein LR et al. 2015. Anterior STEMI and left ventricular aneurysm (T/QRS ratio). Am J Emerg Med
  33:786-790, https://doi.org/10.1016/j.ajem.2015.03.044.
- Dower GE, Machado HB, Osborne JA. 1980. On deriving the electrocardiogram from
  vectorcardiographic leads. Clin Cardiol 3:87-95, https://doi.org/10.1002/clc.1980.3.2.87. The
  inverse Dower and the Kors matrices are in Vondrak J, Penhaker M. 2022, Front Physiol 13:856590,
  https://doi.org/10.3389/fphys.2022.856590, and Vondrak J, Penhaker M. 2022, IEEE J Transl Eng
  Health Med 10:1-8, https://doi.org/10.1109/JTEHM.2022.3167009.

Data [D], licence CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/):

- Wagner P, Strodthoff N, Bousseljot R, Samek W, Schaeffter T. PTB-XL, a large publicly available
  electrocardiography dataset (version 1.0.3). PhysioNet 2022, https://doi.org/10.13026/kfzx-aw45.
- Strodthoff N, Mehari T, Nagel C et al. PTB-XL+, a comprehensive electrocardiographic feature
  dataset (version 1.0.1). PhysioNet 2023, https://doi.org/10.13026/g6h6-7g88; described in
  Strodthoff N et al., Sci Data 2023;10:279, https://doi.org/10.1038/s41597-023-02153-8.
- Goldberger AL et al. PhysioBank, PhysioToolkit and PhysioNet. Circulation 2000;101:e215.

PTB-XL+ holds the features of each record from three analysis programs, two of them commercial. Two
of these feature sets are used here: the one with the amplitudes of R, S, Q and T, the ST level at
the J point and at J + 80 ms and the frontal axes of every lead, and the one that adds the ST level
at the end of the QRS plus 1/16 and 1/8 of the mean RR interval with their maximum and minimum.

Changes: cohorts selected (normal ECG, adult men, sinus rhythm; infarction location and stage;
ischaemia statements), per-lead percentiles computed from the first feature set, the four ST columns
of the second (1/16 RR, 1/8 RR, maximum and minimum) converted from microvolts to millivolts. Only
aggregate statistics are in this repository; no record of the datasets is.
