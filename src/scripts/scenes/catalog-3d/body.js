/** Ein Motiv deklariert seine Geometrie und hängt danach die Bewegung an dieselbe Form. */
export function body(build) {
  function plan(n, tier) {
    const scene = build(n, tier);
    const geometry = scene.next().value;
    return { geometry, animate: (shape) => scene.next(shape).value };
  }

  const local = (n, tier) => {
    const scene = plan(n, tier);
    return scene.animate(scene.geometry());
  };
  local.plan = plan;
  return local;
}
