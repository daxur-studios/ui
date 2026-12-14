---
type: Plan
title: Gantt and track timelines
description: Reusable layout, viewport and editing with a flight schedule example.
timestamp: 2026-12-13
status: active
runbook: /docs/runbook/14_gantt.md
---
# Gantt and track timelines

Give apps control of the data, time unit, appearance, validation and persistence. Use a pure layout layer and a standalone Angular viewport. Demonstrate it in a local flight planner.

- [x] Pack overlaps by default, support overlays and query just the visible area in both dimensions.
- [x] Pan through time, report the loaded window, zoom, show markers, ranges and dependencies.
- [x] Preview and cancel pointer edits. Request snapped moves and trims by pointer or keyboard. Preserve locked bars.
- [x] Supply replaceable content, narrow bar fallbacks, responsive examples and details on demand.
- [x] Verify layout and browser behaviour, document integration and capture a narrated walkthrough.
- [x] Preview linked moves and end trims on flights and footage. Validate the entire proposal, support single edits and undo a chain in one step.
- [x] Move a selection by pointer or keyboard, keep relative rows, snap to nearby bar edges and undo the whole change. Check touch and shared Ripple followers.
- [x] Draw selection boxes and scroll at the edges while selecting, moving or trimming. Verify cancellation, paging and touch panning.
- [x] Make occupied slots and resource or global closures optional. Explain the blocking bar or period before a drop and reject invalid group moves and keyboard edits atomically.
- [x] Filter and order rows, keep selected IDs, navigate through selections and validate against hidden bookings.
- [x] Show UTC days, weeks and months, shade time outside working hours and open days from compact summaries.
- [x] Collapse groups and reorder visible rows by pointer, touch or keyboard without losing hidden selections, assignments or filtered positions.
- [x] Display optional, independently indexed comparison ranges without affecting the schedule. Compare three SVG options on simulated flight updates.
- [x] Review open tasks and crew alerts, filter exceptions and recall named browser views independently of selections and edits.
- [x] Reserve colour for operational meaning. Tie Latch corners to real handles and preserve the positioning label across lenses.
- [x] Demonstrate independent, read-only crew activities, whole-duty rails and week-long standby with windowed loading.
- [x] Jump by resource, search result and UTC date, reset both axes and restore the view from an address.
- [x] Check large stacked layouts against a direct scan and exercise the paged roster.
- [x] Page remote activities with bounded caching and search unloaded dates and rows from the keyboard.
- [x] Measure sustained two-axis scrolling, retained memory and distant activity search on the 5,000-person sample roster in the production build.
- [x] Link flight edits to a dispatch team chart, review availability and replace either crew member with undo.
- [x] Ship [one adoption guide](../../projects/ui/GANTT.md) for Angular screens sharing calendar rulers, bar styles, editing and search.
- [ ] Preview a crew clash before a flight move commits and allow users to review alternative assignments.
- [ ] Profile the occasional slow frames during rapid week-view pans and check longer sessions with remote activity data.
