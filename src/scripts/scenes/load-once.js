/** Teilt laufende und erfolgreiche Importe. Ein Fehler gibt den nächsten Versuch frei. */
export function once(load) {
  let pending;
  return () => (pending ??= load().catch((error) => {
    pending = undefined;
    throw error;
  }));
}

/** Behält die zuletzt verwendeten Ergebnisse und teilt laufende Berechnungen. */
export function memoize(load, limit) {
  const cache = new Map(), pending = new Map();
  return (key, ...args) => {
    if (pending.has(key)) return pending.get(key);
    if (cache.has(key)) {
      const result = cache.get(key);
      cache.delete(key);
      cache.set(key, result);
      return result;
    }
    const result = Promise.resolve().then(() => load(...args)).then((value) => {
      pending.delete(key);
      cache.set(key, result);
      if (cache.size > limit) cache.delete(cache.keys().next().value);
      return value;
    }, (error) => {
      pending.delete(key);
      throw error;
    });
    pending.set(key, result);
    return result;
  };
}
