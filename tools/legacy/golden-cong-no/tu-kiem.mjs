// Tự kiểm harness trên bộ C (`docs/golden-test-cong-no.md` mục 3 bước 5).
// Chạy lại `calcFee_` cho mọi dòng CongNo chưa "Đã thu" có [DVK…] và so với số đang lưu.
// CHỈ chạy trên máy chủ dự án, với dữ liệu ĐÃ ẨN DANH ngoài repo:
//   $env:GOLDEN_DIR="E:\Home_PC\dnl-data\anon\golden\cong-no"; node tools/legacy/golden-cong-no/tu-kiem.mjs
// In ra TỶ LỆ KHỚP và vài dòng lệch đầu tiên (chỉ mã, kỳ, số tiền) để ghi vào handover.
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BANG, tao_moi_truong } from './moi-truong.mjs';

const GOC_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** CSV toàn chuỗi do `@dnl/migrate extract` / `anonymize` xuất (dấu phẩy, nháy kép nhân đôi). */
function doc_csv(duong_dan) {
  const van = readFileSync(duong_dan, 'utf8').replace(/^\uFEFF/, '');
  const o = [];
  let dong = [];
  let o_hien = '';
  let trong_nhay = false;
  for (let i = 0; i < van.length; i += 1) {
    const c = van[i];
    if (trong_nhay) {
      if (c === '"' && van[i + 1] === '"') {
        o_hien += '"';
        i += 1;
      } else if (c === '"') trong_nhay = false;
      else o_hien += c;
    } else if (c === '"') trong_nhay = true;
    else if (c === ',') {
      dong.push(o_hien);
      o_hien = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && van[i + 1] === '\n') i += 1;
      dong.push(o_hien);
      o.push(dong);
      dong = [];
      o_hien = '';
    } else o_hien += c;
  }
  if (o_hien !== '' || dong.length) {
    dong.push(o_hien);
    o.push(dong);
  }
  if (!o.length) return [];
  const dau = o[0];
  return o
    .slice(1)
    .filter((r) => r.some((v) => v !== ''))
    .map((r) => Object.fromEntries(dau.map((h, i) => [h, r[i] ?? ''])));
}

function main() {
  const thu_muc = process.env.GOLDEN_DIR;
  if (!thu_muc) {
    console.log('Bỏ qua: chưa đặt GOLDEN_DIR (bộ C nằm ngoài repo, không vào CI).');
    return;
  }
  if (resolve(thu_muc).startsWith(GOC_REPO)) {
    throw new Error('GOLDEN_DIR không được nằm trong repo (ràng buộc dữ liệu khách, ADR-005).');
  }

  const du_lieu = {};
  for (const t of BANG) {
    const f = join(thu_muc, `${t}.csv`);
    du_lieu[t] = existsSync(f) ? doc_csv(f) : [];
  }
  const hom_nay = process.env.GOLDEN_TODAY || new Date().toISOString().slice(0, 10);
  const { ctx } = tao_moi_truong({ du_lieu, hom_nay });

  let xet = 0;
  let khop = 0;
  const lech = [];
  for (const c of ctx.db_all_('CongNo')) {
    if (c.TrangThai === 'Đã thu' || c.TrangThai === 'Chờ số liệu') continue;
    const mk = /\[(DVK\d+)\]/.exec(String(c.DienGiai ?? ''));
    if (!mk) continue;
    const svc = ctx.db_find_('KH_DichVu', mk[1]);
    const kh = ctx.db_find_('KhachHang', c.MaKH);
    if (!svc || !kh) continue;
    xet += 1;
    let f;
    try {
      f = ctx.calcFee_(kh, svc, c.Ky);
    } catch (e) {
      lech.push({ ma: c.MaCN, ky: c.Ky, loi: String(e?.message ?? e) });
      continue;
    }
    if (Number(f.TongTien) === (Number(c.TongTien) || 0)) khop += 1;
    else if (lech.length < 20)
      lech.push({ ma: c.MaCN, ky: c.Ky, dang_luu: Number(c.TongTien) || 0, tinh_lai: f.TongTien });
  }

  const ty_le = xet ? ((khop / xet) * 100).toFixed(2) : '0.00';
  console.log(`Dòng xét: ${xet} · khớp: ${khop} · lệch: ${xet - khop} · tỷ lệ khớp: ${ty_le}%`);
  console.log('Ngưỡng nghiệm thu (kế hoạch golden mục 7.2): ≥ 99%.');
  for (const l of lech) console.log('  lệch', JSON.stringify(l));
}

main();
