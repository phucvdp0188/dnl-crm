// Chép nguyên bộ mẫu mặc định của hệ cũ (chỉ chữ mẫu, không có dữ liệu) làm fixture test.
//   node tools/legacy/golden-van-ban/mau-mac-dinh.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const GOC = process.env.LEGACY_DIR ?? 'E:/Home_PC/DNL_CRM_v1';
const ctx = createContext({});
runInContext(
  readFileSync(join(GOC, 'Docs.js'), 'utf8') + '\n;globalThis.__mau = doc_mauMacDinh_();',
  ctx,
  { filename: 'Docs.js' },
);
const mau = JSON.parse(JSON.stringify(ctx.__mau)).map((m) => ({
  ma_goc: m.MaGoc,
  ten: m.TenMau,
  loai: m.LoaiVB,
  ap_dung: m.ApDung,
  mac_dinh: m.MacDinh,
  noi_dung: String(m.NoiDung).replace(/\r/g, ''),
}));
writeFileSync(
  new URL('../../../docs/input/golden/van-ban/mau-mac-dinh.json', import.meta.url),
  JSON.stringify(mau, null, 2) + '\n',
);
for (const m of mau) console.log(m.ma_goc, m.loai, m.ten);
const bien = new Set();
const khoi = {};
for (const m of mau) {
  for (const x of m.noi_dung.matchAll(/\{\{(\w+)\}\}/g)) bien.add(x[1]);
  for (const x of m.noi_dung.matchAll(/\[([A-Z_]+)[:\]]/g)) (khoi[x[1]] ??= new Set()).add(m.ma_goc);
}
console.log([...bien].sort().join(' '));
for (const [k, v] of Object.entries(khoi)) console.log(k, [...v].join(','));
