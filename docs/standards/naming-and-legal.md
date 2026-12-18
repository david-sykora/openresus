# Naming and legal standard (binding)

Which names must never appear, the terms to use instead, what specifications may say about sources,
and the licence, disclaimer and language rules.

## No manufacturer or trademark names

Manufacturer names, product names and trademarked feature names of real medical devices must not
appear **anywhere**: source code, identifiers, comments, file names, asset file names, asset
metadata (EXIF, SVG attributes, layer names), documentation, commit messages, branch names, issue
texts. If the brand guard fails, rename; never bypass it.

### What the brand guard checks

The brand guard (`tools/brand-guard`) checks file paths, file contents, staged changes, commit
messages and asset metadata. It reads the metadata with its own TypeScript reader, no external tool:

- PNG: the text chunks (tEXt, zTXt, iTXt) and the EXIF and ICC payloads;
- WebP: the EXIF, XMP and ICC chunks;
- MP3: the ID3v2 and ID3v1 tags;
- TrueType and OpenType fonts: the `name` table;
- SVG: the `<title>`, `<desc>` and `<metadata>` texts with character references decoded, and the
  metadata of embedded raster images.

A binary file of another format, or a broken one, cannot be checked and fails the guard.

### The denylist

The denylist is **private** and stays with the maintainer. It is not in the repository and is never
published, quoted, attached or handed out. On a match the guard prints the file and the line and
nothing about the name.

- CI reads it from the secret `BRANDGUARD_DENYLIST`, the maintainer's machine from the untracked
  `.brandguard` file (one term per line, case-insensitive).
- Terms match anywhere, including inside identifiers. A term ending with `$` must not be followed by
  a letter or digit (for marks that are a prefix of an ordinary English word).

### Without the list

What the guard does without the list depends on where it runs. An empty `BRANDGUARD_DENYLIST` counts
as not set, and the local file is read next.

- **On a contributor's machine** (`CI` not set) it prints a warning that nothing was checked and
  passes, so a contributor without the list can work with the hooks, `pnpm verify` and `pnpm gate`.
- **In CI, for a pull request from a fork,** the workflow marks the run
  (`BRANDGUARD_FORK_PULL_REQUEST=true`) because a fork cannot read the secret. The guard prints a
  notice that names the maintainer's check and passes. The maintainer runs the full guard with the
  list before merging an outside pull request.
- **In every other CI run** (a push to `main`, a pull request from a branch of the repository
  itself) it never passes without the list: a missing secret fails the run. Every push to `main` is
  checked with the list, so a name that slipped through a fork pull request is found there.

## Glossary (use these terms)

| Concept                                                                         | Our term                          |
| ------------------------------------------------------------------------------- | --------------------------------- |
| Modelled monitor/defibrillator (first device)                                   | MonitorL15, id `monitor-l15`      |
| Modelled second monitor/defibrillator                                           | MonitorC3, id `monitor-c3`        |
| Modelled bedside patient monitor (third device)                                 | MonitorB8, id `monitor-b8`        |
| Modelled third monitor/defibrillator (fourth device)                            | MonitorD3, id `monitor-d3`        |
| Own generic monitor/defibrillator, not modelled on a real device (fifth device) | MonitorG1, id `monitor-g1`        |
| Report of the resuscitation events                                              | Event Summary                     |
| Rhythm analysis system of the AED                                               | shock advisory analysis (SAA)     |
| Continuous VF/VT surveillance during monitoring                                 | VF/VT surveillance                |
| Combined pacing/defibrillation electrodes                                       | therapy electrodes, pads          |
| CO2 sampling accessory                                                          | sampling line                     |
| High-contrast display mode                                                      | high-contrast mode                |
| Receiving station for transmitted reports                                       | receiving station                 |
| Data review software                                                            | (do not mention)                  |
| CPR feedback/optimisation feature                                               | (do not mention)                  |
| Pulse oximetry / capnography technology vendors                                 | (do not mention; use SpO2, EtCO2) |
| Carboxyhaemoglobin and methaemoglobin measured by the oximeter                  | COHb, MetHb                       |
| Battery and charger product names                                               | battery, charger                  |

## Specifications and quotations

The device specifications (`docs/devices/<id>/`) describe the behaviour of the modelled devices in
our own words.

- A public text (specification, code, comment, test, changelog, issue) states the behaviour of the
  simulator only.
- The column `Source` of a requirement table holds ids of this repository only (`OQ-`, `MD-`,
  requirement ids) or `-`.
- Clinical guidelines, scientific papers and open datasets are cited as usual, and everything a
  licence demands (attribution, notices) stays.
- Screen texts, menu labels, messages and voice prompts that the simulator shows or plays are kept
  verbatim on purpose: they are the behaviour being modelled. They are written as code-formatted
  literals (`Not Implemented`) and are not counted as quotations. Trademarked labels among them are
  renamed with the glossary above.

## Pictures of the devices

The device fronts and the pictures of the README and the landing page are drawings made for this
project. They carry no manufacturer mark and no product name. A simulated device has the
layout and the controls of its class of device, because trainees practise on them; this likeness is
accepted. The README says next to the pictures that the project is not affiliated with
any manufacturer.

## Medical disclaimer

One sentence near the top of the README says that OpenResus is a training tool and not a device for
real clinical use. It must not be removed.

## Licence

GPL-3.0 (`LICENSE`). Contributions are accepted under the same licence (see `CONTRIBUTING.md`).
Third-party code or assets must have a compatible licence; third-party assets and data are listed in
`docs/assets.md`. Third-party packages are checked by the licence allow list
(`docs/standards/security.md`, SE-07).

## Language

English for code, comments, docs, commits and catalogue keys. User-facing text lives in i18n
catalogues.
