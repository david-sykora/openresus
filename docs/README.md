# Documentation

The index of the OpenResus documentation. The [README](../README.md) describes the project; this
folder holds what a reader needs to understand, use, extend and check it.

## How to read it

- **Start with the use you have.**
  - To run a training, read the [user guide](user-guide.md); to try it on one computer, "Quick
    start" in the [README](../README.md) is enough.
  - To run the server for other people, read [`deployment.md`](deployment.md).
  - To change the code, start with [`architecture/overview.md`](architecture/overview.md), then the
    document of the part you touch.
  - To add a device, a language or a scenario, follow the rows of "Common tasks" in
    [`../AGENTS.md`](../AGENTS.md).
- **Specifications are the source of device behaviour.** The behaviour of every simulated device is
  written down as numbered requirements in [`devices/<id>/`](devices/); the device's
  `conformance.md` maps each requirement to its tests. Where a behaviour is not settled,
  the simulator follows a working default recorded in the device's `open-questions.md`.
- **Documents say what is, decisions say why.** Architecture documents describe the code as it is.
  An ADR (architecture decision record) records one decision and its reasons, and is changed only
  by a new ADR that supersedes it.
- **The project is a training tool, not a medical device.** See the
  [disclaimer](disclaimer.md).

## Glossary of the identifiers

Identifiers are stable: an id is never given to another thing, so a text search finds the definition
and every place that mentions it. The numbers of open questions and modelling decisions start again
in every device, so read an `OQ-` or `MD-` id together with the device of the file it stands in.

| Identifier                         | Meaning                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `L15-SCR-012`, `D3-SYN-004`        | A requirement of a simulated device: the device prefix (`L15`, `C3`, `B8`, `D3`, `G1`), a three-letter area (`SCR` screen, `SYN` sync, `PAC` pacing, `ALM` alarms, ...; each device README lists its areas) and a number. Its row in the device's `conformance.md` names the tests; the name of a test that checks the requirement starts with the id. |
| `LL-14`, `SX-12`, `MX-71`, ...     | A requirement of the app, outside the devices: landing page (`LL`), training setup (`SX`), run screen (`MX`), control panel (`CR`), and so on. They are written in [`architecture/`](architecture/), mostly in [`ui-rendering.md`](architecture/ui-rendering.md).                                                                                      |
| `TH012`, `PA12`, `S16`, ...        | A row of a transition table of a device: the letters name the region or the area (`TH` therapy, `PA` pacing, `DG` 12-lead, ...), the number the row. The tables are in the area files (06 to 11 and others) or in the `13-statechart.md` of the device; like an `OQ-` number the row ids start again in every device.                                  |
| `SC-nnn`                           | A screen of a device in its `15-screen-catalogue.md` (MonitorL15, MonitorC3): the exact texts and the layout the simulator draws.                                                                                                                                                                                                                      |
| `OQ-nnn`                           | An open question of a device: something that is not settled, with the working default the simulator uses. Kept in the device's `open-questions.md`; `SC-OQ-nn` are the clinical questions of the scenarios ([`scenarios/open-questions.md`](scenarios/open-questions.md)).                                                                             |
| `MD-n`                             | A modelling decision in a device README: a choice made for the simulator, with its reason.                                                                                                                                                                                                                                                             |
| `ADR nnnn`                         | An architecture decision record in [`adr/`](adr/).                                                                                                                                                                                                                                                                                                     |
| `TS-nn`, `UI-nn`, `TE-nn`, `SE-nn` | A rule of the standards in [`standards/`](standards/): TypeScript, CSS and UI, testing, security.                                                                                                                                                                                                                                                      |
| `DK-nn`, `PI-nn`                   | A requirement of the container image ([`../docker/README.md`](../docker/README.md)) and of the Raspberry Pi image ([`../rpi/TESTING.md`](../rpi/TESTING.md)).                                                                                                                                                                                          |

An id that stands in none of these places is not used in this repository
([ADR 0035](adr/0035-public-files-state-the-product-only.md)).

## The documents by purpose

### Using it

| Document                                               | Content                                                                                                           |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| [`user-guide.md`](user-guide.md)                       | Running a training on a local network, from the empty computer to the debriefing, with a table of what goes wrong |
| [`deployment.md`](deployment.md)                       | The server behind a reverse proxy with TLS, the proxy settings, backup and upgrade                                |
| [`disclaimer.md`](disclaimer.md)                       | What OpenResus is not, and the limits of its scenarios, devices and translations                                  |
| [`../README.md`](../README.md)                         | What OpenResus does and how to start: openresus.com, Docker, manually, Raspberry Pi                               |
| [`../apps/server/README.md`](../apps/server/README.md) | The session server: settings, database, origins, rate limits                                                      |
| [`../apps/web/README.md`](../apps/web/README.md)       | The web app and its developer pages                                                                               |
| [`../docker/README.md`](../docker/README.md)           | The container image                                                                                               |
| [`../rpi/README.md`](../rpi/README.md)                 | The Raspberry Pi appliance image                                                                                  |
| [`scenarios/format.md`](scenarios/format.md)           | The format of a scenario file, how to check it and a prompt for writing one with a language model                 |
| [`../scenarios/README.md`](../scenarios/README.md)     | The built-in scenario files                                                                                       |
| [`scenarios/library.md`](scenarios/library.md)         | The built-in scenarios and the pages that describe them                                                           |

### Architecture

| Document                                                                       | Content                                                            |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| [`architecture/overview.md`](architecture/overview.md)                         | Repository layout, dependency rules, data flow, production runtime |
| [`architecture/device-sdk.md`](architecture/device-sdk.md)                     | The device plugin contract and the checklist for adding a device   |
| [`architecture/protocol.md`](architecture/protocol.md)                         | Messages and the REST API                                          |
| [`architecture/physiology.md`](architecture/physiology.md)                     | The patient model                                                  |
| [`architecture/waveforms.md`](architecture/waveforms.md)                       | The waveform generators                                            |
| [`architecture/twelve-lead.md`](architecture/twelve-lead.md)                   | The 12-lead ECG and acute coronary syndrome patterns               |
| [`architecture/timeline.md`](architecture/timeline.md)                         | The run record and the evaluation checklist                        |
| [`architecture/scenarios.md`](architecture/scenarios.md)                       | The scenario model, the engine and the authoring guide             |
| [`architecture/persistence-and-auth.md`](architecture/persistence-and-auth.md) | Storage, training codes and instructor tokens                      |
| [`architecture/ui-rendering.md`](architecture/ui-rendering.md)                 | The fixed stage, scaling, CSS and the screens of the app           |
| [`architecture/i18n.md`](architecture/i18n.md)                                 | Translations and adding a language                                 |

### Devices

| Document                                                     | Content                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| [`devices/monitor-l15/`](devices/monitor-l15/)               | MonitorL15, a monitor/defibrillator: specification, conformance, open questions |
| [`devices/monitor-c3/`](devices/monitor-c3/)                 | MonitorC3, a monitor/defibrillator keyed with a jog dial                        |
| [`devices/monitor-b8/`](devices/monitor-b8/)                 | MonitorB8, a bedside patient monitor with an alarm system                       |
| [`devices/monitor-d3/`](devices/monitor-d3/)                 | MonitorD3, a compact monitor/defibrillator with an alarm system                 |
| [`devices/monitor-g1/`](devices/monitor-g1/)                 | MonitorG1, our own generic monitor/defibrillator                                |
| [`devices/_template/`](devices/_template/)                   | The specification folder to copy when adding a device                           |
| [`scenarios/open-questions.md`](scenarios/open-questions.md) | The open clinical questions of the scenarios                                    |

### Decisions

| Document                 | Content                                       |
| ------------------------ | --------------------------------------------- |
| [`adr/`](adr/)           | Architecture decision records and their index |
| [`vision.md`](vision.md) | Goal, scope and non-goals of the project      |

### Standards

| Document                   | Content                                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------------- |
| [`standards/`](standards/) | The binding rules: TypeScript, CSS and UI, testing, git workflow, security, naming and legal |

### Assets and sounds

| Document                 | Content                                                                       |
| ------------------------ | ----------------------------------------------------------------------------- |
| [`assets.md`](assets.md) | Every binary asset with its licence                                           |
| [`sounds.md`](sounds.md) | The manifest of the sounds of the monitors and their status                   |
| [`figures/`](figures/)   | Review pictures of waveforms and device layouts, made by the repository tools |

### Contributing

| Document                                   | Content                                                     |
| ------------------------------------------ | ----------------------------------------------------------- |
| [`../CONTRIBUTING.md`](../CONTRIBUTING.md) | How to contribute, the licence of contributions             |
| [`../AGENTS.md`](../AGENTS.md)             | The rules for every contributor and every AI coding agent   |
| [`../tools/README.md`](../tools/README.md) | The repository tools: generators, checks, the verify runner |

### Ideas

| Document               | Content                                       |
| ---------------------- | --------------------------------------------- |
| [`ideas.md`](ideas.md) | The backlog of features that do not exist yet |
