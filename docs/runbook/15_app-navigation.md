---
type: Runbook
title: Sidebar and toolbar design
description: Starting point, placement capabilities and verification for reusable app navigation.
timestamp: 2026-12-19T23:16:00Z
plans: [/docs/plans/15_app-navigation.md]
---

# Sidebar and toolbar design

## 2026-12-19

- **[finding]** UI had one clean checkout on `feat/dock-panel`, two commits ahead of `main`. Commit `59210e5` introduced a four-edge inspector and `c0ac278` changed demo tooling. Its nested example was an inspector inside an inspector. Recursive route navigation and action overflow remained open. The four helper tests passed on that branch only.
- **[decision]** Bruno requested a fresh design. Leave the original checkout intact. Start from UI `main` at `cec23e9`, carrying over no implementation, tests, demo or package changes from the experiment.
- **[verification]** The new `ae/codex/app-navigation` worktree matched local `main` before documentation. Git found no tracked dock-panel paths and confirmed `59210e5` was outside its ancestry. Both local Portal Layout worktrees were clean at `02c7635`. No remote refresh.
- **[finding]** The sibling Portal Layout library already exports ordered outlets, panel disclosure, layout reservations, content-sized movable widgets and floating widgets. Its standard shell fills the viewport. For an embedded app region, compose scoped outlets instead. UI main has no Portal Layout dependency. Check the package boundary with a consumer build before making an optional integration public.
- **[action]** Drafted [Plan 15](../plans/15_app-navigation.md) for design review. Defaults beyond the brief are recommendations. No changes to runtime code, dependencies or hosting.
