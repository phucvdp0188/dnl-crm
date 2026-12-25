/** Trường của `v` khác `goc` (so theo nội dung, kể cả mảng dòng). */
export function truongDoi<V extends object>(goc: V, v: V): Partial<V> {
  const ra: Partial<V> = {};
  for (const k of Object.keys(v) as (keyof V)[]) {
    if (JSON.stringify(v[k]) !== JSON.stringify(goc[k])) ra[k] = v[k];
  }
  return ra;
}
