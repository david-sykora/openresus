# Figures

Pictures for human review of the waveforms and the device layout, made by the repository tools.
Each folder is named after what its pictures show.

| Folder                         | Content                                                                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stage-layout`                 | Screenshot of the MonitorL15 stage layout (`/dev/layout/monitor-l15` at 1920 x 1080; made with Playwright, not by the waveform tool, see below)                                                                     |
| `lead-ii`                      | Lead II strips at 25 mm/s and 10 mm/mV, 10 s: one per catalogue rhythm, three overlay strips (CPR, motion and mains, pacing) and two rhythm changes (sinus to VT, VF to sinus after a shock)                        |
| `channels`                     | ECG (lead II), pleth and capnogram of one case per strip (normal, no pulse, CPR with and without ventilation, paced with capture)                                                                                   |
| `twelve-lead-supraventricular` | 12-lead pages of sinus, sinus bradycardia and tachycardia, SVT, junctional rhythm, the AV blocks of first and second degree, PEA and the left and right bundle branch blocks                                        |
| `twelve-lead-ventricular`      | 12-lead pages of the wide-complex rhythms: VT with and without pulse, polymorphic VT, idioventricular rhythm, third-degree AV block and paced rhythm                                                                |
| `twelve-lead-continuous`       | 12-lead pages of VF (default, coarse, fine), atrial fibrillation, atrial flutter and asystole; the pages of atrial fibrillation and flutter are only here, not also in `twelve-lead-supraventricular`               |
| `twelve-lead-acs`              | 12-lead pages of the 15 acute coronary syndrome presets on sinus rhythm at their default ST value: the 8 STEMI presets in each of the 5 stages and the 7 other presets, named `sinus-<preset>[-<st>][-<stage>].png` |

## Regenerating

- `pnpm waveforms:figures` writes every set of the table above except `stage-layout`. The table is
  `figureSets()` in `tools/waveform-render/src/figure-sets.ts`. The command reports a file in these
  folders that the table does not plan, and does not delete it.
- `pnpm waveforms:figures lead-ii twelve-lead-acs` writes only the sets named.
- `pnpm waveforms:render` writes only `lead-ii` and `channels`.

[`architecture/waveforms.md`](../architecture/waveforms.md) describes the tools and the sets.

### Checks

A test (`figure-check.test.ts`) fails when a folder lacks a planned figure, holds a file the table
does not plan, or a figure's pixels differ from what the tool draws now. It compares decoded
pixels, not file bytes, so a PNG written with another zlib build passes. `pnpm waveforms:check`
also reports missing and unplanned files by name.

### The stage screenshot (`stage-layout`)

`stage-layout/layout-monitor-l15.png` is taken like this:

1. A production build of the web app (`pnpm --filter @openresus/web build`), served by
   `vite preview`.
2. The page `/dev/layout/monitor-l15`, opened by the Playwright Chromium at a viewport of
   1920 x 1080 after the fonts and the front image are ready (as `e2e/pages/dev-layout.page.ts`
   waits).
3. A viewport screenshot.

### Pages outside the sets

The subcommand `twelve-lead` writes 12-lead pages into a folder inside the repository, for example
into the git-ignored `test-results/`:

```sh
pnpm exec tsx tools/waveform-render/src/main.ts twelve-lead --out test-results/pages --rhythm sinus --preset stemiProximalLad --st 6 --stage evolved
```
