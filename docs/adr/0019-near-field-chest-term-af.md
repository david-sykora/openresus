# 0019 Near-field chest term for atrial fibrillation waves

Status: accepted

## Context

ADR 0016 makes every lead of the waveform engine the dot product of one 3-D heart vector with a
fixed lead vector: Einthoven limb leads and the Dower rows for the chest leads. The only exception
so far is ADR 0017: the ACS layers may add a per-chest-lead correction (`chestCorrectionMm`) for
the part of a pattern that one dipole cannot produce, without touching a limb lead.

The atrial fibrillation f-waves of the engine, measured over ten seeds, did not have the usual
spread: I, aVL, V5 and V6 are 1.8 to 1.9 times lead II,
and III is larger than I in only 2 of 10 seeds. In real recordings the f-waves are largest in V1,
clear in the inferior leads and smallest in I, aVL, V5 and V6.

A grid search over both AF components with lead II fixed found that a pure dipole cannot reach
this. Every component that makes V1 the largest lead shows at least about 0.6 of V1 in I, aVL, V5
and V6, because a component perpendicular to lead II shows I = -III and the Dower rows tie V5 and
V6 to x. The best dipole point keeps I, V5 and V6 at about 1.0 to 1.1 times lead II. The f-waves
of V1 are a near-field effect of the right atrium close to the V1 electrode, which a single dipole
cannot express.

## Decision

1. Continuous atrial fibrillation signals may carry a near-field chest term: one component may add
   a per-chest-lead share of its own time course (in mV per unit of the component) to individual
   chest leads, as the ACS chest corrections of ADR 0017 do. The term applies only to the chest
   leads V1-V6. It never changes a limb lead, so lead II and Einthoven's and Goldberger's
   identities stay exact in every sample.
2. The term is part of the continuous signal, not of the lead system: the lead vectors of ADR 0016
   do not change, and no other signal (beats, VF, flutter) uses it unless a later ADR allows it.
3. The component is still evaluated once per sampling call; the share reuses that
   value.

This narrows ADR 0016 for continuous AF signals; it does not rewrite or supersede it.

## Consequences

- The engine can draw the usual AF lead spread (V1 1.5 to 2.5 times lead II and the largest lead, I,
  aVL, V5 and V6 at most 0.8 times lead II, III and aVF at least 0.9 times, III larger than I)
  with lead II and the lead II golden of atrial fibrillation unchanged.
- The chest leads of atrial fibrillation are no longer a pure dipole projection: a
  vectorcardiographic reading of the AF chest leads (for example a Dower inverse to x, y, z) would
  not recover the components. No code does this.
- The 12-lead golden and the review pages of atrial fibrillation change; no visual baseline shows
  atrial fibrillation.
- A request for near-field effects elsewhere (paced V5-V6, a lateral chest restore of beats) needs
  its own decision; the Q/R chest restore of the ACS presets stays within ADR 0017 (ACS layers).
