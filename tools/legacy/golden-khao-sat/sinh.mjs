// Sinh vector golden khảo sát hài lòng (K28) bằng CHÍNH mã cũ `Manage.js` (`ks_daily_`, `ks_answer_`,
// `ks_list_`, `ks_mail_`), `Portal.js:kh_keToan_` (chỉ đọc) trong node:vm.
// Chạy: TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-khao-sat/sinh.mjs
// Dùng chung môi trường giả của golden công nợ. Dữ liệu trong file này là dữ liệu bịa.
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';
process.env.LEGACY_DIR = process.env.LEGACY_DIR || 'E:/Home_PC/DNL_CRM_v1_moi';

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInContext } from 'node:vm';

const { tao_moi_truong } = await import('../golden-cong-no/moi-truong.mjs');
const { doc_nguon, thu_muc_ma_cu } = await import('../golden-cong-no/nguon.mjs');

const GOC = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const HOM_NAY = '2026-12-26';
const nguon = doc_nguon();
const them = ['Auth.js', 'Manage.js', 'Portal.js'].map((ten) => ({
  ten,
  ma: readFileSync(join(thu_muc_ma_cu(), ten), 'utf8'),
}));

function moi_truong(du_lieu, hom_nay = HOM_NAY) {
  const { CaiDat: _cai_dat, ...bang } = du_lieu;
  const m = tao_moi_truong({ du_lieu: structuredClone(bang), hom_nay, nguon });
  for (const f of them) runInContext(f.ma, m.ctx, { filename: f.ten });
  const thu = [];
  const bao = [];
  Object.assign(m.ctx, {
    today_: () => hom_nay,
    nowStr_: () => `${hom_nay} 06:00:00`,
    mg_ensure_: () => undefined,
    need_: () => undefined,
    assertCustomer_: () => undefined,
    scopeFilter_: (_u, _t, rows) => rows,
    can_: () => true,
    esc_: (s) => String(s ?? ''),
    mg_notify_: (ids, _a, _l, tieu_de) => bao.push({ ids, tieu_de }),
    doc_send_: (den, _cc, tieu_de) => thu.push({ den, tieu_de }),
    mang_map_: () => ({}),
    setting_: (k, md) => du_lieu.CaiDat?.[k] ?? md ?? '',
  });
  return { ...m, thu, bao };
}

const vectors = [];
function chay(id, ham, du_lieu, args, fn) {
  const m = moi_truong(du_lieu);
  let ket_qua;
  try {
    ket_qua = JSON.parse(JSON.stringify(fn(m.ctx, m) ?? null));
  } catch (e) {
    ket_qua = { loi: String(e?.message ?? e) };
  }
  vectors.push({ id, ham, du_lieu, args, ket_qua });
}

// ── Tự gửi ──────────────────────────────────────────────────────────
const CH_DichVu = [
  { MaDV: 'KT', TenDV: 'Kế toán trọn gói', NhomDV: 'Kế toán' },
  { MaDV: 'PL', TenDV: 'Thành lập', NhomDV: 'Pháp lý' },
];
const kh = (MaKH, o) => ({
  MaKH, TenDN: `Công ty ${MaKH}`, TrangThai: 'Đang hợp tác', Email: `${MaKH.toLowerCase()}@khach.invalid`, ...o, // prettier-ignore
});
const dv = (MaKH, o) => ({ ID: `DV-${MaKH}-${o?.MaDV ?? 'KT'}`, MaKH, MaDV: 'KT', TrangThai: 'Đang dùng', TuNgay: '2026-01-01', DenNgay: '', ...o }); // prettier-ignore
const da = (MaDA, MaKH, o) => ({ MaDA, MaKH, TrangThai: 'Hoàn thành', NgayKetThuc: '2026-12-20', ...o }); // prettier-ignore
const ks = (MaKS, MaKH, o) => ({
  MaKS, MaKH, Loai: 'Định kỳ', Nguon: '2026-01', NgayGui: '2026-01-10 06:00:00', TrangThai: 'Đã trả lời', Token: 'x|2026-02-09', ...o, // prettier-ignore
});
const KHACH = ['KH01', 'KH02', 'KH03', 'KH04', 'KH05', 'KH06', 'KH07', 'KH08', 'KH09', 'KH10'];
const DL_GUI = {
  CH_DichVu,
  KhachHang: KHACH.map((m) =>
    kh(m, m === 'KH05' ? { TrangThai: 'Tạm dừng' } : m === 'KH06' ? {} : {}),
  ),
  KH_DichVu: [
    dv('KH01'),
    dv('KH02', { TuNgay: '2026-09-01' }), // mới dùng sau mốc
    dv('KH03', { TrangThai: 'Tạm dừng' }),
    dv('KH04', { DenNgay: '2026-11-30' }), // kết thúc trước đầu tháng
    dv('KH05'),
    dv('KH06', { MaDV: 'PL' }),
    dv('KH07', { TuNgay: '' }),
    dv('KH08'),
    dv('KH09', { DenNgay: '2026-12-01' }),
    dv('KH10', { TuNgay: '2026-06-26' }), // đúng ngày mốc
  ],
  DuAn: [
    da('DA01', 'KH06'),
    da('DA02', 'KH06', { NgayKetThuc: '2026-12-23' }), // đúng tre_ngay
    da('DA03', 'KH06', { NgayKetThuc: '2026-12-24' }), // còn trong thời gian trễ
    da('DA04', 'KH06', { NgayKetThuc: '2026-11-26' }), // đúng mốc 30 ngày
    da('DA05', 'KH06', { NgayKetThuc: '2026-11-25' }), // quá 30 ngày
    da('DA06', 'KH05'), // khách tạm dừng
    da('DA07', 'KH06', { TrangThai: 'Đang thực hiện' }),
    da('DA08', 'KH06'), // đã khảo sát
  ],
  KhaoSat: [
    ks('KS000001', 'KH06', { Loai: 'Sau hồ sơ', Nguon: 'DA08' }),
    ks('KS000002', 'KH08', { NgayGui: '2026-06-27 06:00:00' }), // chưa đủ 6 tháng
    ks('KS000003', 'KH09', { NgayGui: '2026-06-26 06:00:00' }), // đúng 6 tháng
  ],
};
for (const [id, cfg] of [
  ['mac-dinh', {}],
  ['khong-sau-ho-so', { sauHoSo: 'Không' }],
  ['dinh-ky-3', { dinhKyThang: 3, treNgay: 5 }],
]) {
  const du_lieu = { ...DL_GUI, CaiDat: { KhaoSat_CauHinh: JSON.stringify({ bat: 'Có', ...cfg }) } };
  chay(`gui-${id}`, 'ks_daily_', du_lieu, {}, (c, m) => {
    c.ks_daily_();
    const cu = DL_GUI.KhaoSat.length;
    return m.kho.KhaoSat.slice(cu).map((k) => ({ khach: k.MaKH, loai: k.Loai, nguon: k.Nguon }));
  });
}

// ── Trả lời ─────────────────────────────────────────────────────────
const TOKEN = 'a'.repeat(32);
const TRA = [
  [5, 10], [4, ''], [3, ''], [3, 10], [1, ''], [4, 2], [5, 0], [2, 9],
]; // prettier-ignore
for (const nguong of [3, 2]) {
  for (const [diem, nps] of TRA) {
    const du_lieu = {
      CaiDat: { KhaoSat_CauHinh: JSON.stringify({ nguong }) },
      KhachHang: [kh('KH01', { NV_PhuTrach: 'NV1', TruongNhom: 'TN1' })],
      NguoiDung: [{ MaND: 'AD1', VaiTro: 'Admin' }],
      KhaoSat: [ks('KS000001', 'KH01', { TrangThai: 'Chờ trả lời', Token: `${TOKEN}|2027-01-01` })],
    };
    const args = { nguong, diem, nps };
    chay(`tra-${nguong}-${diem}-${nps}`, 'ks_answer_', du_lieu, args, (c) =>
      c.ks_answer_(TOKEN, { diem, nps, tieuChi: {} }),
    );
  }
}

// ── Thống kê ────────────────────────────────────────────────────────
const tl = (i, Diem, NPS, TieuChi, TrangThai = 'Đã trả lời') =>
  ks(`KS${String(i).padStart(6, '0')}`, 'KH01', { Diem, NPS, TieuChi: JSON.stringify(TieuChi), TrangThai }); // prettier-ignore
for (const [id, rows] of [
  ['rong', []],
  ['chua-tra-loi', [tl(1, '', '', {}, 'Chờ trả lời')]],
  [
    'day-du',
    [
      tl(1, 5, 10, { 'Đúng hạn': 5, 'Tư vấn, hỗ trợ': 4 }),
      tl(2, 4, 8, { 'Đúng hạn': 4 }),
      tl(3, 2, 3, { 'Chất lượng / độ chính xác': 2 }, 'Cần xử lý'),
      tl(4, 4, '', {}),
      tl(5, '', '', {}, 'Hết hạn'),
      tl(6, 5, 0, {}, 'Đã xử lý'),
    ],
  ],
]) {
  const du_lieu = { KhachHang: [kh('KH01')], NguoiDung: [], KhaoSat: rows };
  chay(`tk-${id}`, 'ks_list_', du_lieu, {}, (c) => c.ks_list_({}, {}).thongKe);
}

// ── Thư mời ─────────────────────────────────────────────────────────
for (const [id, Loai, Nguon] of [
  ['dinh-ky', 'Định kỳ', '2026-12'],
  ['sau-ho-so', 'Sau hồ sơ', 'DA01'],
]) {
  const du_lieu = { CaiDat: { TenCongTy: 'Công ty Thử' }, KhachHang: [kh('KH01')] };
  chay(`thu-${id}`, 'ks_mail_', du_lieu, { Loai, Nguon }, (c) => {
    const m = c.ks_mail_({ MaKH: 'KH01', Loai, Nguon, Token: `${TOKEN}|2027-01-01` }, c.ks_cfg_());
    return { tieuDe: m.tieuDe, loiMoi: m.zalo.split(' Đánh giá tại: ')[0] };
  });
}

const thu_muc = join(GOC, 'docs/input/golden/khao-sat');
mkdirSync(thu_muc, { recursive: true });
const bam = Object.fromEntries(
  them.map((f) => [f.ten, `sha256:${createHash('sha256').update(f.ma, 'utf8').digest('hex').slice(0, 16)}`]),
); // prettier-ignore
writeFileSync(
  join(thu_muc, 'vector.jsonl'),
  [{ nguon: bam, sinh_boi: 'tools/legacy/golden-khao-sat/sinh.mjs' }, ...vectors]
    .map((v) => JSON.stringify(v))
    .join('\n') + '\n',
);
console.log(`Đã ghi ${vectors.length} vector.`);
for (const v of vectors) if (v.ket_qua?.loi) console.log(v.id, v.ket_qua.loi);
