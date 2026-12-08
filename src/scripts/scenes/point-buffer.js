/** Koordinaten bleiben in Float64. Der Worker übergibt je Punktliste einen einzigen Speicherblock. */
export function packPoints(points, stride) {
  const values = new Float64Array(points.length * stride);
  points.forEach((point, i) => { values.set(point, i * stride); });
  return values;
}

export function unpackPoints(values, stride) {
  return Array.from({ length: values.length / stride }, (_, i) => Array.from(values.subarray(i * stride, (i + 1) * stride)));
}
