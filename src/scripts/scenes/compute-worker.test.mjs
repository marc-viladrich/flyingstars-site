import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { bodyBuilder } from './catalog-3d/load.js';
import { unpackBody } from './catalog-body.js';
import { lightRank } from '../show-motion.js';
import { memoize } from './load-once.js';

const entry = new URL('./compute-worker.js', import.meta.url);

function startWorker(t) {
  const script = `
    import { parentPort, workerData } from 'node:worker_threads';
    globalThis.self = { postMessage: (value, transfer) => parentPort.postMessage(value, transfer) };
    await import(workerData);
    parentPort.on('message', data => self.onmessage({ data }));
  `;
  const worker = new Worker(new URL('data:text/javascript,' + encodeURIComponent(script)), { workerData: entry.href });
  t.after(() => worker.terminate());
  let id = 0;
  return (task, ...args) => new Promise((resolve, reject) => {
    const handleError = (error) => { worker.off('message', handleMessage); reject(error); };
    const handleMessage = (data) => {
      worker.off('error', handleError);
      if (data.error !== undefined) reject(new Error(data.error));
      else resolve(data.value);
    };
    worker.once('message', handleMessage);
    worker.once('error', handleError);
    worker.postMessage({ id: ++id, task, args });
  });
}

test('die im Worker gebaute Katalogform behält Position, Licht, Farbe und Bildausschnitt', async (t) => {
  const compute = startWorker(t);
  const builder = await bodyBuilder('sektflasche')(), n = 300, tier = '3D+';
  const prepared = await compute('bodyGeometry', 'sektflasche', n, tier);
  assert.ok(prepared.fit instanceof Float64Array);
  const geometry = unpackBody(prepared);
  const local = builder(n, tier), worker = builder.plan(n, tier).animate(geometry.shape);
  assert.deepEqual(worker.pts, local.pts);

  function poses(body, time) {
    return body.pts.map((p, j) => {
      const o = [...p.slice(0, 3), 1];
      body.live(p, j, time, o);
      return o;
    });
  }

  assert.deepEqual(geometry.pts, poses(local, 0).map((o, j) => [...o.slice(0, 3), ...local.pts[j].slice(3)]));
  assert.deepEqual(geometry.fit, [0, 2, 4, 6, 8, 10].flatMap((t) => poses(local, t).map((o) => o.slice(0, 3))));
  assert.deepEqual(geometry.order, lightRank(geometry.pts));
  for (const time of [0, 0.9, 2.5, 6.3, 10]) {
    assert.deepEqual(poses(worker, time), poses(local, time));
  }
});

test('der Worker überträgt den unveränderten Countdown-Plan auch bei erneuter Anfrage', async (t) => {
  const { countdownPlan } = await import('./gross/countdown.js');
  const compute = startWorker(t), expected = countdownPlan(300, true);
  assert.deepEqual(await compute('countdownPlan', 300, true), expected);
  assert.deepEqual(await compute('countdownPlan', 300, true), expected);
});

test('Spalier und Pralinen: das Modell aus dem Worker gibt dieselbe Show wie das lokal gerechnete', async (t) => {
  // 09.12.2026: das Modell rechnet der Worker (Drohnenregler ruckelte bis 80 ms bei 6× Drossel); dieselben Bilder wie vorher
  await import('../../../scripts/show-node-env.mjs');
  const compute = startWorker(t);
  const pose = (b, time) => b.pts.map((p, j) => { const o = [...p.slice(0, 3), 1]; b.live?.(p, j, time, o); return o; });
  // Pralinen spielen erst ab 400 Drohnen (darunter findet model() keine Aufteilung)
  for (const [file, task, names, counts] of [['spalier', 'spalierModel', ['spalier3d', 'spalierStory'], [300, 1000]], ['pralinen', 'pralinenModel', ['pralinen3d', 'pralinenStory'], [400, 1000]]]) {
    const mod = await import(`./gross/${file}.js`);
    for (const n of counts) {
      assert.deepEqual(await compute(task, n), mod.model(n), `${task} ${n}`);
      for (const name of names) {
        const remote = await mod.builders[name](n, 'x', {}, compute), local = await mod.builders[name](n, 'x', {});
        assert.equal(remote.beats.length, local.beats.length);
        remote.beats.forEach((b, k) => {
          assert.deepEqual(b.pts, local.beats[k].pts, `${name} ${n} Bild ${k}`);
          for (const time of [0, 1.3, 4.1, 9]) assert.deepEqual(pose(b, time), pose(local.beats[k], time), `${name} ${n} Bild ${k} t=${time}`);
        });
      }
    }
  }
});

test('der Geometrie-Cache teilt laufende Aufträge und erlaubt nach Fehlern einen neuen Versuch', async () => {
  let calls = 0;
  const load = memoize(async (value) => {
    if (++calls === 1) throw new Error('erster Versuch');
    return value;
  }, 2);
  const first = load('a', 1);
  assert.equal(first, load('a', 1));
  await assert.rejects(first, /erster Versuch/);
  assert.equal(await load('a', 1), 1);
  assert.equal(await load('a', 2), 1);
  assert.equal(calls, 2);
  await load('b', 2);
  await load('c', 3);
  assert.equal(await load('a', 4), 4);
});
