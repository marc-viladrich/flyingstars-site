#!/usr/bin/env node
// Abgleich der Motiv-Registry (src/content/motifs-registry.json) mit den technischen Buildern.
//
//   node scripts/sync-motifs-registry.mjs           schreibt die Registry
//   node scripts/sync-motifs-registry.mjs --check   prüft nur (Exit 1, wenn sich etwas ändern würde)
//
// Was das Skript tut:
// - Jede Motiv-ID mit Builder (show-configurator.js: eigene Builder, echte Logos, catalog-motifs.json) bekommt einen
//   Eintrag. Neue Motive (z. B. von Agenten angelegt) starten freigegeben, mit der technischen Mindestzahl, ohne Referenz.
// - `technical` (Art, Stufe, Mindestzahl je Fassung, Name, Vorschaubild) wird bei jedem Lauf neu berechnet; der Editor
//   zeigt diese Felder nur an.
// - Redaktionelle Felder (`enabled`, `name`, `caption`, `minDrones`, `referenceSlug`) bleiben unangetastet. Einzige
//   Ausnahme: Liegt `minDrones` nach einer technischen Änderung unter der neuen Untergrenze, wird es auf sie angehoben
//   (sonst wäre die Datei ungültig); das Skript nennt jeden solchen Fall.
// - Einträge ohne Builder (Motiv im Code entfernt) werden gemeldet und nicht gelöscht; Exit 1.
// Der Editor schreibt nie die agentengenerierten Dateien (catalog-motifs.json, Punktwolken, Showcase-Logos, Vorschauen).
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {fileURLToPath, pathToFileURL} from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'src/content/motifs-registry.json');
const PLAYLISTS = path.join(ROOT, 'src/content/configurator-playlists.json');
const PKGS = ['SPARK', 'HORIZON', 'ODYSSEY'];

/** Technische Kennwerte einer Motiv-ID, über alle Anlässe, in denen sie spielt (sonst im ersten Anlass). */
export async function technicalOf(ids, {playlists}) {
  const {projectOccasions} = await import('../src/content/show-configurator.js');
  const out = new Map();
  for (const id of ids) {
    const homes = playlists.playlists.filter((p) => p.items.some((i) => i.motifId === id));
    const occasions = homes.length ? homes : [playlists.playlists[0]];
    const built = occasions.flatMap((p) => projectOccasions('de', {
      registry: {motifs: [{id, enabled: true, minDrones: null, referenceSlug: null}]},
      playlists: {playlists: [{id: p.id, formOccasion: p.formOccasion, items: [{motifId: id, enabled: true}]}]},
    })[0].motifs);
    // Katalogmotive ohne 3D-Fassung, die erst über SPARK beginnen, spielen nirgends (byStufe): kein Registry-Eintrag.
    if (!built.length) { out.set(id, null); continue; }
    const m = built[0];
    const tiers = {};
    for (const pkg of PKGS) {
      const values = built.flatMap((x) => (x.tiers[pkg] ? [x.tiers[pkg].minDrones ?? 0] : []));
      if (values.length) tiers[pkg] = Math.min(...values);
    }
    const kind = m.realLogo ? 'showlogo'
      : Object.values(m.tiers).every((x) => x.build.startsWith('showclip:')) ? 'showclip'
        : 'flat' in m && m.catalog ? 'catalog' : 'procedural';
    out.set(id, {
      kind,
      stufe: m.stufe ?? (m.flat ? '2D' : null),
      label: m.label,
      minPointsFloor: Math.min(...Object.values(tiers)),
      tiers,
      preview: `/media/motive-previews/${id}.svg`,
    });
  }
  return out;
}

/** Neue Registry aus alter Registry + technischen Kennwerten; redaktionelle Felder bleiben. */
export function mergeRegistry(previous, technical) {
  const notes = [], orphans = [];
  const before = new Map((previous?.motifs ?? []).map((m) => [m.id, m]));
  for (const id of before.keys()) if (!technical.get(id)) orphans.push(id);
  for (const [id, tech] of technical) if (!tech) notes.push(`nicht spielbar, ohne Eintrag: ${id}`);
  const motifs = [...technical.keys()].filter((id) => technical.get(id)).sort().map((id) => {
    const tech = technical.get(id), old = before.get(id);
    if (!old) {
      notes.push(`neu: ${id} (${tech.kind}, ab ${tech.minPointsFloor})`);
      return {id, enabled: true, minDrones: tech.minPointsFloor, referenceSlug: null, technical: tech};
    }
    const entry = {id, enabled: old.enabled};
    if (old.name) entry.name = old.name;
    if (old.caption) entry.caption = old.caption;
    entry.minDrones = old.minDrones ?? tech.minPointsFloor;
    if (entry.minDrones < tech.minPointsFloor) {
      notes.push(`${id}: Mindestzahl ${entry.minDrones} unter technischer Untergrenze, auf ${tech.minPointsFloor} angehoben`);
      entry.minDrones = tech.minPointsFloor;
    }
    entry.referenceSlug = old.referenceSlug ?? null;
    entry.technical = tech;
    return entry;
  });
  return {registry: {motifs}, notes, orphans};
}

const serialize = (value) => JSON.stringify(value, null, 2) + '\n';

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const check = process.argv.includes('--check');
  const playlists = JSON.parse(readFileSync(PLAYLISTS, 'utf8'));
  const previous = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {motifs: []};
  const {builderMotifIds} = await import('../src/content/show-configurator.js');
  const technical = await technicalOf(builderMotifIds(), {playlists});
  const {registry, notes, orphans} = mergeRegistry(previous, technical);
  for (const note of notes) console.log(note);
  if (orphans.length) {
    console.error(`Einträge ohne Builder (im Code entfernt?): ${orphans.join(', ')}`);
    process.exitCode = 1;
  }
  const text = serialize(registry), changed = !existsSync(FILE) || readFileSync(FILE, 'utf8') !== text;
  if (check) {
    if (changed) { console.error('motifs-registry.json ist nicht abgeglichen: node scripts/sync-motifs-registry.mjs'); process.exitCode = 1; }
    else console.log(`motifs-registry.json abgeglichen (${registry.motifs.length} Motive)`);
  } else if (!orphans.length) {
    if (changed) writeFileSync(FILE, text);
    console.log(`${changed ? 'geschrieben' : 'unverändert'}: ${registry.motifs.length} Motive`);
  }
}
