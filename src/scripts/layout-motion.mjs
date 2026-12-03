// Keeps optional layout-triggered work out of size transitions. Direct input can still load immediately.
const moving = new Set();
const waiting = new Set();

export function beginLayoutMotion(element) {
  moving.add(element);
}

export function endLayoutMotion(element) {
  if (!moving.delete(element) || moving.size) return;
  for (const work of waiting) setTimeout(() => afterLayoutMotion(work), 0);
  waiting.clear();
}

export function afterLayoutMotion(work) {
  if (moving.size) waiting.add(work);
  else work();
}
