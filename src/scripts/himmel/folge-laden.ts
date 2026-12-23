// Lädt die Show-Folge (folge.js) mit dem Szenenlader des Konfigurators. Eine Quelle für die Startseite (#warum-drohnen,
// HimmelFolge.astro) und das Himmelsfenster des Anfrageformulars bei 3D+ (Formular Runde 7, schwarm.ts). Alles hier wird
// erst beim ersten Aufruf nachgeladen; ohne Aufruf kostet die Seite nichts.
import type { FolgeLoader } from './schwarm';
import { withTexts } from '../../i18n/ui-parts.mjs';

async function buildShow({ build, pkg, n, whole }: { build: string; pkg: string; n: number; whole?: boolean }) {
  const [{ buildSequence }, { SHOW_PACKAGES }] = await Promise.all([
    withTexts('ui:szenen', () => import('../show-scenes.js')), import('../../content/show-packages'),
  ]);
  const version = { build, caption: '', minDrones: 0, ...(whole ? { whole: true } : {}) };
  const seq = await buildSequence([{ id: 'm', label: '', tiers: { [pkg]: version } }], pkg, n, SHOW_PACKAGES[pkg as keyof typeof SHOW_PACKAGES].color, '');
  return seq.beats;
}

export const loadFolge: FolgeLoader = async (canvas, burst, variant = 'himmel', order) => {
  const { createFolge } = await import('./folge.js');
  return createFolge(canvas, { burst, buildShow, variant, order }) as unknown as Awaited<ReturnType<FolgeLoader>>;
};
