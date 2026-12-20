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

## 2026-12-20

- **[action]** Built the navigation secondary entry point from main. The standalone shell scopes portal contributions. The demo moves one mounted toolbar between top, bottom and sidebar flow slots, with a visible fallback. Sidebar projections and portal outlets cover top, scrollable middle and bottom. Current route, brand, header, account, actions and persistence belong to the app.
- **[dependencies]** The development workspace references local Portal Layout 0.0.1 (archive SHA-256 prefix f4add31ff6cd) and Stop Motion UI 0.6.0 (06d3d42e6041). Restore both under `ignore/packages/` per [local packages](../local-packages.md) on a fresh checkout. This worktree reused installed UI dependencies by junction. No external restore. Navigation needs the optional Portal Layout peer.
- **[finding]** On the initial resize the toolbar could measure before the sidebar folded and send input focus to More. Resolve the sidebar during resize and restore the displaced control when it fits. End-aligned scroll overflow could strand controls before the scroll origin in RTL. Safe alignment makes both ends reachable.
- **[verification]** All 358 Vitest cases passed, including six fit boundaries. All nine Chromium navigation tests passed against the shared worktree preview. They cover 320 and 390 touch, landscape, history, keyboard sizing, active path, broken images, RTL overflow, movement of the same input, vertical actions and stable membership after a layout frame in both directions. Run `node node_modules/@playwright/test/cli.js test e2e/navigation.spec.ts --project=chromium` with `UI_PREVIEW_URL` set to the shared preview origin. Finish browser checks before rebuilding the package because the host restarts on package output.
- **[verification]** Production library build passed. A local esbuild consumer bundled ButtonComponent with resolution of Portal Layout forbidden and bundled UiSidebar with Portal Layout included. This checks the built entry points in dist, without publishing.
- **[review]** Rehearsed silently and recorded the same responsive journey with local Kokoro narration. Local only, regenerate with `node demos/navigation.mjs --narrate` using the same preview origin. Reviewed the contact sheet and continuous input report. The MP4 under `artifacts/videos/navigation/` is 35.53 seconds with AAC audio.
- **[remaining]** Await visual approval. The preview switches container widths in place. It does not open a second pane. Two concurrent sidebars sharing a minimum workspace, automatic inline-to-drill based on label fit, focus tooltips on rails, slow fonts, zoom, route cancellation, browser engines beyond Chromium and first-paint pixel stability still need coverage. More is for actions. Long navigation trees scroll. Only the navigation browser suite ran.
