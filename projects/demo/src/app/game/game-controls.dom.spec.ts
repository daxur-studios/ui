import { Component, provideZonelessChangeDetection, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { UiGameSurface, UiGameSwitch, UiGameLevel } from '@daxur-studios/ui';
import { describe, it, expect } from 'vitest';

/** Exercise the public controls independent of the demo and its storage. */
@Component({
  imports: [ReactiveFormsModule, UiGameLevel, UiGameSwitch, UiGameSurface],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './test-controls.html',
})
class TestControls {
  readonly level = new FormControl(42);
  readonly spatial = new FormControl(false);
}

function mount() {
  TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  const fixture = TestBed.createComponent(TestControls);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    ...fixture.componentInstance,
    input: host.querySelector('input')!,
    toggle: host.querySelector('button')!,
  };
}

describe('Game control form bridge', () => {
  it('does not echo programmatic writes and maps a nullable reset to zero and off', () => {
    const { fixture, level, spatial, input, toggle } = mount();
    const levels: (number | null)[] = [];
    const switches: (boolean | null)[] = [];
    level.valueChanges.subscribe((v) => levels.push(v));
    spatial.valueChanges.subscribe((v) => switches.push(v));
    level.setValue(72);
    spatial.setValue(true);
    fixture.detectChanges();
    expect(input.value).toBe('72');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    level.reset();
    spatial.reset();
    fixture.detectChanges();
    expect(input.value).toBe('0');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(levels).toEqual([72, null]);
    expect(switches).toEqual([true, null]);
    expect(level.pristine && spatial.pristine).toBe(true);
  });

  it('propagates each user edit once and marks touched only on blur', () => {
    const { level, spatial, input, toggle } = mount();
    const levels: (number | null)[] = [];
    level.valueChanges.subscribe((v) => levels.push(v));
    input.value = '81';
    input.dispatchEvent(new Event('input'));
    toggle.click();
    expect(levels).toEqual([81]);
    expect(spatial.value).toBe(true);
    expect(spatial.dirty && level.dirty).toBe(true);
    expect(spatial.touched || level.touched).toBe(false);
    input.dispatchEvent(new FocusEvent('blur'));
    toggle.dispatchEvent(new FocusEvent('blur'));
    expect(spatial.touched && level.touched).toBe(true);
  });

  it('guards disabled controls even if the browser receives synthetic input', () => {
    const { fixture, level, spatial, input, toggle } = mount();
    level.disable();
    spatial.disable();
    fixture.detectChanges();
    expect(input.disabled && toggle.disabled).toBe(true);
    input.value = '15';
    input.dispatchEvent(new Event('input'));
    toggle.dispatchEvent(new Event('click'));
    expect(level.value).toBe(42);
    expect(spatial.value).toBe(false);
  });

  it('keeps the displayed number, accessible name and handle within range', () => {
    const { fixture, level, input } = mount();
    for (const [written, displayed] of [
      [-5, 0],
      [12.6, 13],
      [200, 100],
      [NaN, 0],
    ]) {
      level.setValue(written);
      fixture.detectChanges();
      expect(input.valueAsNumber).toBe(displayed);
      expect(input.getAttribute('aria-valuetext')).toBe(displayed + '%');
      expect(input.parentElement!.style.getPropertyValue('--ui-level')).toBe(displayed + '%');
    }
  });
});
