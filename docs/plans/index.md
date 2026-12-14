---
type: Index
title: Plans Index
description: Index of architectural and implementation plans for @daxur-studios/ui.
timestamp: 2026-10-22T00:00:00Z
tags: [documentation, plans, index]
---

# Plans Index

- [10_stop-motion-demos.md](10_stop-motion-demos.md) — active: installed-package narrated UI demo pilot and remote delivery rehearsal.

| Plan                                                                                   | Status    | Description                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [00_architecture-and-entrypoints.md](00_architecture-and-entrypoints.md)               | proposed  | Architecture, framework integration boundaries, and multi-entrypoint structure for the UI library.                                                                                                                            |
| [01_testing-and-architecture-evaluation.md](01_testing-and-architecture-evaluation.md) | active    | Multi-agent evaluation of framework coupling (Angular-free vs CDK) and establishing Playwright alongside Vitest.                                                                                                              |
| [02_spike-standard-and-thumbnails.md](02_spike-standard-and-thumbnails.md)             | active    | Spike and example workflow for DOM-only UI pages, with static Playwright thumbnails. Draft standard in [`docs/standards/spikes.md`](../standards/spikes.md).                                                                  |
| [03_slider-svg-spike.md](03_slider-svg-spike.md)                                       | completed | First UI spike passed; reflection identifies precise value editing and coordinated density presets as follow-up exploration.                                                                                                  |
| [04_reactive-forms-contract.md](04_reactive-forms-contract.md)                         | active    | Required reactive forms (`ControlValueAccessor`) support for every value-bearing control via a shared base, starting with the slider. Standard in [`docs/standards/form-controls.md`](../standards/form-controls.md).         |
| [05_multi-attempt-element-spikes.md](05_multi-attempt-element-spikes.md)               | active    | Multi-attempt HUD style explorations per UI element (`slider`, `button`), catalog preference ranking & `keep`/`discard` curation, and `UiFormControl<boolean>` support for buttons.                                           |
| [06_theming-and-density.md](06_theming-and-density.md)                                 | active    | Multi-theme system (scheme × mode × density) via `data-ui-*` scopes, a signal `UiThemeService`, and the reusable `ui--theme-picker` mounted in the demo shell.                                                                |
| [07_headless-slider-core.md](07_headless-slider-core.md)                               | active    | Headless `UiSliderBase` de-duplication of the slider attempts (spike 07a) and evaluation of a procedural slider-parts layer (spike 07b).                                                                                      |
| [08_agent-work-records.md](08_agent-work-records.md)                                   | active    | Establish a low-friction rule for linking agent work sessions to initiative records or a monthly work log.                                                                                                                    |
| [09_cybersigillism-svg-lighting.md](09_cybersigillism-svg-lighting.md)                 | active    | Modular non-stretching SVG cybersigil geometry (thorns, star flares, 3-slice/9-slice frames) shaded with hardware-accelerated SVG `feSpecularLighting` chrome filters across sliders, buttons, inputs, dividers, and dialogs. |
| [11_sigil-review-harness.md](11_sigil-review-harness.md)                               | active    | One command that renders any procedural ornament generator across seeds and screen sizes into a contact sheet beside its concept reference, with measurements an agent can compare between runs.                              |
| [12_tube-kit-containment.md](12_tube-kit-containment.md)                               | proposed  | Fix the review fixture's nested keep-out boxes and make the tube kit stay inside its box or declare its overhang.                                                                                                             |
| [13_game-controls.md](13_game-controls.md) | active | Two game styles, Flight dip sliders, Playwright checks and narrated page demos. |
| [14_gantt.md](14_gantt.md) | active | Gantt [adoption guide](../../projects/ui/GANTT.md), flight assignments, crew checks, roster performance, remote paging, global search, crewing, shared links, large roster tests, comparison ranges, flight lenses, saved views, collapsible groups, manual ordering, filtering, selection navigation, calendar scales, availability checks, box selection, edge scrolling, group moves and ripple editing. |
