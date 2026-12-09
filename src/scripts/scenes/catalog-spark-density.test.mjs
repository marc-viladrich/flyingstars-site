import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { OCCASIONS, STAGES, playable } from '../../content/show-configurator.js';
import { CATALOG, catalogScene } from './catalog.js';
import { SPARK_LINE_SPACING } from './catalog-resample.js';

function spacing(beat, time) {
  const lit = beat.pts.flatMap((p, j) => {
    const pose = [...p.slice(0, 3), 1];
    beat.live(p, j, time, pose);
    return pose[3] > 0.02 ? [pose] : [];
  });
  assert.ok(lit.length > 1, 'Die Formation leuchtet');
  const span = Math.max(...[0, 1].map((k) =>
    Math.max(...beat.fitPts.map((p) => p[k])) - Math.min(...beat.fitPts.map((p) => p[k]))
  ));
  const nearest = lit.map(([x, y], i) => Math.min(...lit.map(([a, b], j) =>
    j === i ? Infinity : Math.hypot(x - a, y - b)
  )) / span).sort((a, b) => a - b);
  return [nearest[Math.floor(nearest.length * 0.1)], nearest[Math.floor(nearest.length * 0.5)]];
}

test('SPARK: bei allen spielbaren 2D-Katalogmotiven bleiben die Lichtpunkte mit mehr Drohnen getrennt', async () => {
  const cached = new Map(), failures = [];
  for (const { id, motifs } of OCCASIONS) for (const motif of motifs) {
    const key = motif.catalog;
    if (!key || CATALOG[key].dimension === '3D') continue;
    // Ausnahme auf Marcs Wunsch (Runde 6, 03.12.2026): der Handschlag trägt in 2D alle Drohnen wie am 20.11. (FULL_SPARK in catalog.js)
    if (key === 'handschlag') continue;
    let previous;
    for (const n of STAGES.SPARK.filter((count) => playable(motif, 'SPARK', count))) {
      const cacheKey = `${key}|${n}`;
      if (!cached.has(cacheKey)) {
        const { beats: [beat] } = await catalogScene(key, 'SPARK', n, '');
        assert.equal(beat.pts.length, n, `${key}@${n}: Flotte inklusive Reserve`);
        cached.set(cacheKey, [0, 4.4].flatMap((t) => spacing(beat, t)));
      }
      const current = cached.get(cacheKey);
      if (previous) current.forEach((gap, i) => {
        // Kurze Abstände an einzelnen Knoten sind zulässig. Die unteren 10 % und der Median
        // sollen beim Verdichten wenigstens ihren Zielwert halten. Dichte Ausgangszeichnungen
        // dürfen ihre vorhandenen Abstände behalten.
        const target = Math.min(previous[i], SPARK_LINE_SPACING * (i % 2 === 0 ? 0.6 : 0.7));
        if (gap + 1e-8 < target) failures.push(`${id}/${key}@${n} [${i}]: ${gap.toFixed(4)} < ${target.toFixed(4)}`);
      });
      previous = current;
    }
  }
  assert.ok(cached.size > 0, 'Der Katalog wurde durchlaufen');
  assert.deepEqual(failures, []);
});
