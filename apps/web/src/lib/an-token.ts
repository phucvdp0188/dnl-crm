/**
 * Che token của trang công khai trong sự kiện Sentry (URL trang, URL gọi API, breadcrumb).
 * `an_du_lieu_su_kien` mới che `/bao-gia/` ở `request.url`; lớp này che mọi chuỗi, gồm `/doi-chieu/`.
 */
const TOKEN = /(\/(?:bao-gia|doi-chieu|public\/(?:quotes|reconciliations))\/)[^/?#:\s"']+/g;

export function an_token<T>(v: T, sau = 0): T {
  if (typeof v === 'string') return v.replace(TOKEN, '$1:token') as T;
  if (sau > 8 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => an_token(x, sau + 1)) as T;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, an_token(x, sau + 1)])) as T;
}
