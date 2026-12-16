import { readFileSync } from 'node:fs';
import { unpackClip } from '../../../scripts/show-data.js';
import { clipBeat } from '../../../scripts/scenes/showclip.js';
import { pitch, roll, yaw } from '../../../scripts/show-motion.js';
import { previewLight } from '../../../scripts/show-field.js';
import { lift } from '../../../scripts/show-tempo.js';

// 300er-Logo des Startseiten-Teasers (HOME_REEL.logo). Bei 5 s steht der Schriftzug
// vollständig. Nur diese Frontansicht ausliefern, ohne Clip, Decoder oder Kameraschwenk.
export function GET() {
  const clip = unpackClip(readFileSync('public/media/szenen/showclips/fs-logo.fsb'));
  const beat = clipBeat(clip, clip.K);
  const lit = [];
  for (const [j, point] of beat.pts.entries()) {
    const pose: number[] = [];
    beat.live(point, j, 5, pose);
    if (!pose[3]) continue; // dunkle Reserven
    // Schon die Showspur liegt schräg im Raum. Die Schriftebene zur Kamera drehen
    // und die Grundlinie waagerecht ausrichten (feste Winkel dieser Pose in Radiant).
    yaw(pose, -0.235);
    pitch(pose, -0.11);
    roll(pose, -0.078);
    lit.push(pose);
  }
  const xs = lit.map(p => p[0]), ys = lit.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const dots = lit.map(([x, y, , alpha, r, g, b]) => [
    +(x - cx).toFixed(3), +(y - cy).toFixed(3), Math.round(r), Math.round(g), Math.round(b),
    +previewLight(lift(alpha), r, g, b, true).toFixed(2),
  ]);
  return Response.json({ drones: clip.K, dots });
}
