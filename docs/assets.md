# Assets

The licence of every binary or graphic asset in the repository: the runtime assets one
by one, the pictures that repository tools generate by folder (see
[Generated pictures](#generated-pictures)). New assets must be added to this file in the same
commit (see `docs/standards/naming-and-legal.md`).

Rules:

- File names are neutral and kebab-case. They never contain manufacturer or product names
  (ADR 0002).
- Images carry no embedded metadata (`exiftool -all=`) and no manufacturer logos or trademarked
  labels. The brand guard reads the text and the metadata of PNG, WebP, MP3, font and SVG files
  with its own reader and scans them in CI.
- Committed assets are the runtime files and the generated pictures only. Git LFS is not used.
- Layout SVGs reference their device front by relative path (`device-front.svg`); they never embed
  raster data.

Sizes at 1.3.1: the assets of the devices are 5.6 MB and the 100 landing pictures 4.3 MB; no runtime
asset is larger than 0.5 MB. The generated pictures are 104 figures (1.5 MB) and 709 visual test
baselines (about 108 MB, policy in `docs/standards/testing.md`, "Baseline size").

## Licence of the assets

Unless an entry says otherwise, the assets are released under the repository licence
(GPL-3.0-only). The fonts are under the SIL Open Font License 1.1.

### Device fronts

The device fronts are SVG files (`devices/<id>/assets/device-front.svg`) under GPL-3.0-only,
without raster data, filters, `<text>` elements and metadata.

- **Coordinate frame.** The view box of each drawing is the rectangle of the `<image>` element of
  its `layout.svg`, so the hotspots map 1:1 onto the drawing. A drawing clips itself to the view box
  of its `layout.svg` (the crop the stage shows: a `clipPath` with that rectangle around the whole
  drawing) and is transparent outside it. The layout view box of MonitorB8 and of MonitorD3 is the
  whole drawing (no crop).
- **Labels.** The key labels are the neutral names of the controls specifications
  (`docs/devices/<id>/01-controls.md`), without manufacturer or trademark names and without logos.
  They are glyph outlines (SVG paths with a `data-text` attribute) of the bundled Noto Sans faces
  (MonitorL15: Noto Sans Condensed Medium and ExtraCondensed Bold; MonitorC3: Noto Sans Regular and
  Bold; MonitorD3: Noto Sans Condensed Medium), so the drawings need no font at run time. The SIL
  Open Font License 1.1 permits embedding glyph outlines of the fonts in a document; the licence
  text is the `fonts/OFL.txt` of each device. MonitorB8 has no label text (B8-CTL-001).
- **Screen and LEDs.** The screen glass is empty dark glass (the app draws the screen) and every
  LED is drawn off (the app lights it).

## Runtime assets

### MonitorL15 (`devices/monitor-l15/assets/`)

| File                           | Content                                                                           | Notes                                                                                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `device-front.svg`             | Front view of the device, vector drawing, view box 731.43 x 731.43 units, 77.5 kB | GPL-3.0-only, labels as outlines; see [Device fronts](#device-fronts)                                                                       |
| `layout.svg`                   | Hotspot layout: named outlines of every control, LED and screen area              | GPL-3.0-only; input for `tools/layout-codegen`; references `device-front.svg`; view box `98 20 604 374`, the crop the front clips itself to |
| `sounds/*.mp3`                 | Voice prompts and the metronome tock                                              | GPL-3.0-only; use in `docs/devices/monitor-l15/12-messages-and-sounds.md`; lengths in [Sound files (MonitorL15)](#sound-files-monitorl15)   |
| `fonts/*.ttf`, `fonts/OFL.txt` | Screen fonts (two Noto Sans faces) and their licence text                         | See [Fonts](#fonts) below                                                                                                                   |

#### Fonts

The two faces of L15-SCR-062 are bundled unmodified from the official Noto release, so the screen
needs no network access (UI-06). Both are licensed under the SIL Open Font License 1.1; the licence
text is `fonts/OFL.txt`.

| File                                    | Face                          | Used for                                                    | SHA-256                                                            |
| --------------------------------------- | ----------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| `fonts/NotoSans-ExtraCondensedBold.ttf` | Noto Sans ExtraCondensed Bold | Values, labels and headers (L15-SCR-100..103)               | `6557ab3033b1bfb42882484b15e9f802731354d9c222b6abd884488061ce8be3` |
| `fonts/NotoSans-CondensedMedium.ttf`    | Noto Sans Condensed Medium    | Menus, dialogs, panels, messages (L15-SCR-104, L15-SCR-105) | `f77b058861b9e63d18782e46787f6570a7968aacdf299cbd481a998658a71876` |

- Source:
  <https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSans-v2.015/NotoSans-v2.015.zip>
  (release `NotoSans-v2.015`, 20 November 2024, the `NotoSans/unhinted/ttf/` files of the archive;
  version string `Version 2.015`).
- Licence: SIL Open Font License 1.1, copyright 2022 The Noto Project Authors
  (<https://github.com/notofonts/latin-greek-cyrillic>); `fonts/OFL.txt` is the `OFL.txt` of the
  same archive.
- Slashed zero (L15-SCR-100..105): both files carry the OpenType feature `zero` (GSUB lookup 43
  maps `zero` to `zero.slash` in the `DFLT` and `latn` scripts), so the screen switches it on with
  `font-feature-settings: "zero"`. The digits of both faces already have a common advance (tabular
  figures); `tnum` is switched on as well.

### MonitorC3 (`devices/monitor-c3/assets/`)

Used by the MonitorC3 package: the device front and the layout are the art of the device
page, the fonts and the voice prompts are bundled for the screen and the AED.

| File                           | Content                                                                                  | Notes                                                                                                                                                                                                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `device-front.svg`             | Front view with an empty screen, vector drawing, view box 679.77 x 474.13 units, 41.4 kB | GPL-3.0-only, labels as outlines; see [Device fronts](#device-fronts)                                                                                                                                                                                                        |
| `layout.svg`                   | Hotspot layout (`button_*`, `monitor_area`, `led_*`)                                     | GPL-3.0-only; references `device-front.svg` (C3-CTL-003..C3-CTL-007): the key `button_a5`, the LED ellipses `led_power`, `led_operating` and `led_jogdial`, no print key; `monitor_area` is the full 4:3 glass; view box `74 44 586 416`, the crop the front clips itself to |
| `fonts/*.ttf`, `fonts/OFL.txt` | Screen fonts (three Noto Sans faces) and their licence text                              | See [Fonts (MonitorC3)](#fonts-monitorc3) below                                                                                                                                                                                                                              |
| `sounds/voice-*.mp3`           | Voice prompts of the AED and the manual-mode reminder                                    | GPL-3.0-only; see [Voice prompts (MonitorC3)](#voice-prompts-monitorc3)                                                                                                                                                                                                      |

#### Fonts (MonitorC3)

The faces of C3-SCR-094 are bundled unmodified from the official Noto release, so the screen needs
no network access (UI-06). All are licensed under the SIL Open Font License 1.1; the licence text is
`fonts/OFL.txt` (the same file as the one of MonitorL15).

| File                                    | Face                          | Used for                                    | SHA-256                                                            |
| --------------------------------------- | ----------------------------- | ------------------------------------------- | ------------------------------------------------------------------ |
| `fonts/NotoSans-Regular.ttf`            | Noto Sans Regular             | Texts (C3-SCR-094)                          | `f3961a9cde016d41a4879aecda1474d3a36d6bf54fa0e4643de029cc2248b0e8` |
| `fonts/NotoSans-Bold.ttf`               | Noto Sans Bold                | Bold texts (C3-SCR-094)                     | `87cb2d84472a7d66da659ee47b6cdb9552326e8c128245231f191b6ac72529d9` |
| `fonts/NotoSans-ExtraCondensedBold.ttf` | Noto Sans ExtraCondensed Bold | Values (C3-SCR-094); the file of MonitorL15 | `6557ab3033b1bfb42882484b15e9f802731354d9c222b6abd884488061ce8be3` |

- Source:
  <https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSans-v2.015/NotoSans-v2.015.zip>
  (release `NotoSans-v2.015`, 20 November 2024, the `NotoSans/unhinted/ttf/` files of the archive;
  version string `Version 2.015`), the same release as the faces of MonitorL15.
- Licence: SIL Open Font License 1.1, copyright 2022 The Noto Project Authors
  (<https://github.com/notofonts/latin-greek-cyrillic>); `fonts/OFL.txt` is the `OFL.txt` of the
  same archive.
- The ExtraCondensed Bold face is a copy of
  `devices/monitor-l15/assets/fonts/NotoSans-ExtraCondensedBold.ttf` (same hash); the device SDK
  offers no shared font path.

#### Voice prompts (MonitorC3)

The voice prompts of C3-SND-021 are mono mp3 files of 64 kb/s without tags, under GPL-3.0-only. The
lengths below are the lengths of the files and are the contract of the voice queue
(`VOICE_LENGTHS_MS`). A file may be replaced under the same name and length only by one that may be
published under the repository licence, and this table is updated with it.

| File                                      | Prompt                                          | Length |
| ----------------------------------------- | ----------------------------------------------- | ------ |
| `sounds/voice-press-analyse.mp3`          | "Press Analyse."                                | 1.36 s |
| `sounds/voice-do-not-touch-analysing.mp3` | "Do not touch patient. Analysing heart rhythm." | 3.41 s |
| `sounds/voice-deliver-shock.mp3`          | "Deliver shock."                                | 1.27 s |
| `sounds/voice-shock-performed.mp3`        | "Shock performed."                              | 1.49 s |
| `sounds/voice-perform-cpr.mp3`            | "Perform CPR."                                  | 1.82 s |
| `sounds/voice-shock-not-recommended.mp3`  | "Shock not recommended."                        | 1.88 s |
| `sounds/voice-assess-heart-rhythm.mp3`    | "Assess heart rhythm."                          | 1.85 s |

### MonitorB8 (`devices/monitor-b8/assets/`)

Used by the MonitorB8 package: the device front and the layout are the art of the device
page and of the layout developer page, the fonts are bundled for the screen (B8-SCR-114).

| File                           | Content                                                                                                     | Notes                                                                                                                                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `device-front.svg`             | Front view of the 19-inch display unit with a dark glass, vector drawing, view box 1000 x 936 units, 5.2 kB | GPL-3.0-only; in the units of `01-controls.md` (B8-CTL-001..009); no label text; see [Device fronts](#device-fronts)                                                                                                                                       |
| `layout.svg`                   | Hotspot layout (`display_area`, `power_button`, `power_led`, `mains_led`, `knob`, `alarm_light_*`)          | GPL-3.0-only (B8-CTL-010); references `device-front.svg` by relative path (`<image id="image1" href="device-front.svg">` over the whole view box `0 0 1000 936`); input for `tools/layout-codegen` with the stage fit of B8-CTL-011 (`layout.config.json`) |
| `fonts/*.ttf`, `fonts/OFL.txt` | Screen fonts (two Noto Sans faces) and their licence text                                                   | See [Fonts (MonitorB8)](#fonts-monitorb8) below                                                                                                                                                                                                            |

#### Fonts (MonitorB8)

The two faces of B8-SCR-114 are bundled unmodified from the official Noto release, so the screen
needs no network access (UI-06). All are licensed under the SIL Open Font License 1.1; the licence
text is `fonts/OFL.txt` (the same file as the one of MonitorL15 and MonitorC3).

| File                                 | Face                       | Used for                                                                 | SHA-256                                                            |
| ------------------------------------ | -------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `fonts/NotoSans-CondensedMedium.ttf` | Noto Sans Condensed Medium | Message boxes and lists (B8-SCR-112, B8-SCR-113); the file of MonitorL15 | `f77b058861b9e63d18782e46787f6570a7968aacdf299cbd481a998658a71876` |
| `fonts/NotoSans-CondensedBold.ttf`   | Noto Sans Condensed Bold   | Values, labels, keys, tabs, times and other texts (B8-SCR-096..111)      | `3d07c9a3b52211e579de0a08447bf7cddc312ec9fa09a09c36d81eaa92d4bef3` |

- Source:
  <https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSans-v2.015/NotoSans-v2.015.zip>
  (release `NotoSans-v2.015`, 20 November 2024, the `NotoSans/unhinted/ttf/` files of the archive;
  version string `Version 2.015`), the same release as the faces of the other two devices.
- Licence: SIL Open Font License 1.1, copyright 2022 The Noto Project Authors
  (<https://github.com/notofonts/latin-greek-cyrillic>); `fonts/OFL.txt` is the `OFL.txt` of the
  same archive.
- The Condensed Medium face is a copy of the file in `devices/monitor-l15/assets/fonts/` (same
  hash); the device SDK offers no shared font path and a device may not import another device. The
  Condensed Bold file is the unmodified file of the archive. MonitorB8 bundles no ExtraCondensed
  Bold file: the value classes use Condensed Bold.
- `src/screen/fonts.module.css` declares the two faces and the type classes of
  B8-SCR-096..B8-SCR-113; the font size of a class is the em of its row in 02-screen.

### MonitorD3 (`devices/monitor-d3/assets/`)

Used by the MonitorD3 package: the device front and the layout are the art of the device
page and of the layout developer page, the fonts are bundled for the screen (D3-SCR-116).

| File                           | Content                                                                                                                                   | Notes                                                                                                                                                                                                                                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `device-front.svg`             | Front face of the compact monitor/defibrillator with a black glass, vector drawing, view box 1000 x 830 units, 43 kB                      | GPL-3.0-only; in the units of `01-controls.md` (D3-CTL-001..016); the 17 labels of D3-CTL-004 as glyph outlines with `data-text`; see [Device fronts](#device-fronts)                                                                                                                                                    |
| `layout.svg`                   | Hotspot layout: the 26 elements of the layout table of `01-controls.md` (`screen`, `alarmLamp`, the keys, the knobs, the five indicators) | GPL-3.0-only (D3-CTL-010); references `device-front.svg` by relative path (`<image id="image1" href="device-front.svg">` over the whole view box `0 0 1000 830`); input for `tools/layout-codegen` with the stage fit of D3-CTL-011 (`layout.config.json`: x 0, width 1301.20, the stage is the art rectangle, ADR 0026) |
| `fonts/*.ttf`, `fonts/OFL.txt` | Screen fonts (three Noto Sans faces) and their licence text                                                                               | See [Fonts (MonitorD3)](#fonts-monitord3) below                                                                                                                                                                                                                                                                          |

MonitorD3 has no other binary asset.

- **Sounds.** It has no voice files: the eleven voice prompts of the AED mode are shown
  as text on the screen and stay `unsure` and silent (`docs/sounds.md`). The twelve tones are
  synthesised at run time from the tone table (`src/sound/tone-table.ts`).
- **Screen.** The screen is drawn in code (vector shapes, text and canvases), and its pictures are
  the visual baselines of the pictures table below.
- **Art.** The knob cap is a disc of the radius of the `modeKnob` element so that the view can cover
  it with its own rotated cap, bar and dot. The art draws every indicator unlit, the glass black and
  the bar and dot of the knob at `Off`.

#### Fonts (MonitorD3)

The three faces of D3-SCR-089 to D3-SCR-115 are byte copies of the files of MonitorL15 and MonitorB8
(02 "Typography"), so the screen needs no network access (UI-06). All are licensed
under the SIL Open Font License 1.1; the licence text is `fonts/OFL.txt` (the same file as the one
of the other devices).

| File                                    | Face                          | Used for                                                                                | SHA-256                                                            |
| --------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `fonts/NotoSans-ExtraCondensedBold.ttf` | Noto Sans ExtraCondensed Bold | Values (D3-SCR-089..096); the file of MonitorL15                                        | `6557ab3033b1bfb42882484b15e9f802731354d9c222b6abd884488061ce8be3` |
| `fonts/NotoSans-CondensedMedium.ttf`    | Noto Sans Condensed Medium    | Medium texts (D3-SCR-098..109, D3-SCR-111); the file of MonitorB8                       | `f77b058861b9e63d18782e46787f6570a7968aacdf299cbd481a998658a71876` |
| `fonts/NotoSans-CondensedBold.ttf`      | Noto Sans Condensed Bold      | Bold texts (D3-SCR-097, D3-SCR-103, D3-SCR-110, D3-SCR-112..115); the file of MonitorB8 | `3d07c9a3b52211e579de0a08447bf7cddc312ec9fa09a09c36d81eaa92d4bef3` |

- Source:
  <https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSans-v2.015/NotoSans-v2.015.zip>
  (release `NotoSans-v2.015`, 20 November 2024, the `NotoSans/unhinted/ttf/` files of the archive;
  version string `Version 2.015`), the same release as the faces of the other devices.
- Licence: SIL Open Font License 1.1, copyright 2022 The Noto Project Authors
  (<https://github.com/notofonts/latin-greek-cyrillic>); `fonts/OFL.txt` is the `OFL.txt` of the
  same archive.
- The device SDK offers no shared font path and a device may not import another device, so the three
  files are copies of `devices/monitor-b8/assets/fonts/` (same hashes).
- `src/screen/fonts.module.css` declares the three faces (`OpenResus D3 Value`, `OpenResus D3 Text`,
  `OpenResus D3 Message`); the same file holds the type classes of D3-SCR-089..D3-SCR-115.

### MonitorG1 (`devices/monitor-g1/assets/`)

Used by the MonitorG1 package: the only runtime assets are the two screen faces and their
licence text. MonitorG1 is a device without art (ADR 0029): it has no `device-front.svg`, no
`layout.svg` and no `layout.config.json`, because its whole stage is its screen, drawn in code
(HTML elements, text and the style sheets of `src/screen/`). It is silent and has
no voice files and no sound files: it never calls the audio service (see `docs/sounds.md`).

| File                           | Content                                              | Notes                                           |
| ------------------------------ | ---------------------------------------------------- | ----------------------------------------------- |
| `fonts/*.ttf`, `fonts/OFL.txt` | Screen fonts (two Noto Sans faces) and their licence | See [Fonts (MonitorG1)](#fonts-monitorg1) below |

#### Fonts (MonitorG1)

The two faces of G1-SCR-010 are byte copies of the files of MonitorC3, so the
screen needs no network access (UI-06). Both are licensed under the SIL Open Font License 1.1; the
licence text is `fonts/OFL.txt` (the same file as the one of the other devices).

| File                         | Face              | Used for                                                                   | SHA-256                                                            |
| ---------------------------- | ----------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `fonts/NotoSans-Regular.ttf` | Noto Sans Regular | Texts and labels, weight 400 (G1-SCR-010); the file of MonitorC3           | `f3961a9cde016d41a4879aecda1474d3a36d6bf54fa0e4643de029cc2248b0e8` |
| `fonts/NotoSans-Bold.ttf`    | Noto Sans Bold    | Numbers, names and buttons, weight 700 (G1-SCR-010); the file of MonitorC3 | `87cb2d84472a7d66da659ee47b6cdb9552326e8c128245231f191b6ac72529d9` |

- Source:
  <https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSans-v2.015/NotoSans-v2.015.zip>
  (release `NotoSans-v2.015`, 20 November 2024, the `NotoSans/unhinted/ttf/` files of the archive;
  version string `Version 2.015`), the same release as the faces of the other devices.
- Licence: SIL Open Font License 1.1, copyright 2022 The Noto Project Authors
  (<https://github.com/notofonts/latin-greek-cyrillic>); `fonts/OFL.txt` is the `OFL.txt` of the
  same archive (same hash as the file of MonitorC3).
- The device SDK offers no shared font path and a device may not import another device, so the two
  files are copies of `devices/monitor-c3/assets/fonts/` (same hashes).
- `src/screen/fonts.module.css` declares one family, `OpenResus G1`, with the two faces; the sizes
  and weights of every text are in `src/screen/Screen.module.css` and `Controls.module.css`
  (G1-SCR-012, G1-SCR-013). The faces have no glyph for the bullet `●` of the running pacing state
  (OQ-2602); the screen draws it with the fallback face of the system.
- The screenshot baselines of MonitorG1 (`e2e/visual/monitor-g1-*.spec.ts-snapshots/*.png`) are
  project output, made by the visual tests from the code in the pinned container, under
  GPL-3.0-only; they show no art.

### Web app (`apps/web/src/`)

The only committed assets of the web app are the landing pictures below.

#### Landing pictures (`apps/web/src/landing/pictures/`)

100 WebP pictures for the landing page: 90 view pictures in English, Czech and Ukrainian and 10
device pictures. They are rendered from the running app by `tools/landing-pictures`
(`pnpm landing:pictures`) at twice the pixel density. Source: rendered
by the tool from the app; licence GPL-3.0-only as project output.

- The panel and setup pictures show a real play of the scenario `als-adult`; the device
  pictures show the five monitors in the first phase of `post-rosc-adult`.
- The device fronts show the device art of `devices/*/assets/device-front.svg`.
- The files carry no metadata except the sRGB colour profile of the browser's encoder, and their
  names contain no product names.

| Files                                         | Content                                                                                                                                 | Notes                                                                                                                                                                             |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session-setup-<theme>-<locale>-<width>.webp` | Setup page "Training setup", scenario `anaphylaxis` chosen through the inline list, the card with its preview open, no device connected | 1440 x 900 CSS pixels at density 2, desktop layout, scrolled to the top; the device section shows the code and the QR code; the loopback warning of the capture address is hidden |
| `panel-patient-...`, `panel-devices-...`      | Run screen at 5:40 of the run: ventricular fibrillation, CPR running; `panel-devices` with the panel "Monitor" open                     | Same session and moment; the panel "Monitor" lists the connected MonitorL15                                                                                                       |
| `panel-scenario-...`                          | Run screen at the same moment with the panel "Tasks" open, phase after the third shock                                                  | Ask mode, the proposal of the third shock confirmed, adrenaline and amiodarone given                                                                                              |
| `panel-debriefing-...`                        | Debriefing in the frame of the run screen ("More › Debriefing") at the end of the run                                                   | Every key time filled                                                                                                                                                             |
| `monitor-c3-device-<width>.webp`              | MonitorC3 front, booted, first phase of `post-rosc-adult`                                                                               | 640 and 1280 px, transparent around the drawing, cut to the crop of the layout                                                                                                    |
| `monitor-l15-device-<width>.webp`             | MonitorL15 front, profile `als-training`, first phase of `post-rosc-adult`                                                              | 640 and 1280 px, transparent around the drawing, cut to the crop of the layout                                                                                                    |
| `monitor-b8-device-<width>.webp`              | MonitorB8 front, profile `als-training`, first phase of `post-rosc-adult`, the alarm it raises shown                                    | 640 and 1280 px, transparent around the drawing, cut to the crop of the layout                                                                                                    |
| `monitor-d3-device-<width>.webp`              | MonitorD3 front, profile `als-training`, first phase of `post-rosc-adult`, the alarm it raises shown                                    | 640 and 1280 px, transparent around the drawing, cut to the crop of the layout                                                                                                    |
| `monitor-g1-device-<width>.webp`              | MonitorG1 screen (it has no front art), first phase of `post-rosc-adult`, nothing charged, SYNC and pacing off                          | 640 x 360 and 1280 x 720 px, opaque, not framed and not cut out                                                                                                                   |

`<theme>` is `light` or `dark`, `<locale>` is `en`, `cs` or `uk`. A view has the widths 640, 1280
and 1800 (16:10; the 1800 px file is only for the dialog). Limits (1 kB = 1000
bytes): views 35, 90 and 160 kB, devices 60 and 120 kB, checked by
`tools/landing-pictures/src/committed-set.test.ts`.

### Device template (`devices/_template/assets/`)

| File               | Content                                                                 | Notes                                                                            |
| ------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `device-front.svg` | Placeholder front: three grey rectangles (body, screen, power button)   | GPL-3.0-only; example code, not shipped                                          |
| `layout.svg`       | Hotspot layout of the template (`display_area`, `power_button_outline`) | References `device-front.svg` by relative path; input for `tools/layout-codegen` |

## Generated pictures

Repository tools make these pictures from the code; they are project output under GPL-3.0-only
and are listed by folder, not file by file. Regenerate them with the tool instead of editing them.

| Folder                                 | Content                                                                                                                              | Made by                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/figures/<set>/*.png`             | Waveform strips, 12-lead pages and one stage screenshot for human review (104 files)                                                 | `tools/waveform-render` (commands in [`figures/README.md`](figures/README.md)); the `stage-layout` picture is a screenshot of the running app |
| `e2e/visual/*.spec.ts-snapshots/*.png` | Screenshot baselines of the visual tests: device screens, control panel, landing and notice pages (709 files, about 108 MB at 1.3.1) | Playwright in the pinned container (`pnpm e2e:visual:update`, see `docs/standards/testing.md`)                                                |

Pictures that show a device front (the visual baselines of the device pages and the `stage-layout`
screenshot) show the device art of `devices/*/assets/device-front.svg`.

### Generated pictures (MonitorB8)

The screenshot baselines of MonitorB8 (`e2e/visual/monitor-b8-*.spec.ts-snapshots/*.png`) are
project output, made by the visual tests from the code and the device art, and are not third-party
assets.

- Files of 1920 x 1080 px: standby, off and power-fail states, the
  welcome screen, the main screen, the menus including the alarm menus, the monitoring and NIBP
  states, the alarm states and the 12-lead view.
- They are written by Playwright in the pinned container (`pnpm e2e:visual:update`) under
  GPL-3.0-only.
- They show the art of `device-front.svg` and its fonts.

The code generates one further file for the device, `src/layout.generated.ts` (from `layout.svg`
and `layout.config.json` by `tools/layout-codegen`); it is code, not a picture.

## Sound files (MonitorL15)

The files of `devices/monitor-l15/assets/sounds/` are mono mp3 files of 64 kb/s under GPL-3.0-only.
They hold the speech only; the two alert beeps before a prompt are `tone-alert` of the tone table.

| File                                 | Length |
| ------------------------------------ | ------ |
| `voice-push-analyze.mp3`             | 0.95 s |
| `voice-analyzing-stand-clear.mp3`    | 1.71 s |
| `voice-motion-detected.mp3`          | 2.01 s |
| `voice-shock-advised.mp3`            | 0.98 s |
| `voice-stand-clear-push-shock.mp3`   | 1.79 s |
| `voice-no-shock-advised.mp3`         | 1.20 s |
| `voice-start-cpr.mp3`                | 1.13 s |
| `voice-connect-electrodes.mp3`       | 1.18 s |
| `voice-ventilate.mp3`                | 1.96 s |
| `voice-ventilate-once.mp3`           | 1.42 s |
| `voice-replace-battery.mp3`          | 1.01 s |
| `voice-check-pulse.mp3`              | 0.97 s |
| `voice-if-no-pulse-start-cpr.mp3`    | 1.93 s |
| `voice-if-no-pulse-push-analyze.mp3` | 1.69 s |
| `voice-witnessed-arrest.mp3`         | 2.25 s |
| `voice-enter-manual-mode.mp3`        | 1.19 s |
| `metronome-tock.mp3`                 | 0.08 s |

MonitorC3: see [Voice prompts (MonitorC3)](#voice-prompts-monitorc3). The other devices have no
sound files (`docs/sounds.md`).

## Third-party data and texts

| Item                                                                                                      | Used in                                                                                                                                                                                                                                                                                                              | Origin and licence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aggregate per-lead ECG statistics (percentiles of amplitudes and ST levels of normal and infarction ECGs) | `docs/architecture/twelve-lead.md` (normal targets in section 3, ACS presets in section 5), `packages/waveforms/src/ecg/measure/normal-targets.test-support.ts` (the section 3 table as test data), `packages/waveforms/src/ecg/acs/preset-targets.json` (targets of the ACS presets, documented in sections 4 to 7) | Computed from PTB-XL 1.0.3 (Wagner et al., PhysioNet 2022, https://doi.org/10.13026/kfzx-aw45) and PTB-XL+ 1.0.1 (Strodthoff et al., PhysioNet 2023, https://doi.org/10.13026/g6h6-7g88), licence CC BY 4.0. Changes: cohort selection, percentiles, unit correction of four columns. No record of the datasets is in the repository. Full attribution in `docs/architecture/twelve-lead.md` section 10. The attribution is also in `THIRD-PARTY-NOTICES.txt` of the web build (`apps/web/src/notices/web-notices.ts`); change both together. |
| Text of the code of conduct                                                                               | `CODE_OF_CONDUCT.md`                                                                                                                                                                                                                                                                                                 | Adapted and shortened from the Contributor Covenant, version 2.1 (https://www.contributor-covenant.org/version/2/1/code_of_conduct/), licence CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: shortened, a paragraph about clinical discussion added, reporting through the private vulnerability reporting of the repository. Attribution in `CODE_OF_CONDUCT.md`.                                                                                                                                                        |
