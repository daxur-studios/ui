import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { guidedRecipe } from './walkthrough-steps.mjs';

// Use the same public package for guided steps, capture and later rendering.
const prepared = JSON.parse(readFileSync(process.env.UI_DEMO_PREPARED, 'utf8'));
const { defineVideo } = await import(pathToFileURL(join(prepared.recorder, 'lib/index.mjs')).href);
export default defineVideo(guidedRecipe(prepared));
