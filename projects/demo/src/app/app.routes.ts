import { Routes } from '@angular/router';
import { HomePage } from './home/home-page';

export const routes: Routes = [
  { path: 'navigation', loadComponent: () => import('./navigation/page').then(m => m.NavigationPage) },
  { path: '', component: HomePage },
  { path: 'table', loadComponent: () => import('./table/table-page').then((m) => m.TablePage) },
  {
    path: 'gantt/private',
    title: 'Forward planning · Airside',
    loadComponent: () => import('./gantt/private-page').then((m) => m.PrivatePage),
  },
  { path: 'gantt', loadComponent: () => import('./gantt/gantt-page').then((m) => m.GanttPage) },
  { path: 'game/:skin', loadComponent: () => import('./game/game').then((m) => m.GamePage) },
  {
    path: 'spikes/slider-svg-spike',
    loadComponent: () =>
      import('./spikes/slider-svg-spike/slider-svg-spike.component').then(
        (m) => m.SliderSvgSpikeComponent,
      ),
  },
  {
    path: 'spikes/slider-segmented-hud-spike',
    loadComponent: () =>
      import('./spikes/slider-segmented-hud-spike/slider-segmented-hud-spike.component').then(
        (m) => m.SliderSegmentedHudSpikeComponent,
      ),
  },
  {
    path: 'spikes/slider-reticle-rail-spike',
    loadComponent: () =>
      import('./spikes/slider-reticle-rail-spike/slider-reticle-rail-spike.component').then(
        (m) => m.SliderReticleRailSpikeComponent,
      ),
  },
  {
    path: 'spikes/slider-notch-rail-spike',
    loadComponent: () =>
      import('./spikes/slider-notch-rail-spike/slider-notch-rail-spike.component').then(
        (m) => m.SliderNotchRailSpikeComponent,
      ),
  },
  {
    path: 'spikes/button-chamfer-hud-spike',
    loadComponent: () =>
      import('./spikes/button-chamfer-hud-spike/button-chamfer-hud-spike.component').then(
        (m) => m.ButtonChamferHudSpikeComponent,
      ),
  },
  {
    path: 'spikes/button-bracket-reticle-spike',
    loadComponent: () =>
      import('./spikes/button-bracket-reticle-spike/button-bracket-reticle-spike.component').then(
        (m) => m.ButtonBracketReticleSpikeComponent,
      ),
  },
  {
    path: 'spikes/button-trace-pill-spike',
    loadComponent: () =>
      import('./spikes/button-trace-pill-spike/button-trace-pill-spike.component').then(
        (m) => m.ButtonTracePillSpikeComponent,
      ),
  },
  {
    path: 'spikes/cybersigil-shape-lab-spike',
    loadComponent: () =>
      import('./spikes/cybersigil-shape-lab-spike/cybersigil-shape-lab-spike.component').then(
        (m) => m.CybersigilShapeLabSpikeComponent,
      ),
  },
  {
    path: 'spikes/cybersigil-blade-lab-spike',
    loadComponent: () =>
      import('./spikes/cybersigil-blade-lab-spike/cybersigil-blade-lab-spike.component').then(
        (m) => m.CybersigilBladeLabSpikeComponent,
      ),
  },
  {
    path: 'spikes/cybersigil-chrome-kit-spike',
    loadComponent: () =>
      import('./spikes/cybersigil-chrome-kit-spike/cybersigil-chrome-kit-spike.component').then(
        (m) => m.CybersigilChromeKitSpikeComponent,
      ),
  },
  {
    path: 'fixtures/pipeline',
    loadComponent: () =>
      import('./fixtures/pipeline/pipeline-fixture.component').then(
        (m) => m.PipelineFixtureComponent,
      ),
  },
  {
    path: 'fixtures/sigil-review',
    loadComponent: () =>
      import('./fixtures/sigil-review/sigil-review-fixture.component').then(
        (m) => m.SigilReviewFixtureComponent,
      ),
  },
  {
    path: 'fixtures/blank',
    loadComponent: () =>
      import('./fixtures/blank/blank-fixture.component').then((m) => m.BlankFixtureComponent),
  },
  {
    path: 'dock-panel',
    title: 'Dockable Panel',
    loadComponent: () => import('./dock-panel/dock-panel-page').then((m) => m.DockPanelPage),
  },
  {
    path: 'catalog',
    loadComponent: () => import('./catalog/catalog-page').then((m) => m.CatalogPage),
  },
  { path: '**', redirectTo: '' },
];
