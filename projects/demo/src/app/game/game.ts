import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  type FlightLevelStyle,
  UiGameAction,
  UiGameLevel,
  UiGameSurface,
  UiGameSwitch,
  UiGamePanel,
} from '@daxur-studios/ui';
import { stars } from './sky';
import { Orbit } from './orbit';

/** Both previews edit the same draft. Only Apply writes the demo mix to this browser. */
const DEFAULT_MIX = {
  master: 82,
  music: 56,
  effects: 74,
  dialogue: 92,
  spatial: true,
  mute: false,
};
/** Keep this example's saved mix separate from actual games and theme preferences. */
const MIX_KEY = 'daxur.ui.demo.mix.v1';

function savedMix() {
  try {
    const mix = JSON.parse(localStorage.getItem(MIX_KEY) ?? 'null');
    if (
      mix &&
      Object.entries(DEFAULT_MIX).every(([k, v]) =>
        typeof v === 'boolean'
          ? typeof mix[k] === 'boolean'
          : Number.isInteger(mix[k]) && mix[k] >= 0 && mix[k] <= 100,
      )
    ) {
      return Object.fromEntries(
        Object.keys(DEFAULT_MIX).map((k) => [k, mix[k]]),
      ) as typeof DEFAULT_MIX;
    }
  } catch {
    /* Storage can be unavailable in an embedded preview. */
  }
  return DEFAULT_MIX;
}

/** Two routable art directions sharing one form so a comparison preserves edits. */
@Component({
  selector: 'demo-game',
  templateUrl: './game.html',
  styleUrl: './game.scss',
  imports: [
    Orbit,
    RouterLink,
    ReactiveFormsModule,
    UiGameAction,
    UiGameSwitch,
    UiGameLevel,
    UiGameSurface,
    UiGamePanel,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GamePage {
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  /** Share a fixed silhouette for review without adding controls to the game layout. */
  readonly flightStyle = computed<FlightLevelStyle>(() => {
    const style = this.query().get('level');
    return style === 'wave' || style === 'glide' || style === 'fold' ? style : 'adaptive';
  });
  readonly skin = computed(() => (this.params().get('skin') === 'flight' ? 'flight' : 'sigil'));
  readonly mode = signal<'light' | 'dark'>('dark');
  readonly seed = signal(7);
  readonly form = inject(FormBuilder).nonNullable.group(savedMix());
  readonly message = signal('');
  readonly levels = [
    ['master', 'Master volume'],
    ['music', 'Music'],
    ['effects', 'Sound effects'],
    ['dialogue', 'Dialogue'],
  ] as const;
  private readonly sky = viewChild.required<ElementRef<HTMLCanvasElement>>('sky');

  constructor() {
    this.syncMute();
    this.form.controls.mute.valueChanges.subscribe(() => this.syncMute());
    this.form.valueChanges.subscribe(() => this.message.set('Unsaved changes'));
    afterRenderEffect(() => {
      stars(this.sky().nativeElement);
    });
  }
  private syncMute() {
    for (const [key] of this.levels) {
      const control = this.form.controls[key];
      if (this.form.controls.mute.value) control.disable({ emitEvent: false });
      else control.enable({ emitEvent: false });
    }
  }
  shuffle() {
    this.seed.update((n) => n + 1);
  }
  changeMode() {
    this.mode.update((value) => (value === 'light' ? 'dark' : 'light'));
  }
  reset() {
    this.form.reset(DEFAULT_MIX);
    this.message.set('Defaults restored · Apply to save');
  }
  apply() {
    try {
      localStorage.setItem(MIX_KEY, JSON.stringify(this.form.getRawValue()));
      this.form.markAsPristine();
      this.message.set('Saved on this device');
    } catch {
      this.message.set('Could not save on this device');
    }
  }
}
