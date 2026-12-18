import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pressMediumSchema } from '../schemas/press-medium.mjs';

// Neue Pressemedien aus dem Editor ohne zusätzliche Imports erfassen.
export function loadPressMedia(dir = fileURLToPath(new URL('./press', import.meta.url))) {
  return Object.fromEntries(readdirSync(dir).filter(file => file.endsWith('.json')).sort().map(file => {
    const raw = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    return /** @type {const} */ ([file.slice(0, -5), pressMediumSchema.parse(raw)]);
  }));
}

export const PRESS_MEDIA = loadPressMedia();
