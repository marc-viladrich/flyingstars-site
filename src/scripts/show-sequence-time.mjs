/** Walk original time, giving each static hold its own duration at the default display speed. */
export function advanceSceneTime(time, elapsed, rate, holds, userSpeed) {
  for (const [from, to, seconds] of holds) {
    if (time >= to) continue;
    if (time < from) {
      const untilHold = (from - time) / rate;
      if (elapsed < untilHold) return time + elapsed * rate;
      elapsed -= untilHold;
      time = from;
    }
    const holdRate = ((to - from) / seconds) * userSpeed;
    const remaining = (to - time) / holdRate;
    if (elapsed < remaining) return time + elapsed * holdRate;
    elapsed -= remaining;
    time = to;
  }
  return time + elapsed * rate;
}
