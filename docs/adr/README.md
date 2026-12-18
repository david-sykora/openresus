# Architecture decision records

Each record has a status line and the sections Context, Decision and Consequences.

- A decision is changed only by a new ADR that supersedes the old one. The old one gets
  `Status: superseded by NNNN`.
- Where reality grew beyond a decision after it was taken, the ADR gets a note at the end that names
  the release ("Note (1.0)"). The decision itself is not changed; its wording may be.

| ADR                                                              | Title                                                                                    | Status                                    |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------- |
| [0001](0001-new-repository.md)                                   | New repository with clean history                                                        | accepted                                  |
| [0002](0002-neutral-device-naming.md)                            | Neutral device and feature naming                                                        | accepted                                  |
| [0003](0003-fixed-stage-rendering.md)                            | Fixed stage with uniform scaling for devices                                             | accepted, partly superseded by 0026       |
| [0004](0004-state-authority-split.md)                            | Server owns the patient, devices own device state                                        | accepted                                  |
| [0005](0005-solidjs.md)                                          | SolidJS for all UI                                                                       | accepted                                  |
| [0006](0006-fastify-socketio-zod.md)                             | Fastify, Socket.IO and shared Zod schemas                                                | accepted                                  |
| [0007](0007-sqlite-and-tokens.md)                                | SQLite storage, session codes and instructor tokens                                      | accepted                                  |
| [0008](0008-statecharts.md)                                      | XState statecharts for device logic                                                      | accepted                                  |
| [0009](0009-gpl-3.md)                                            | GPL-3.0 licence                                                                          | accepted                                  |
| [0010](0010-i18n.md)                                             | i18n with typed catalogues, English reference                                            | accepted                                  |
| [0011](0011-append-only-run-record.md)                           | Append-only run record, folded by a pure function                                        | accepted                                  |
| [0012](0012-device-model-schemas-in-protocol.md)                 | Device model schemas live in the protocol package                                        | accepted                                  |
| [0013](0013-control-panel-breakpoints.md)                        | Control panel breakpoints                                                                | accepted, partly superseded by 0020, 0021 |
| [0014](0014-scenario-engine-reducer.md)                          | Scenario engine as a pure reducer over the run record                                    | accepted                                  |
| [0015](0015-device-report-descriptors.md)                        | Device reports as descriptors, drawn in the browser                                      | superseded by 0018                        |
| [0016](0016-three-dimensional-heart-vector.md)                   | Three-dimensional heart vector and a fixed 12-lead matrix                                | accepted                                  |
| [0017](0017-ecg-pathology-patient-property.md)                   | ECG pathology is a patient property, independent of the rhythm                           | accepted                                  |
| [0018](0018-shared-twelve-lead-view.md)                          | A shared 12-lead view in the device SDK, drawn from the device's signal history          | accepted                                  |
| [0019](0019-near-field-chest-term-af.md)                         | Near-field chest term for atrial fibrillation waves                                      | accepted                                  |
| [0020](0020-light-theme-for-landing-and-setup.md)                | A light theme for the landing page and the session setup page                            | accepted, partly superseded by 0021, 0028 |
| [0021](0021-design-system-and-control-panel-layout.md)           | A design system, the control panel layout by width and modals over the dock              | accepted, partly superseded by 0028, 0030 |
| [0022](0022-english-primary-scenario-languages.md)               | English is the primary language of scenarios and the language follows the viewer         | accepted                                  |
| [0023](0023-monitor-models-without-therapy.md)                   | Monitor models without therapy and the scenarios they can run                            | accepted, decision 4 superseded by 0028   |
| [0024](0024-shared-alarm-building-blocks.md)                     | Shared alarm building blocks in the device SDK                                           | accepted                                  |
| [0025](0025-raspberry-pi-appliance-image.md)                     | Production build, container image and Raspberry Pi appliance image                       | accepted                                  |
| [0026](0026-device-stage-is-the-art-rectangle.md)                | The device stage is the rectangle of the device art                                      | accepted, partly superseded by 0029       |
| [0027](0027-local-customisation-of-the-raspberry-pi-image.md)    | Optional local customisation of the Raspberry Pi image                                   | accepted                                  |
| [0028](0028-participant-chooses-the-monitor-model.md)            | The participant chooses the monitor model; connected monitors restrict the scenarios     | accepted                                  |
| [0029](0029-device-without-art-landscape-and-portrait-stages.md) | A device without art: a screen stage in landscape and portrait                           | accepted                                  |
| [0030](0030-run-screen-on-one-screen.md)                         | The run screen on one screen: phase strip, rhythm column, mixing desk and dock           | accepted                                  |
| [0031](0031-device-page-menu.md)                                 | A menu on the device page and a free bar under the portrait stage                        | accepted                                  |
| [0032](0032-scenario-import-per-training.md)                     | A scenario imported from a YAML file belongs to one training and lives in its run record | accepted                                  |
| [0033](0033-public-repository-is-a-filtered-export.md)           | The public repository is a filtered export of the development repository                 | accepted, partly superseded by 0035       |
| [0034](0034-optional-third-party-analytics.md)                   | Optional web analytics from the operator's own instance, off by default                  | accepted                                  |
| [0035](0035-public-files-state-the-product-only.md)              | Public files state the product only: no working notes and no internal ids                | accepted                                  |
