const schedulers = new WeakMap();

// One browser callback per document for the active stages. A stage may
// requeue itself or start another stage while the current batch is running.
export function showFrameScheduler(doc) {
  let scheduler = schedulers.get(doc);
  if (scheduler) return scheduler;

  const clock = doc.defaultView ?? globalThis;
  let pending = new Set(), current = new Set(), frame = 0;

  function dispatch(now) {
    frame = 0;
    const batch = pending;
    pending = current;
    current = batch;
    for (const draw of current) {
      try {
        draw(now);
      } catch (error) {
        queueMicrotask(() => { throw error; });
      }
    }
    current.clear();
  }

  scheduler = {
    request(draw) {
      pending.add(draw);
      if (!frame) frame = clock.requestAnimationFrame(dispatch);
    },
    cancel(draw) {
      current.delete(draw);
      pending.delete(draw);
      if (!pending.size && frame) {
        clock.cancelAnimationFrame(frame);
        frame = 0;
      }
    },
  };
  schedulers.set(doc, scheduler);
  return scheduler;
}
