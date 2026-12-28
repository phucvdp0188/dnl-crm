// Sinh vector golden đọc tờ khai XML và C12-TS (K33) bằng CHÍNH mã cũ (`TaxData.js`, khối PDFPARSE của
// `AppFinance.html`) trong node:vm. Mã cũ chỉ đọc.
// Chạy: TZ=Asia/Ho_Chi_Minh LEGACY_DIR=E:/Home_PC/DNL_CRM_v1_moi node tools/legacy/golden-ho-so/sinh.mjs
// Toàn bộ file mẫu trong này là dữ liệu BỊA (MST, tên, số tiền), suy cấu trúc từ mã cũ, chưa so với file thật.
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInContext } from 'node:vm';

import { tao_moi_truong } from '../golden-cong-no/moi-truong.mjs';
import { doc_nguon, thu_muc_ma_cu } from '../golden-cong-no/nguon.mjs';
import { C12, TO_KHAI } from './mau.mjs';

const GOC = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const doc = (ten) => readFileSync(join(thu_muc_ma_cu(), ten), 'utf8');
const bam = (s) => `sha256:${createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 16)}`;

const tax = doc('TaxData.js');
const qr = doc('Qr.js');
const html = doc('AppFinance.html');
const pdf = html.slice(html.indexOf('/*PDFPARSE-START*/'), html.indexOf('/*PDFPARSE-END*/'));
if (!pdf) throw new Error('Không thấy khối PDFPARSE trong AppFinance.html');

const nguon = doc_nguon();
function moi_truong(du_lieu) {
  const m = tao_moi_truong({ du_lieu: structuredClone(du_lieu), hom_nay: '2026-12-28', nguon });
  runInContext(tax, m.ctx, { filename: 'TaxData.js' });
  runInContext(qr, m.ctx, { filename: 'Qr.js' });
  runInContext(`var X = {};\n${pdf}`, m.ctx, { filename: 'AppFinance.html#PDFPARSE' });
  Object.assign(m.ctx, { can_: () => true, setting_: (_k, md) => md });
  return m.ctx;
}
const sach = (v) => JSON.parse(JSON.stringify(v ?? null));

const vectors = [];

for (const t of TO_KHAI) {
  const rieng = (t.quy_tac ?? []).map(([GiaTri, MoTa], i) => ({ ID: `DM${i}`, Nhom: 'ToKhaiXML', GiaTri, MoTa })); // prettier-ignore
  const ctx = moi_truong({ CH_DanhMuc: rieng });
  vectors.push({ ham: 'tk_parse_', id: t.id, dau_vao: t, ket_qua: sach(ctx.tk_parse_(t.xml)) });
}

for (const c of C12) {
  const ctx = moi_truong({});
  const lines = runInContext('P', ctx).lines(structuredClone(c.trang));
  const o = runInContext('P', ctx).c12(lines);
  vectors.push({ ham: 'c12', id: c.id, dau_vao: c, ket_qua: sach(o) });
  if (o) vectors.push({ ham: 'nb_calc_', id: c.id, dau_vao: sach(o), ket_qua: sach(ctx.nb_calc_(o)) });
}

const SO = ['1.549.111', '746.350', '4,860,000', '1,234.50', '1.234,5', '0,644', '(1.000)', '-25.000', '12', '1.5', 'abc', '', 'ct40', '1 000']; // prettier-ignore
{
  const ctx = moi_truong({});
  for (const s of SO) vectors.push({ ham: 'P.num', id: `so ${s}`, dau_vao: s, ket_qua: runInContext('P', ctx).num(s) }); // prettier-ignore
}

const KHACH = [
  { MaKH: 'KH1', TenDN: 'Công ty TNHH Thương mại Dịch vụ Hoa Sen Xanh' },
  { MaKH: 'KH2', TenDN: 'Công ty Cổ phần Hoa Sen' },
  { MaKH: 'KH3', TenDN: 'Hộ kinh doanh Bình Minh' },
  { MaKH: 'KH4', TenDN: 'Công ty TNHH MTV Sản xuất Đại Phát Miền Nam' },
  { MaKH: 'KH5', TenDN: 'Công ty TNHH Xây dựng An Khang Phú Quý' },
  { MaKH: 'KH6', TenDN: 'Công ty CP Xây dựng An Khang Phú Thịnh' },
];
const TEN = ['CÔNG TY TNHH TM DV HOA SEN XANH', 'CTY CP HOA SEN', 'HKD BÌNH MINH', 'Công ty Đại Phát Miền', 'Công ty Xây dựng An Khang Phú', 'Cửa hàng Không Có', '']; // prettier-ignore
for (const ten of TEN) {
  const ctx = moi_truong({ KhachHang: KHACH, NoBaoHiem: [], KH_CoQuan: [] });
  const r = ctx.nb_findKH_({ MaND: 'ND1' }, { tenDV: ten });
  vectors.push({
    ham: 'nb_findKH_',
    id: `ten ${ten}`,
    dau_vao: { ten, khach: KHACH },
    ket_qua: { chon: r.kh?.MaKH ?? null, goi_y: sach(r.cands.map((c) => c.MaKH)) },
  });
}

const thu_muc = join(GOC, 'docs/input/golden/ho-so');
mkdirSync(thu_muc, { recursive: true });
const dau = { nguon: { 'TaxData.js': bam(tax), 'AppFinance.html': bam(html), 'Qr.js': bam(qr) }, sinh_boi: 'tools/legacy/golden-ho-so/sinh.mjs' }; // prettier-ignore
writeFileSync(
  join(thu_muc, 'vector.jsonl'),
  [dau, ...vectors].map((v) => JSON.stringify(v)).join('\n') + '\n',
);
console.log(`Đã ghi ${vectors.length} vector.`);
