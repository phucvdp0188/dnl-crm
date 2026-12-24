// Sinh vector golden sổ thu chi và lãi lỗ (K20) bằng CHÍNH mã cũ (chỉ đọc) trong node:vm.
// Chạy: TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-thu-chi/sinh.mjs
// Dùng chung môi trường giả của golden công nợ. Dữ liệu trong file này là dữ liệu bịa.
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInContext } from 'node:vm';

import { tao_moi_truong } from '../golden-cong-no/moi-truong.mjs';
import { doc_nguon, thu_muc_ma_cu } from '../golden-cong-no/nguon.mjs';

const GOC = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const GT = 'Giới thiệu – NCC thu trực tiếp';
const KM = 'Hoa hồng giới thiệu';
const USER = { MaND: 'ND001', HoTen: 'Quản lý', VaiTro: 'Admin' };
const HOM_NAY = '2026-12-24';

const nguon = doc_nguon();
const manage = readFileSync(join(thu_muc_ma_cu(), 'Manage.js'), 'utf8');

const DV = [
  { MaDV: 'KT', NhomDV: 'Kế toán' },
  { MaDV: 'THUE', NhomDV: 'Thuế' },
  { MaDV: 'BH', NhomDV: 'Bảo hiểm' },
  { MaDV: 'CKS', NhomDV: 'Sản phẩm số' },
  { MaDV: 'KHONGNHOM', NhomDV: '' },
];
const cn = (MaCN, Ky, SoTien, MaDV = 'KT', o = {}) => ({
  MaCN, MaKH: 'KH0001', Ky, SoTien, MaDV, DienGiai: 'Phí dịch vụ', TongTien: SoTien, GiamTru: 0, DaThu: 0, ConLai: SoTien, ...o, // prettier-ignore
});
const don = (MaDon, NgayDangKy, o = {}) => ({
  MaDon, NgayDangKy, MaKH: 'KH0001', TrangThai: 'Đang xử lý', TongTien: 0, ...o, // prettier-ignore
});
const dong = (ID, MaDon, ThanhTien, ThanhTienNhap, o = {}) => ({
  ID, MaDon, MaDV: 'CKS', ThanhTien, ThanhTienNhap, CachBan: '', ...o, // prettier-ignore
});
const tt = (MaTT, NgayTT, SoTien, o = {}) => ({
  MaTT, NgayTT, SoTien, Loai: 'Thu', DoiTuong: 'Khách hàng', MaKH: 'KH0001', MaDoiTuong: 'KH0001',
  MaDon: '', DanhSachCN: '', KhoanMuc: '', GhiChu: '', HinhThuc: 'Chuyển khoản', ...o, // prettier-ignore
});
const chi = (MaTT, NgayTT, SoTien, o = {}) => tt(MaTT, NgayTT, SoTien, { Loai: 'Chi', ...o });
const khac = { MaKH: '', MaDoiTuong: '', DoiTuong: 'Khác' };
const nv = { MaKH: '', MaDoiTuong: 'ND002', DoiTuong: 'Nhân viên' };
const dtac = { MaKH: '', MaDoiTuong: 'DT001', DoiTuong: 'Đối tác' };

// ── Một tháng mẫu (10/2026) và kỳ so sánh ───────────────────────────
const CN = [
  cn('CN1', '2026-10', 2_000_000),
  cn('CN2', '2026-Q4', 3_000_000, 'THUE'),
  cn('CN3', '2026', 1_200_000, 'BH'),
  cn('CN4', '2026-10', 500_000, 'KHONGNHOM', { GiamTru: 100_000 }),
  cn('CN5', '2026-10', 7_000_000, 'KT', { DienGiai: '[NOCU] Nợ cũ' }),
  cn('CN6', '2025-10', 1_000_000),
  cn('CN7', '2026-09', 1_800_000),
];
const DON = [
  don('DH1', '2026-10-05'),
  don('DH2', '2026-10-06', { TrangThai: 'Hủy' }),
  don('DH3', '2026-09-10'),
];
const DONG = [
  dong('L1', 'DH1', 1_500_000, 900_000),
  dong('L2', 'DH1', 1_000_000, 0, { CachBan: GT }),
  dong('L3', 'DH2', 9_000_000, 8_000_000),
  dong('L4', 'DH3', 700_000, 400_000, { MaDV: '' }),
];
const HOAHONG = [{ MaHH: 'HH0001', MaNGT: 'GT0001', MaPhieuChi: 'PT20' }];
const DEXUAT = [{ MaDX: 'DX0001', MaTT: 'PT21' }, { MaDX: 'DX0002', MaTT: 'PT26' }];
const KPI = [{ Ky: '2026-09', MaTT1: 'PT22', MaTT2: '' }];
const PHIEU = [
  tt('PT1', '2026-10-02', 2_000_000, { DanhSachCN: 'CN1:2000000' }),
  tt('PT2', '2026-10-03', 1_000_000, { MaDon: 'DH1' }),
  tt('PT3', '2026-10-04', 300_000), // khách hàng, không gắn gì: không phải doanh thu
  chi('PT4', '2026-10-05', 100_000, { MaDon: 'DH1' }), // hoàn tiền đơn → giảm trừ
  chi('PT5', '2026-10-06', 50_000), // hoàn tiền công nợ: chi phí chưa phân loại
  tt('PT6', '2026-10-07', 120_000, { ...dtac, KhoanMuc: KM, MaDon: 'DH1' }),
  tt('PT7', '2026-10-08', 80_000, dtac), // đối tác hoàn tiền → thu khác
  chi('PT8', '2026-10-09', 600_000, dtac), // trả NCC: không tính chi phí
  chi('PT9', '2026-10-09', 40_000, { ...dtac, KhoanMuc: 'Phí ngân hàng' }),
  chi('PT10', '2026-10-10', 30_000, { ...dtac, KhoanMuc: KM }),
  tt('PT11', '2026-10-11', 250_000, { ...khac, KhoanMuc: 'Thu khác' }),
  tt('PT12', '2026-10-12', 60_000, khac),
  chi('PT13', '2026-10-13', 1_000_000, { ...khac, KhoanMuc: 'Thuê văn phòng' }),
  chi('PT14', '2026-10-14', 90_000, khac),
  chi('PT15', '2026-10-15', 5_000_000, nv),
  chi('PT16', '2026-10-15', 70_000, { ...nv, KhoanMuc: 'Hoàn ứng' }),
  chi('PT20', '2026-10-20', 450_000, { MaKH: '', MaDoiTuong: 'GT0001', DoiTuong: 'Người giới thiệu' }),
  chi('PT21', '2026-10-21', 200_000, nv),
  chi('PT22', '2026-10-22', 3_000_000, nv),
  chi('PT26', '2026-10-23', 150_000), // đề xuất chi hộ khách
  tt('PT23', '2025-10-01', 500_000, { ...khac, KhoanMuc: 'Thu khác' }),
  chi('PT24', '2025-10-02', 400_000, { ...khac, KhoanMuc: 'Thuê văn phòng' }),
  chi('PT25', '2026-09-02', 100_000, { ...khac, KhoanMuc: 'Marketing' }),
];
const DATA = { CH_DichVu: DV, CongNo: CN, DonHang: DON, ChiTietDon: DONG, ThanhToan: PHIEU, HoaHong: HOAHONG, DeXuat: DEXUAT, KPI_Chot: KPI }; // prettier-ignore

const vectors = [];
function chay(id, mo_ta, ham, du_lieu, args, fn) {
  const { ctx, kho } = tao_moi_truong({ du_lieu: structuredClone(du_lieu), hom_nay: HOM_NAY, nguon }); // prettier-ignore
  runInContext(manage, ctx, { filename: 'Manage.js' });
  Object.assign(ctx, { gt_ensure_: () => {}, bs_ensureCols_: () => {}, mang_assert_: () => {}, log_: () => {} }); // prettier-ignore
  let ket_qua;
  try {
    ket_qua = JSON.parse(JSON.stringify(fn(ctx, kho) ?? null));
  } catch (e) {
    ket_qua = { loi: String(e?.message ?? e) };
  }
  vectors.push({ id, mo_ta, ham, du_lieu, args, ket_qua });
}

// ── pl_report_ ──────────────────────────────────────────────────────
for (const [id, mo_ta, p] of [
  ['thang-mau', 'Một tháng mẫu, so cùng kỳ năm trước', { tu: '2026-10', den: '2026-10' }],
  ['so-ky-truoc', 'So kỳ liền trước', { tu: '2026-10', den: '2026-10', soSanh: 'truoc' }],
  ['quy-4', 'Cả quý: phí quý chia đều, phí năm một phần', { tu: '2026-10', den: '2026-12' }],
  ['mac-dinh', 'Không chọn khoảng: từ tháng 1 tới tháng này', {}],
  ['dao-khoang', 'Từ lớn hơn đến: đổi chỗ', { tu: '2026-11', den: '2026-09', soSanh: 'truoc' }],
  ['ky-so-sanh-trong', 'Kỳ so sánh không có số', { tu: '2027-03', den: '2027-04' }],
  ['dung-24', 'Đúng 24 tháng', { tu: '2025-01', den: '2026-12' }],
  ['qua-24', '25 tháng bị chặn', { tu: '2024-12', den: '2026-12' }],
]) {
  chay(id, mo_ta, 'pl_report_', DATA, p, (ctx) => ctx.pl_report_(USER, p));
}

// ── tc_source_ ──────────────────────────────────────────────────────
const NGUON_TT = [
  ...PHIEU,
  chi('PT30', '2026-10-01', 10, { ...dtac, GhiChu: 'Thanh toán cho NCC Mẫu' }),
  chi('PT31', '2026-10-01', 10, { ...dtac, GhiChu: 'Trả công nợ tháng 9' }),
  tt('PT32', '2026-10-01', 10, { ...dtac, KhoanMuc: KM }),
];
chay('nguon', 'Chứng từ gốc của từng phiếu', 'tc_source_', { ...DATA, ThanhToan: NGUON_TT }, {}, (ctx) => // prettier-ignore
  NGUON_TT.map((t) => ({ MaTT: t.MaTT, loai: ctx.tc_source_(t)?.loai ?? null })));

// ── tc_fix_, tc_delete_ ─────────────────────────────────────────────
const SUA = {
  DonHang: [don('DH1', '2026-10-05', { TongTien: 1_000_000 })],
  ChiTietDon: [],
  CongNo: [
    cn('CN1', '2026-09', 500_000, 'KT', { DaThu: 500_000, ConLai: 0 }),
    cn('CN2', '2026-10', 500_000, 'KT', { DaThu: 300_000, ConLai: 200_000 }),
  ],
  ThanhToan: [
    tt('PT1', '2026-10-02', 600_000, { MaDon: 'DH1' }),
    chi('PT2', '2026-10-03', 200_000, { MaDon: 'DH1' }),
    tt('PT3', '2026-10-04', 800_000, { DanhSachCN: 'CN1:500000, CN2:300000' }),
  ],
};
for (const [id, mo_ta, p] of [
  ['sua-don-tang', 'Tăng phiếu thu đơn trong trần', { MaTT: 'PT1', SoTien: 1_200_000, LyDo: 'nhập nhầm' }],
  ['sua-don-vuot', 'Tăng vượt tổng đơn', { MaTT: 'PT1', SoTien: 1_200_001, LyDo: 'nhập nhầm' }],
  ['sua-don-am', 'Giảm thu thấp hơn số đã hoàn', { MaTT: 'PT1', SoTien: 199_999, LyDo: 'nhập nhầm' }],
  ['sua-hoan-vuot', 'Hoàn nhiều hơn đã thu', { MaTT: 'PT2', SoTien: 600_001, LyDo: 'nhập nhầm' }],
  ['sua-thieu-ly-do', 'Đổi số mà không ghi lý do', { MaTT: 'PT1', SoTien: 700_000 }],
  ['sua-cn-giam', 'Giảm phiếu công nợ: dòng sau mất phần', { MaTT: 'PT3', SoTien: 450_000, LyDo: 'nhập nhầm' }],
  ['sua-cn-tang', 'Tăng phiếu công nợ tới trần', { MaTT: 'PT3', SoTien: 1_000_000, LyDo: 'nhập nhầm' }],
  ['sua-cn-vuot', 'Tăng vượt trần', { MaTT: 'PT3', SoTien: 1_000_001, LyDo: 'nhập nhầm' }],
]) {
  chay(id, mo_ta, 'tc_save_', SUA, p, (ctx, kho) => {
    ctx.tc_save_(USER, p);
    const t = kho.ThanhToan.find((x) => x.MaTT === p.MaTT);
    return {
      SoTien: t.SoTien,
      DanhSachCN: t.DanhSachCN,
      ghi_chu: String(t.GhiChu).replace(/\[Sửa \S+ \S+ /, '['),
      cong_no: kho.CongNo.map((c) => [c.MaCN, c.DaThu]),
    };
  });
}
for (const [id, mo_ta, maTT] of [
  ['huy-thu-don', 'Hủy phiếu thu khi đã có phiếu hoàn: chặn', 'PT1'],
  ['huy-hoan-don', 'Hủy phiếu hoàn', 'PT2'],
  ['huy-cn', 'Hủy phiếu công nợ: trả lại số đã thu', 'PT3'],
]) {
  chay(id, mo_ta, 'tc_delete_', SUA, { maTT }, (ctx, kho) => {
    ctx.tc_delete_(USER, { maTT, lyDo: 'nhập nhầm' });
    return { con: kho.ThanhToan.map((t) => t.MaTT), cong_no: kho.CongNo.map((c) => [c.MaCN, c.DaThu]) }; // prettier-ignore
  });
}

const ra = resolve(GOC, 'docs/input/golden/thu-chi');
mkdirSync(ra, { recursive: true });
const sha = (s) => `sha256:${createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 16)}`;
const ma = Object.fromEntries(nguon.file.filter((f) => f.ten === 'Sales.js').map((f) => [f.ten, sha(f.ma)])); // prettier-ignore
ma['Manage.js'] = sha(manage);
writeFileSync(
  resolve(ra, 'vector.jsonl'),
  `${[{ nguon: ma, so_vector: vectors.length }, ...vectors].map((v) => JSON.stringify(v)).join('\n')}\n`,
  'utf8',
);
console.log(`${vectors.length} vector`);
for (const v of vectors) console.log(v.id, JSON.stringify(v.ket_qua).slice(0, 900));
