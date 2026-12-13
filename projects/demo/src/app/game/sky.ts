import { createSigilRng } from '@daxur-studios/ui';

/** A repeatable noise lattice for highlands and the clouds between stars. */
const PERIOD = 256;
const rng = createSigilRng(81);
const lattice = Float32Array.from({ length: PERIOD * PERIOD }, () => rng.next());
const sample = (x: number, y: number) => lattice[(x & (PERIOD - 1)) + (y & (PERIOD - 1)) * PERIOD];
const blend = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t);
function noise(x: number, y: number) {
  const a = Math.floor(x),
    b = Math.floor(y);
  return blend(
    blend(sample(a, b), sample(a + 1, b), x - a),
    blend(sample(a, b + 1), sample(a + 1, b + 1), x - a),
    y - b,
  );
}

/** Rotating each octave hides the axes of the underlying lattice. */
function terrain(x: number, y: number) {
  let sum = 0,
    weight = 0.5;
  const octaves = 8;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y) * weight;
    weight *= 0.55;
    [x, y] = [1.6 * x + 1.23 * y, 1.6 * y - 1.23 * x];
  }
  return sum;
}

/** Procedural sunset on a sphere. Paint once at a fixed texture resolution, independent of window resizing. */
export function planet(canvas: HTMLCanvasElement) {
  const size = 800;
  canvas.height = canvas.width = size;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(size, size);
  for (let p = 0; p < size * size; p++) {
    const x = (((p % size) + 0.5) / size) * 2 - 1;
    const y = ((Math.floor(p / size) + 0.5) / size) * 2 - 1;
    const r = x * x + y * y;
    if (r >= 1) continue;
    const z = Math.sqrt(1 - r);
    const sun = -0.67 * x - 0.68 * y - 0.34 * z;
    const hill = terrain(6 * x + 3 * z + 2, 6 * y + z);
    const clouds = Math.max(0, hill - 0.48 + 0.09 * (noise(x * 160, y * 160) - 0.5));
    const rim = Math.exp(-z * 8);
    const light =
      Math.pow(Math.max(0, sun + 0.08), 2) * (54 + clouds * 720 + noise(x * 270, y * 270) * 30);
    const air = rim * Math.max(0.05, sun + 0.3) * 350;
    const shade = hill * 11 + Math.max(0, sun + 0.55) * clouds * 52;
    image.data.set(
      [
        3 + shade + light + air,
        9 + shade + light * 0.63 + air * 0.65,
        19 + shade + light * 0.39 + air * 0.36,
        255,
      ],
      4 * p,
    );
  }
  context.putImageData(image, 0, 0);
}

/** Star haze concentrates on the diagonals to keep the centre clear for text. */
export function stars(canvas: HTMLCanvasElement) {
  const width = 1600,
    height = 1000,
    count = 2700;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const rng = createSigilRng(118);
  const haze = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / height;
      const distance = Math.abs(u + v * 0.58 - 0.69);
      if (distance < 0.38) continue;
      const n = terrain(8 * u, 5 * v);
      const opacity = Math.pow(Math.max(0, n - 0.32), 3) * Math.min(1, (distance - 0.38) * 5);
      haze.data.set([87, 156, 255, opacity * 600], (x + y * width) * 4);
    }
  }
  context.putImageData(haze, 0, 0);
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, width),
      y = rng.range(0, height);
    const flare = i % 167 === 0;
    const radius = flare ? 2 : rng.range(0.25, 1.2);
    context.fillStyle = flare ? 'white' : 'aliceblue';
    context.globalAlpha = flare ? 1 : rng.range(0.2, 0.9);
    if (flare) {
      const glow = context.createRadialGradient(x, y, 0, x, y, 25);
      glow.addColorStop(0, 'lightskyblue');
      glow.addColorStop(0.3, 'rgb(84 168 246 / 0.22)');
      glow.addColorStop(1, 'rgb(84 168 246 / 0)');
      context.fillStyle = glow;
      context.fillRect(x - 25, y - 25, 50, 50);
      context.fillStyle = 'white';
      context.fillRect(x - 0.5, y - 7, 1, 14);
      context.fillRect(x - 6, y - 0.5, 12, 1);
    }
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}
