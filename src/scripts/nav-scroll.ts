// The previous accepted position is retained for movements below the 8px threshold.
export function navScrollStep(lastY: number, y: number, live: boolean, busy: boolean) {
  if (y < 80 || busy) return { lastY: y, away: false, extendGesture: false };
  if (!live) return { lastY: y, away: undefined, extendGesture: false };
  const dy = y - lastY;
  if (Math.abs(dy) < 8) return { lastY, away: undefined, extendGesture: true };
  return { lastY: y, away: dy > 0, extendGesture: true };
}

export function clampScrollY(y: number, maxY: number) {
  // Safari reports overscroll during the rubber-band effect.
  return Math.min(Math.max(0, y), maxY);
}
