// Jitter guard for long reference show sequences ("Alle Motive im Zeitraffer").
// Run: taskpolicy -b /opt/homebrew/bin/node --test src/scripts/show-sequence-jitter.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { decodeFsb } from './show-data-fsb.js';
import { createTrackSampler, unpackClip } from './show-data.js';
import { paceSegments } from './show-sequence-pace.mjs';
import { PACE_CAPS, advancePacedStep, createFrameStep, pacedRate } from './show-sequence-time.mjs';

const ROOT = new URL('../../public/media/projekte/', import.meta.url);
const SLUGS = readdirSync(ROOT)
  .filter((slug) => existsSync(new URL(`${slug}/showfolge.json`, ROOT)))
  .sort();

function rawFrameZero(raw) {
  const { tracks: K, q, pq, pos0, aff, pRx0, pRy0 } = raw;
  const invQ = 1 / q, scaleP = pq * invQ;
  const m00 = aff[0] * 1e-4, m01 = aff[1] * 1e-4;
  const m10 = aff[2] * 1e-4, m11 = aff[3] * 1e-4;
  const t0 = aff[4] * invQ, t1 = aff[5] * invQ;
  const out = new Float32Array(2 * K);
  for (let k = 0; k < K; k++) {
    const bx = pos0[2 * k] * invQ, by = pos0[2 * k + 1] * invQ;
    out[2 * k] = pRx0[k] * scaleP + bx * m00 + by * m10 + t0;
    out[2 * k + 1] = pRy0[k] * scaleP + bx * m01 + by * m11 + t1;
  }
  return out;
}

test('pAff dequantization removes coherent track staircase jitter across all 12 shows without moving endpoints or slowing motion', () => {
  let pAffCount = 0;
  let allReversals = 0, allSteps = 0;
  let statiaStandD2 = 0, statiaStandN = 0;

  for (const slug of SLUGS) {
    const index = JSON.parse(readFileSync(new URL(`${slug}/showfolge.json`, ROOT), 'utf8'));
    const visible = index.scenes.filter((s) => !s.storyOnly);
    let prevClip = null, prevScene = null;
    for (const scene of visible) {
      const raw = decodeFsb(readFileSync(new URL(`${slug}/showfolge/${scene.id}.fsb`, ROOT)));
      const clip = raw.pAff || (prevScene && Math.abs((scene.from ?? NaN) - (prevScene.to ?? NaN)) < 0.05)
        ? unpackClip(raw)
        : null;
      if (clip && prevClip && prevScene && Math.abs((scene.from ?? NaN) - (prevScene.to ?? NaN)) < 0.05) {
        const lastOff = (prevClip.FP - 1) * 3 * prevClip.K;
        let worstSeam = 0;
        for (let k = 0; k < clip.K; k += 11) {
          const d = Math.hypot(clip.pos[3 * k] - prevClip.pos[lastOff + 3 * k], clip.pos[3 * k + 1] - prevClip.pos[lastOff + 3 * k + 1]);
          if (d > worstSeam) worstSeam = d;
        }
        assert.ok(worstSeam < 0.005, `${slug} seam ${prevScene.id}->${scene.id} drifted: ${worstSeam.toFixed(5)}`);
      }
      prevClip = clip; prevScene = scene;
      if (!raw.pAff) continue;
      pAffCount++;
      const S = 3 * clip.K;

      // Exact frame-0 preservation against raw quantized affine.
      const first = rawFrameZero(raw);
      for (let k = 0; k < clip.K; k += 13) {
        assert.ok(Math.abs(clip.pos[3 * k] - first[2 * k]) < 1e-5, `${slug}/${scene.id} start x seam`);
        assert.ok(Math.abs(clip.pos[3 * k + 1] - first[2 * k + 1]) < 1e-5, `${slug}/${scene.id} start y seam`);
      }

      const segs = slug === 'statia-oranjestad' ? paceSegments(clip, scene.gaps ?? []) : null;
      const stride = Math.max(1, Math.floor(clip.K / 40));
      for (let f = 1; f < clip.FP - 1; f++) {
        const t = f / clip.posFps;
        const cf = Math.min(clip.FC - 1, Math.round(t * clip.colFps));
        const inStand = segs ? segs.some((g) => g.stand && t >= g.stand[0] && t <= g.stand[1]) : false;
        for (let j = 0; j < clip.K; j += stride) {
          if (!clip.col[cf * clip.K + j]) continue;
          const o0 = (f - 1) * S + 3 * j, o1 = f * S + 3 * j, o2 = (f + 1) * S + 3 * j;
          const dx1 = clip.pos[o1] - clip.pos[o0], dy1 = clip.pos[o1 + 1] - clip.pos[o0 + 1];
          const dx2 = clip.pos[o2] - clip.pos[o1], dy2 = clip.pos[o2 + 1] - clip.pos[o1 + 1];
          const d1 = Math.hypot(dx1, dy1), d2 = Math.hypot(dx2 - dx1, dy2 - dy1);
          if (d1 > 1e-4 && Math.hypot(dx2, dy2) > 1e-4) {
            allSteps++;
            if (dx1 * dx2 + dy1 * dy2 < 0) allReversals++;
          }
          if (inStand) { statiaStandD2 += d2; statiaStandN++; }
        }
      }
    }
  }

  assert.ok(pAffCount >= 40, `expected >= 40 pAff clips, checked ${pAffCount}`);
  const revRate = allReversals / Math.max(1, allSteps);
  const meanStatiaD2 = statiaStandD2 / Math.max(1, statiaStandN);
  assert.ok(revRate < 0.01, `pAff reversal rate too high: ${revRate.toFixed(4)}`);
  assert.ok(meanStatiaD2 < 0.00008, `Statia pAff stand 2nd-diff too high: ${meanStatiaD2.toFixed(6)}`);

  // Intended motion must not be slowed: Statia s11 sailing ship glides > 0.62 world units across its stand.
  const s11 = unpackClip(decodeFsb(readFileSync(new URL('statia-oranjestad/showfolge/s11.fsb', ROOT))));
  const f0 = Math.round(6.4 * s11.posFps), f1 = Math.round(82.8 * s11.posFps), S = 3 * s11.K;
  let dx = 0;
  for (let j = 0; j < s11.K; j++) dx += s11.pos[f1 * S + 3 * j] - s11.pos[f0 * S + 3 * j];
  assert.ok(Math.abs(dx / s11.K) > 0.62, `s11 net travel unexpectedly reduced: ${Math.abs(dx / s11.K).toFixed(4)}`);
});

test('Statia Day 60 fps long sequence playback has zero coherent formation reversals and no stand-entry hitches', () => {
  const index = JSON.parse(readFileSync(new URL('statia-oranjestad/showfolge.json', ROOT), 'utf8'));
  const scenes = index.scenes.filter((s) => !s.storyOnly);
  const dt = 1 / 60;
  const tmp = new Float32Array(7);
  let cohReversals = 0, cohSum = 0, cohN = 0, worstS06D2 = 0;

  for (const scene of scenes) {
    const clip = unpackClip(decodeFsb(readFileSync(new URL(`statia-oranjestad/showfolge/${scene.id}.fsb`, ROOT))));
    const segs = paceSegments(clip, scene.gaps ?? []);
    const caps = { ...PACE_CAPS, stand: scene.stand ?? index.stand ?? PACE_CAPS.stand };
    const inGap = (t) => (scene.gaps ?? []).some(([a, b]) => t >= a && t < b);
    const rateAt = (t) => pacedRate(t, (index.speed ?? 5) * (scene.speed ?? 1) * (inGap(t) ? (index.gapSpeed ?? 1) : 1), scene.holds ?? [], segs, 1, caps);
    const [lo, hi] = scene.box ?? clip.box;
    const scale = (scene.zoom ?? 1) * Math.min(1080 / Math.max(hi[0] - lo[0], 0.2), 621 / Math.max(hi[1] - lo[1], 0.2));
    const sample = createTrackSampler(clip, true);
    const stride = Math.max(1, Math.floor(clip.K / 80));

    let tau = 0, rate = rateAt(0);
    let prevPos = null, prevLit = null, prevVel = null;
    for (let step = 0; step < 600 && tau < clip.duration; step++) {
      const inDark = segs.some((g) => g.kind === 'dark' && tau >= g.a && tau < g.b);
      if (inDark) {
        prevPos = prevLit = prevVel = null;
      } else {
        const pos = new Float32Array(clip.K * 2), lit = new Uint8Array(clip.K);
        for (let j = 0; j < clip.K; j += stride) {
          const on = sample(tau, j, tmp, 1, false);
          pos[2 * j] = tmp[0] * scale; pos[2 * j + 1] = -tmp[1] * scale;
          if (on && tmp[6] > 0.2) lit[j] = 1;
        }
        if (prevPos) {
          const vel = new Float32Array(clip.K * 2);
          for (let j = 0; j < clip.K; j += stride) {
            vel[2 * j] = pos[2 * j] - prevPos[2 * j];
            vel[2 * j + 1] = pos[2 * j + 1] - prevPos[2 * j + 1];
          }
          if (prevVel) {
            let cnt = 0, mx = 0, my = 0, pmx = 0, pmy = 0, tot = 0;
            for (let j = 0; j < clip.K; j += stride) {
              if (!lit[j] || !prevLit[j]) continue;
              const vx = vel[2 * j], vy = vel[2 * j + 1], pvx = prevVel[2 * j], pvy = prevVel[2 * j + 1];
              mx += vx; my += vy; pmx += pvx; pmy += pvy;
              tot += Math.hypot(vx - pvx, vy - pvy);
              cnt++;
            }
            if (cnt >= 5) {
              mx /= cnt; my /= cnt; pmx /= cnt; pmy /= cnt; tot /= cnt;
              cohSum += Math.hypot(mx - pmx, my - pmy); cohN++;
              if (scene.id === 's06' && tot > worstS06D2) worstS06D2 = tot;
              if (Math.hypot(mx, my) > 0.12 && Math.hypot(pmx, pmy) > 0.12 && mx * pmx + my * pmy < 0) cohReversals++;
            }
          }
          prevVel = vel;
        }
        prevPos = pos; prevLit = lit;
      }
      ({ tau, rate } = advancePacedStep(segs, tau, dt, rate, rateAt, 0.12));
    }
  }

  assert.equal(cohReversals, 0, `expected 0 coherent reversals on Statia Day, got ${cohReversals}`);
  assert.ok(cohSum / Math.max(1, cohN) < 0.05, `mean coherent acceleration too high: ${(cohSum / cohN).toFixed(3)} px`);
  assert.ok(worstS06D2 < 0.5, `s06 stand-entry hitch should be gone, got ${worstS06D2.toFixed(2)} px`);
});

test('advancePacedStep eliminates stand-entry stalls while preserving exact stand duration', () => {
  // Fast-to-fast stand entry (like Statia s06): approach rate 20.4, stand [6.2, 40.4] -> stand rate 22.8.
  const segs = [{ a: 0, b: 4.4, kind: 'dark' }, { a: 4.4, b: 40.4, kind: 'still', stand: [6.2, 40.4] }];
  const rateAt = (t) => pacedRate(t, 4.25 * (t < 4.4 ? 2.5 : 1), [], segs, 1, PACE_CAPS);
  const dt = 1 / 60;
  let tau = 6.171, rate = 20.4;
  const step1 = advancePacedStep(segs, tau, dt, rate, rateAt, 0.12);
  const dtau1 = step1.tau - tau;
  assert.ok(dtau1 > 0.30 && dtau1 < 0.40, `expected smooth cross-boundary step ~0.35s, got ${dtau1.toFixed(4)}s`);

  // Full stand duration stays ~1.50 s real time.
  let t = 4.5, r = rateAt(4.5), inStand = 0;
  for (let i = 0; i < 400 && t < 40.4; i++) {
    const prev = t;
    ({ tau: t, rate: r } = advancePacedStep(segs, t, dt, r, rateAt, 0.12));
    if (prev >= 6.2 || t > 6.2) {
      const a = Math.max(prev, 6.2), b = Math.min(t, 40.4);
      if (b > a) inStand += dt * ((b - a) / Math.max(1e-9, t - prev));
    }
  }
  assert.ok(Math.abs(inStand - PACE_CAPS.stand) < 0.04, `stand duration ${inStand.toFixed(3)}s != ${PACE_CAPS.stand}s`);
});

test('createFrameStep keeps 1.0x pace on steady clocks, damps rAF jitter, and cushions single stalls', () => {
  // Steady 60 Hz & 120 Hz -> exact 1.000x speed.
  for (const periodMs of [1000 / 60, 1000 / 120]) {
    const clock = createFrameStep();
    assert.equal(clock.next(100), 0);
    let sum = 0;
    for (let i = 1; i <= 120; i++) {
      const dt = clock.next(100 + i * periodMs);
      assert.ok(Math.abs(dt - periodMs / 1000) < 1e-9, `steady ${periodMs}ms drifted: ${dt}`);
      sum += dt;
    }
    assert.ok(Math.abs(sum - (120 * periodMs) / 1000) < 1e-9);
  }

  // Alternating rAF timestamp jitter (12 ms / 21.33 ms, mean 16.67 ms): >5x jitter damping, steady-state pace exact.
  const jitter = createFrameStep();
  let now = 1000;
  jitter.next(now);
  let steadySum = 0, steadyStart = 0, maxOsc = 0;
  const expectedPeriod = 1 / 60;
  for (let i = 0; i < 120; i++) {
    if (i === 20) steadyStart = now;
    now += i % 2 === 0 ? 12 : 21.3333333333;
    const dt = jitter.next(now);
    if (i >= 20) {
      steadySum += dt;
      maxOsc = Math.max(maxOsc, Math.abs(dt - expectedPeriod));
    }
  }
  const steadyElapsed = (now - steadyStart) / 1000;
  assert.ok(maxOsc < 0.000025, `rAF jitter not damped enough: ±${(maxOsc * 1000).toFixed(2)} ms`);
  assert.ok(Math.abs(steadySum - steadyElapsed) < 0.003, `steady-state pace drifted: ${steadySum.toFixed(4)} vs ${steadyElapsed.toFixed(4)}`);

  // Single 50 ms stall at 60 Hz is cushioned (< 26 ms step) and caught up without slowdown.
  const stall = createFrameStep();
  now = 500;
  stall.next(now);
  for (let i = 0; i < 10; i++) { now += 1000 / 60; stall.next(now); }
  now += 50;
  const spikeDt = stall.next(now);
  assert.ok(spikeDt < 0.026, `50 ms stall not cushioned: ${(spikeDt * 1000).toFixed(1)} ms`);
  stall.reset();
  assert.equal(stall.next(9000), 0);
});

test('hero cuts and proposal effect wiring stay preserved in show-sequence.js', () => {
  const src = readFileSync(new URL('./show-sequence.js', import.meta.url), 'utf8');
  assert.ok(src.includes('createProposalEffect'), 'createProposalEffect missing in show-sequence.js');
  assert.ok(src.includes('const frameStep = reel ? null : createFrameStep();'), 'hero cuts must bypass frameStep');
  assert.ok(src.includes('if (reel) return stepReel(reelTime + dt * userK);'), 'stepReel hero path changed');
});
