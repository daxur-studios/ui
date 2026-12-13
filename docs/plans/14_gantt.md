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

