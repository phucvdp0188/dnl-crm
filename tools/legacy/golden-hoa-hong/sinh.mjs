// Sinh vector golden đối tác, người giới thiệu, hoa hồng (K18) bằng CHÍNH mã cũ (chỉ đọc) trong node:vm.
// Chạy: TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-hoa-hong/sinh.mjs
// Dùng chung môi trường giả của golden công nợ. Dữ liệu trong file này là dữ liệu bịa.
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { tao_moi_truong } from '../golden-cong-no/moi-truong.mjs';
import { doc_nguon } from '../golden-cong-no/nguon.mjs';

const GOC = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const GT = 'Giới thiệu – NCC thu trực tiếp';
const KM = 'Hoa hồng giới thiệu';
const USER = { MaND: 'ND001', HoTen: 'Quản lý', VaiTro: 'Admin' };
const HOM_NAY = '2026-10-20';

const don = (MaDon, o = {}) => ({
  MaDon, NgayDangKy: '2026-08-05', MaKH: 'KH0001', MaNGT: 'GT0001', TyLeHH: 10, TrangThai: 'Đang xử lý',
  TongTienHang: 0, TongTien: 0, ...o, // prettier-ignore
});
const dong = (ID, MaDon, o = {}) => ({
  ID, MaDon, MaKH: 'KH0001', TenDV: 'Dịch vụ', SoLuong: 1, ThanhTien: 0, TienVAT: 0, ThanhTienNhap: 0,
  MaDT: '', CachBan: '', HHNCC: 0, NCCDaThu: '', ...o, // prettier-ignore
});
const phieu = (MaTT, MaDon, SoTien, o = {}) => ({
  MaTT, MaDon, SoTien, Loai: 'Thu', DoiTuong: 'Khách hàng', MaDoiTuong: 'KH0001', NgayTT: '2026-08-10',
  KhoanMuc: '', ...o, // prettier-ignore
});
const nhan_hh = (MaTT, MaDon, SoTien, o = {}) =>
  phieu(MaTT, MaDon, SoTien, { DoiTuong: 'Đối tác', MaDoiTuong: 'DT001', KhoanMuc: KM, ...o });
const tra_dt = (MaTT, SoTien, o = {}) =>
  phieu(MaTT, '', SoTien, { Loai: 'Chi', DoiTuong: 'Đối tác', MaDoiTuong: 'DT001', ...o });

const KH = [{ MaKH: 'KH0001', TenDN: 'Công ty Mẫu A' }];
const DT = [{ MaDT: 'DT001', TenDT: 'NCC Mẫu', CongNoDauKy: 2_000_000, NgayDauKy: '2026-07-01' }];

const vectors = [];
function chay(id, mo_ta, ham, du_lieu, args, fn) {
  const { ctx, kho } = tao_moi_truong({ du_lieu: { KhachHang: KH, ...du_lieu }, hom_nay: HOM_NAY, nguon }); // prettier-ignore
  let ket_qua;
  try {
    ket_qua = JSON.parse(JSON.stringify(fn(ctx, kho) ?? null));
  } catch (e) {
    ket_qua = { loi: String(e?.message ?? e) };
  }
  vectors.push({ id, mo_ta, ham, du_lieu, args, ket_qua });
}

const nguon = doc_nguon();

// ── don_calc_: hoa hồng trên đơn ─────────────────────────────────────
const ngt = (HHGT_Kieu, HHGT_Muc) => [{ MaNGT: 'GT0001', HoTen: 'Người GT', HHGT_Kieu, HHGT_Muc }];
const DONG_BAN = dong('CTD1', 'DH1', { ThanhTien: 1_234_567, TienVAT: 98_765, ThanhTienNhap: 500_000 }); // prettier-ignore
const DONG_GT = dong('CTD2', 'DH1', { ThanhTien: 1_000_001, TienVAT: 100_000, CachBan: GT, MaDT: 'DT001', HHNCC: 150_005, NCCDaThu: '2026-08-07' }); // prettier-ignore
const tinh = (id, mo_ta, o, ds_dong, ds_ngt, hh_nhan = 0) =>
  chay(id, mo_ta, 'don_calc_', { NguoiGioiThieu: ds_ngt }, { don: don('DH1', o), dong: ds_dong, da_thu: 0, hh_nhan }, (ctx) => // prettier-ignore
    ctx.don_calc_(don('DH1', o), ds_dong.map((l) => ({ ...l })), 0, hh_nhan));

tinh('phan-tram', 'Tỷ lệ % trên tiền hàng chưa VAT, làm tròn', { TyLeHH: 7.5 }, [DONG_BAN], ngt('', '')); // prettier-ignore
tinh('khong-ngt', 'Đơn không có người giới thiệu', { MaNGT: '' }, [DONG_BAN, DONG_GT], []);
tinh('ncc-mac-dinh', 'NCC thu trực tiếp, chưa cài cách tính: theo tỷ lệ đơn', { TyLeHH: 15 }, [DONG_BAN, DONG_GT], ngt('', '')); // prettier-ignore
tinh('ncc-pt-hh', 'NCC: % hoa hồng công ty nhận', {}, [DONG_GT], ngt('% hoa hồng công ty nhận', 33));
tinh('ncc-pt-gia', 'NCC: % giá NCC bán', {}, [DONG_GT], ngt('% giá NCC bán', 2.5));
tinh('ncc-co-dinh', 'NCC: số tiền mỗi đơn (cố định)', {}, [DONG_GT], ngt('Số tiền mỗi đơn', 40_000));
tinh('ncc-khong', 'NCC: không tính', {}, [DONG_GT], ngt('Không tính', 10));
tinh('ncc-sua-tay', 'NCC: sửa tay trên đơn thì giữ', { HHNGT_GT: 12_345, HHNGT_GT_Tay: 'Có' }, [DONG_GT], ngt('% giá NCC bán', 2.5)); // prettier-ignore
tinh('don-huy', 'Đơn hủy: không hoa hồng', { TrangThai: 'Hủy', HHNGT_GT: 12_345, HHNGT_GT_Tay: 'Có' }, [DONG_BAN, DONG_GT], ngt('', '')); // prettier-ignore

// ── hh_base_, hh_close_: chốt kỳ ─────────────────────────────────────
const DON_HH = [
  don('DH1', { TyLeHH: 10, TongTienHang: 10_000_000, TongTien: 10_800_000 }),
  don('DH2', { TyLeHH: 7, TongTienHang: 3_333_333, TongTien: 3_599_999 }),
  don('DH3', { MaNGT: 'GT0002', TyLeHH: 20, TongTienHang: 0, TongTien: 0, HoaHongNCC: 300_000, HHNGT_GT: 90_000 }), // prettier-ignore
  don('DH4', { MaNGT: '', TongTienHang: 1_000_000, TongTien: 1_000_000 }),
];
const PHIEU_HH = [
  phieu('PT1', 'DH1', 5_000_000, { NgayTT: '2026-08-10' }),
  phieu('PT2', 'DH2', 1_234_567, { NgayTT: '2026-08-31' }),
  nhan_hh('PT3', 'DH3', 100_001, { NgayTT: '2026-08-15' }),
  phieu('PT4', 'DH4', 1_000_000),
  phieu('PT5', 'DH1', 5_800_000, { NgayTT: '2026-09-02' }),
  // Hoàn tiền và hủy đơn sau khi đã chốt kỳ 8.
  phieu('PT6', 'DH2', 1_234_567, { Loai: 'Chi', NgayTT: '2026-09-05' }),
  nhan_hh('PT7', 'DH3', 50_000, { Loai: 'Chi', NgayTT: '2026-09-20' }),
  // Phiếu trả đối tác và phiếu hoa hồng NCC không gắn đơn (nhận trước): không sinh hoa hồng.
  tra_dt('PT8', 700_000),
  nhan_hh('PT9', '', 90_000),
];
const HH = { DonHang: DON_HH, ThanhToan: PHIEU_HH };
const KY8 = { tuNgay: '2026-08-01', denNgay: '2026-08-31' };
const KY9 = { tuNgay: '2026-09-01', denNgay: '2026-09-30' };

chay('co-so-ky-8', 'Khoản tính hoa hồng kỳ 8', 'hh_base_', HH, KY8, (ctx) => ctx.hh_base_(KY8.tuNgay, KY8.denNgay)); // prettier-ignore
chay('co-so-tat-ca', 'Khoản tính hoa hồng mọi thời điểm', 'hh_base_', HH, {}, (ctx) => ctx.hh_base_('', '')); // prettier-ignore

const chot = (id, mo_ta, buoc) =>
  chay(id, mo_ta, 'hh_close_', HH, { buoc }, (ctx) =>
    buoc.map((p) => {
      try {
        return ctx.hh_close_(USER, p).map((h) => ({ ...h, NgayChot: undefined }));
      } catch (e) {
        return { loi: String(e.message) };
      }
    }),
  );
chot('chot-roi-chot-lai', 'Chốt kỳ 8, chốt lại kỳ 8 (không còn khoản), chốt kỳ 9 có hoàn tiền sau chốt', [KY8, KY8, KY9]); // prettier-ignore
chot('chot-mot-nguoi-dieu-chinh', 'Chốt riêng một người, có điều chỉnh', [{ ...KY8, maNGT: 'GT0001', dieuChinh: -20_000, ky: 'Q3' }]); // prettier-ignore
chot('chot-chung-bo-dieu-chinh', 'Chốt chung thì bỏ qua số điều chỉnh', [{ ...KY8, dieuChinh: 99_000 }]);

// ── Công nợ đối tác ──────────────────────────────────────────────────
const DON_DT = [
  don('DH1', { NgayDangKy: '2026-07-20' }),
  don('DH2', { NgayDangKy: '2026-08-05' }),
  don('DH3', { NgayDangKy: '2026-09-01' }),
  don('DH4', { NgayDangKy: '2026-08-06', TrangThai: 'Hủy' }),
];
const nhap = (ID, MaDon, ThanhTienNhap, o = {}) => dong(ID, MaDon, { MaDT: 'DT001', ThanhTienNhap, ...o }); // prettier-ignore
const gt = (ID, MaDon, HHNCC, NCCDaThu) =>
  dong(ID, MaDon, { MaDT: 'DT001', CachBan: GT, ThanhTien: HHNCC * 10, TienVAT: HHNCC, HHNCC, NCCDaThu }); // prettier-ignore
const DONG_DT = [
  nhap('CTD1', 'DH1', 1_500_000),
  nhap('CTD2', 'DH2', 800_000),
  nhap('CTD3', 'DH3', 600_000),
  nhap('CTD4', 'DH4', 999_000),
  gt('CTD5', 'DH1', 100_000, '2026-07-25'),
  gt('CTD6', 'DH2', 200_000, '2026-08-20'),
  gt('CTD7', 'DH2', 150_000, '2026-08-10'),
  gt('CTD8', 'DH3', 250_000, ''),
];
const PHIEU_DT = [
  tra_dt('PT1', 1_000_000, { NgayTT: '2026-07-30' }),
  tra_dt('PT2', 2_500_000, { NgayTT: '2026-08-25' }),
  tra_dt('PT3', 300_000, { Loai: 'Thu', NgayTT: '2026-09-02' }),
  nhan_hh('PT4', 'DH1', 100_000, { NgayTT: '2026-07-28' }),
  nhan_hh('PT5', 'DH2', 180_000, { NgayTT: '2026-08-22' }),
  nhan_hh('PT6', '', 70_000, { NgayTT: '2026-09-03' }),
];
const DT_DATA = { DoiTac: DT, DonHang: DON_DT, ChiTietDon: DONG_DT, ThanhToan: PHIEU_DT };
for (const [id, mo_ta, tu, den] of [
  ['no-tat-ca', 'Công nợ mọi thời điểm: nợ đầu kỳ, trả trước, hoàn, đơn hủy không tính', '', ''],
  ['no-thang-8', 'Công nợ tháng 8: phần trước kỳ dồn vào đầu kỳ', '2026-08-01', '2026-08-31'],
  ['no-den-thang-7', 'Công nợ đến hết tháng 7', '', '2026-07-31'],
]) {
  chay(id, mo_ta, 'dt_debt_', DT_DATA, { tu, den }, (ctx) => ctx.dt_debt_('DT001', tu, den));
}
chay('cho-nhan', 'Đơn còn hoa hồng NCC phải thu', 'gt_open_', DT_DATA, {}, (ctx) => ctx.gt_open_('DT001').map((b) => ({ ...b, dong: undefined }))); // prettier-ignore
chay('lich-su', 'Lịch sử giới thiệu: tiền nhận chia cho dòng xác nhận trước', 'gt_history_', DT_DATA, {}, (ctx) => // prettier-ignore
  ctx.gt_history_('DT001', '', '').rows.map((r) => ({ ID: r.ID, DaNhan: r.DaNhan, NgayNhan: r.NgayNhan, TinhTrang: r.TinhTrang }))); // prettier-ignore

for (const [id, mo_ta, p] of [
  ['nhan-mot-phan', 'Nhận một phần: đơn cũ trước', { soTien: 100_000 }],
  ['nhan-du-don', 'Nhận đúng số còn phải thu', { soTien: 170_000 }],
  ['nhan-du-bi-chan', 'Nhận vượt số còn phải thu: chặn', { soTien: 500_000 }],
  ['nhan-truoc', 'Nhận vượt, cho phép: phần dư là khoản nhận trước', { soTien: 500_000, choPhepDu: true }],
  ['nhan-khong-co', 'Số tiền làm tròn còn 0: chặn', { soTien: 0.4 }],
]) {
  chay(id, mo_ta, 'gt_receive_', DT_DATA, p, (ctx, kho) => {
    const truoc = kho.ThanhToan.length;
    ctx.gt_receive_(USER, { maDT: 'DT001', ngay: '2026-10-01', ...p });
    return kho.ThanhToan.slice(truoc).map((t) => ({ MaDon: t.MaDon || '', SoTien: t.SoTien }));
  });
}

// ── Trùng số điện thoại ─────────────────────────────────────────────
const DS_NGT = [
  { MaNGT: 'GT0001', HoTen: 'A', SDT: '0901 000 001' },
  { MaNGT: 'GT0002', HoTen: 'B', SDT: '+84 901 000 001' },
  { MaNGT: 'GT0003', HoTen: 'C', SDT: '0901000003, 0901000004' },
];
for (const [id, mo_ta, sdt, lien_he] of [
  ['sdt-dau-tien', 'Trùng SĐT (dạng 84): lấy người đầu tiên chưa gắn', '0901000001', []],
  ['sdt-da-gan', 'Người đã gắn liên hệ khác thì bỏ qua', '0901000001', [{ MaLH: 'LH00001', MaNGT: 'GT0001' }]],
  ['sdt-nhieu-so', 'Chỉ so số đầu tiên trong ô', '0901000004', []],
  ['sdt-ngan', 'Số quá ngắn: không khớp', '12345', []],
]) {
  chay(id, mo_ta, 'lk_ngtByPhone_', { NguoiGioiThieu: DS_NGT, LienHe: lien_he }, { sdt }, (ctx) => ctx.lk_ngtByPhone_(sdt)?.MaNGT ?? null); // prettier-ignore
}

// ── don_save_: mức hoa hồng NCC của dòng "NCC thu trực tiếp" ─────────
for (const [id, mo_ta, t] of [
  ['muc-nhap-tay', 'Mức nhập tay thắng dịch vụ và đối tác', { nhap: '12%', dich_vu: '10%', doi_tac: '7%' }],
  ['muc-giu-dong-cu', 'Sửa đơn, cùng dịch vụ và nhà cung cấp: giữ mức của dòng', { cu: { muc: '15%', ncc: 'DT001' }, dich_vu: '10%', doi_tac: '7%' }], // prettier-ignore
  ['muc-doi-ncc', 'Sửa đơn, đổi nhà cung cấp: không giữ mức cũ', { cu: { muc: '15%', ncc: 'DT002' }, doi_tac: '7%' }],
  ['muc-dong-cu-trong', 'Dòng cũ chưa có mức: lấy tiếp', { cu: { muc: '', ncc: 'DT001' }, doi_tac: '7%' }],
  ['muc-dich-vu', 'Dịch vụ thắng đối tác', { dich_vu: '10%', doi_tac: '7%' }],
  ['muc-doi-tac', 'Dịch vụ không khai: lấy mức của đối tác', { doi_tac: '7%' }],
  ['muc-doi-tac-so-tien', 'Mức của đối tác là số tiền', { doi_tac: '150.000' }],
  ['muc-trong', 'Không nơi nào khai: để trống, hoa hồng 0', {}],
  ['muc-doi-tac-sai', 'Mức của đối tác sai dạng: chặn', { doi_tac: 'mười phần trăm' }],
]) {
  const du_lieu = {
    CH_DichVu: [{ MaDV: 'DV001', TenDV: 'Dịch vụ', DonGia: 1_000_000, MaDT: 'DT001', CachBan: GT, HHGioiThieu: t.dich_vu ?? '' }], // prettier-ignore
    DoiTac: [{ MaDT: 'DT001', TenDT: 'NCC Mẫu', HHGioiThieu: t.doi_tac ?? '' }, { MaDT: 'DT002', TenDT: 'NCC Khác' }],
    DonHang: t.cu ? [don('DH1', { MaNGT: '' })] : [],
    ChiTietDon: t.cu ? [dong('CTD1', 'DH1', { MaDV: 'DV001', CachBan: GT, MaDT: t.cu.ncc, HHNCC_Muc: t.cu.muc, DonGia: 1_000_000 })] : [], // prettier-ignore
  };
  const ln = { MaDV: 'DV001', SoLuong: 1, MaDT: 'DT001', ...(t.cu ? { ID: 'CTD1' } : {}), ...(t.nhap ? { HHNCC_Muc: t.nhap } : {}) }; // prettier-ignore
  chay(id, mo_ta, 'don_save_', du_lieu, t, (ctx, kho) => {
    ctx.can_ = () => true;
    // Mảng, đơn đối tác gửi và cảnh báo trùng của đơn mới không thuộc golden này.
    for (const f of ['mang_only_', 'mang_', 'dtg_checkHead_', 'link_dupCheck_']) ctx[f] = () => '';
    for (const f of ['kh_kichHoat_', 'sale_syncAssets_', 'sale_assetRemove_', 'link_afterOrder_', 'ncc_notifyNew_', 'don_get_', 'don_recalc_']) ctx[f] = () => null; // prettier-ignore
    ctx.don_recalc_ = (ma) => kho.DonHang.find((d) => d.MaDon === ma);
    ctx.don_save_(USER, { ...(t.cu ? { MaDon: 'DH1' } : { MaKH: 'KH0001' }), ChiTiet: [ln] });
    const l = kho.ChiTietDon.at(-1);
    return l ? { HHNCC_Muc: l.HHNCC_Muc, HHNCC: l.HHNCC } : null;
  });
}

const ra = resolve(GOC, 'docs/input/golden/hoa-hong');
mkdirSync(ra, { recursive: true });
const ma = Object.fromEntries(
  nguon.file.filter((f) => ['Sales.js', 'Leads.js'].includes(f.ten)).map((f) => [f.ten, `sha256:${f.sha256.slice(0, 16)}`]), // prettier-ignore
);
writeFileSync(
  resolve(ra, 'vector.jsonl'),
  `${[{ nguon: ma, so_vector: vectors.length }, ...vectors].map((v) => JSON.stringify(v)).join('\n')}\n`,
  'utf8',
);
console.log(`${vectors.length} vector`);
for (const v of vectors) console.log(v.id, JSON.stringify(v.ket_qua));
