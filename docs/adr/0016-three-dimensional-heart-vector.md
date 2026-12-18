# 0016 Three-dimensional heart vector and a fixed 12-lead matrix

Status: accepted

## Context

Every pulse of a beat template (`packages/waveforms/src/ecg/template-data-*.ts`) carries a
direction as two independent angles, one in the frontal plane and one in the horizontal plane.
Limb leads project the frontal angle; chest leads are
`1.5 x cos(horizontal angle - electrode angle)` with the full pulse magnitude. The consequences,
measured on all 12 leads of every catalogue rhythm:

- No pulse can stay out of a plane: a frontal-only direction still shows in the chest leads with a
  factor of at least 1.27, a horizontal-only one in the limb leads with at least 0.87. An isolated
  inferior or anterior ST injury, or a posterior pattern, cannot be drawn.
- The normal template reads as abnormal in the chest leads (R in V3 0.22 mV, T in V2 -0.04 mV, q
  in V3-V4), because one gain serves all chest leads.
- Some leads of VT, VF, paced and bundle-branch-block rhythms are exactly flat.

A 12-lead view needs every lead to be medically accurate and ST, T and Q changes with
reciprocity.

## Decision

1. Every pulse and every component of a continuous signal carries one 3-D heart vector `(x, y, z)`
   in mV: x left, y inferior, z anterior.
2. A lead is the dot product with a fixed lead vector. Limb leads keep the Einthoven idealisation
   (I = (1, 0, 0), II = (0.5, 0.866, 0); III, aVR, aVL and aVF derived), so the frontal plane of
   every existing template and every lead II golden snapshot stays unchanged by the migration.
   Chest leads use the rows of the Dower forward matrix with the z sign turned to anterior. The
   matrix is listed in `docs/architecture/twelve-lead.md` section 2.
3. The engine gains a multi-lead API (`sampleEcgLeads`) that computes the shape of each pulse once
   and projects it on the requested leads, so the leads of a 12-lead record are simultaneous by
   construction.
4. The migration is mechanical and proven by a guard test (limb leads equal to the old
   engine within 1e-9 mV). Template changes that alter lead II regenerate their
   goldens and baselines in separate, explained commits.

## Consequences

- Einthoven's and Goldberger's identities hold by construction; reciprocal ST changes follow from
  the projection instead of per-lead tables.
- The hybrid is a deliberate inconsistency: the Dower limb vectors point at about -20 and +78
  degrees, the idealised ones at 0 and 60 degrees. Lateral chest responses are therefore weaker
  than a full Dower projection would give for the same lead I; the ACS presets compensate with
  explicit chest corrections (ADR 0017).
- Right-sided and posterior leads (V3R, V4R, V7-V9) are not part of the lead system.
- Chest-lead traces of every rhythm change with the migration. No visual test showed a chest lead
  before it, so the visual baselines change only where lead I, III or a template's frontal plane
  changes.
