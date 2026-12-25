// Sinh vector golden báo cáo công việc và bàn giao (K23) bằng CHÍNH mã cũ `StaffOps.js`, `Handover.js`
// (chỉ đọc) trong node:vm.
// Chạy: TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-bao-cao-ban-giao/sinh.mjs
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
const HOM_NAY = '2026-12-25';
const nguon = doc_nguon();
const them = ['StaffOps.js', 'Assets.js'].map((ten) => ({
  ten,
  ma: readFileSync(join(thu_muc_ma_cu(), ten), 'utf8'),
}));

function moi_truong(du_lieu, hom_nay = HOM_NAY) {
  const { ctx, kho, goi } = tao_moi_truong({ du_lieu: structuredClone(du_lieu), hom_nay, nguon });
  for (const f of them) runInContext(f.ma, ctx, { filename: f.ten });
  const thu = [];
  Object.assign(ctx, {
    today_: () => hom_nay,
    nowStr_: () => `${hom_nay} 06:00:00`,
    db_allLT_: (t) => ctx.db_all_(t),
    isStaff_: (u) => !!u && u.VaiTro !== 'Khách hàng' && u.VaiTro !== 'Nhà cung cấp',
    sendMail_: (den, tieu_de, noi_dung) => thu.push({ den, tieu_de, noi_dung }),
  });
  return { ctx, kho, goi, thu };
}

const vectors = [];
function chay(id, ham, du_lieu, args, fn, hom_nay) {
  const m = moi_truong(du_lieu, hom_nay);
  let ket_qua;
  try {
    ket_qua = JSON.parse(JSON.stringify(fn(m.ctx, m) ?? null));
  } catch (e) {
    ket_qua = { loi: String(e?.message ?? e) };
  }
  vectors.push({ id, ham, du_lieu, args, ...(hom_nay ? { hom_nay } : {}), ket_qua });
}

// ── Kỳ ──────────────────────────────────────────────────────────────
const KY = [
  ['Tuần', '2026-W40'], ['Tuần', '2026-W1'], ['Tuần', '2026-W53'], ['Tuần', '2027-W01'],
  ['Tuần', '2026-W54'], ['Tuần', '2026-W00'], ['Tháng', '2026-02'], ['Tháng', '2028-02'],
  ['Tháng', '2026-13'], ['Quý', '2026-Q1'], ['Quý', '2026-Q4'], ['Quý', '2026-Q5'],
  ['Năm', '2026'], ['Năm', '26'],
]; // prettier-ignore
for (const [loai, ky] of KY) {
  chay(`ky-${loai}-${ky}`, 'nv_range_', {}, { loai, ky }, (c) => c.nv_range_(loai, ky));
}
for (const d of ['2026-12-25', '2027-01-01', '2027-01-04', '2026-01-01', '2024-12-30', '2026-03-31', '2026-09-01']) {
  chay(`goi-y-${d}`, 'nv_kyGoiY_', {}, { d }, (c) => c.nv_kyGoiY_(d));
} // prettier-ignore
for (const [loai, ky] of [['Tuần', '2026-W05'], ['Tháng', '2026-09'], ['Quý', '2026-Q3'], ['Năm', '2026']]) {
  chay(`nhan-${loai}-${ky}`, 'nv_kyText_', {}, { loai, ky }, (c) => c.nv_kyText_(loai, ky));
} // prettier-ignore

// ── Số liệu nhân viên và bàn giao ──────────────────────────────────
const cv = (MaCV, o) => ({
  MaCV, MaKH: 'KH1', TieuDe: `Việc ${MaCV}`, DanhMuc: 'Thuế', NguoiThucHien: 'NV1', NguoiPhoiHop: '',
  NguoiGiamSat: '', TrangThai: 'Đang làm', TienDo: 0, HanXuLy: '2026-09-20', NgayTao: '2026-09-01',
  NgayHoanThanh: '', ...o, // prettier-ignore
});
const bc = (MaBC, o) => ({
  MaBC, MaKH: 'KH1', LoaiBC: 'Tờ khai GTGT', Ky: '2026-08', NguoiLap: 'NV1', NgayLap: '2026-09-02',
  HanNop: '2026-09-20', TrangThai: 'Đang lập', NgayNopCQ: '', NgayXacNhan: '', NgayChapNhan: '', ...o, // prettier-ignore
});
const DL = {
  NguoiDung: [
    { MaND: 'NV1', HoTen: 'Nhân viên một', VaiTro: 'Nhân viên' },
    { MaND: 'NV2', HoTen: 'Nhân viên hai', VaiTro: 'Nhân viên' },
  ],
  KhachHang: [
    { MaKH: 'KH1', TenDN: 'Công ty Một', MST: '0312345678', TinhTrang: 'Đang hoạt động', TrangThai: 'Đang hợp tác', KyKeKhaiThue: 'Tháng', NV_PhuTrach: 'NV1' }, // prettier-ignore
    { MaKH: 'KH2', TenDN: 'Công ty Hai', MST: '0100000001', TinhTrang: 'Đang hoạt động', TrangThai: 'Tạm dừng', KyKeKhaiThue: 'Quý', NV_PhuTrach: 'NV1' }, // prettier-ignore
    { MaKH: 'KH3', TenDN: 'Công ty Ba', MST: '0100000002', TrangThai: 'Đang hợp tác', NV_PhuTrach: 'NV2' }, // prettier-ignore
  ],
  CongViec: [
    cv('CV01', { TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-09-10' }),
    cv('CV02', { TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-09-25', HanXuLy: '2026-09-20', DanhMuc: '' }),
    cv('CV03', { TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-09-05', HanXuLy: '' }),
    cv('CV04', { TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-10-02', NgayTao: '2026-09-28' }),
    cv('CV05', { TrangThai: 'Hoàn thành', NgayHoanThanh: '' }),
    cv('CV06', { TrangThai: 'Đang làm', HanXuLy: '2026-09-30', TienDo: 40 }),
    cv('CV07', { TrangThai: 'Chưa bắt đầu', HanXuLy: '2026-09-29', NgayTao: '2026-08-15', MaKH: 'KH2' }),
    cv('CV08', { TrangThai: 'Đang làm', HanXuLy: '' }),
    cv('CV09', { TrangThai: 'Hủy', NgayHoanThanh: '2026-09-09' }),
    cv('CV10', { TrangThai: 'Đang làm', NgayTao: '2026-10-05' }),
    cv('CV11', { NguoiThucHien: 'NV2', NguoiPhoiHop: 'NV1', TrangThai: 'Đang làm' }),
    cv('CV12', { NguoiThucHien: 'NV2', NguoiPhoiHop: 'NV1', TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-08-01' }),
    cv('CV13', { NguoiThucHien: 'NV2', NguoiPhoiHop: 'NV1', TrangThai: 'Hủy', NgayHoanThanh: '2026-09-15' }),
    cv('CV14', { NguoiThucHien: 'NV2', NguoiGiamSat: 'NV1', TrangThai: 'Đang làm' }),
    cv('CV15', { NguoiThucHien: 'NV2', NguoiGiamSat: 'NV1', TrangThai: 'Hoàn thành' }),
  ],
  BaoCao: [
    bc('BC01', { NgayNopCQ: '2026-09-18', TrangThai: 'Hoàn tất' }),
    bc('BC02', { NgayNopCQ: '2026-09-19', TrangThai: 'Chờ chấp nhận' }),
    bc('BC03', { TrangThai: 'Hoàn tất', NgayNopCQ: '2026-08-30', NgayChapNhan: '2026-09-03' }),
    bc('BC04', { TrangThai: 'Nháp', NgayLap: '2026-10-01' }),
    bc('BC05', { TrangThai: 'Trả về', MaKH: 'KH2' }),
    bc('BC06', { NguoiLap: 'NV2' }),
  ],
  ThanhToan: [
    { MaTT: 'PT1', NguoiThu: 'NV1', NgayTT: '2026-09-01', SoTien: 1000000, Loai: 'Thu', DoiTuong: 'Khách hàng' }, // prettier-ignore
    { MaTT: 'PT2', NguoiThu: 'NV1', NgayTT: '2026-09-30', SoTien: 500000, Loai: 'Thu', DoiTuong: '' },
    { MaTT: 'PT3', NguoiThu: 'NV1', NgayTT: '2026-09-15', SoTien: 200000, Loai: 'Chi', DoiTuong: 'Khách hàng' }, // prettier-ignore
    { MaTT: 'PT4', NguoiThu: 'NV1', NgayTT: '2026-09-15', SoTien: 900000, Loai: 'Thu', DoiTuong: 'Đối tác' }, // prettier-ignore
    { MaTT: 'PT5', NguoiThu: 'NV1', NgayTT: '2026-10-01', SoTien: 700000, Loai: 'Thu', DoiTuong: 'Khách hàng' }, // prettier-ignore
    { MaTT: 'PT6', NguoiThu: 'NV2', NgayTT: '2026-09-02', SoTien: 800000, Loai: 'Thu', DoiTuong: 'Khách hàng' }, // prettier-ignore
  ],
  CongNo: [
    { MaCN: 'CN1', MaKH: 'KH1', ConLai: 2000000 },
    { MaCN: 'CN2', MaKH: 'KH1', ConLai: 0 },
    { MaCN: 'CN3', MaKH: 'KH2', ConLai: 300000 },
    { MaCN: 'CN4', MaKH: 'KH3', ConLai: 999000 },
  ],
  HoSoChungTu: [
    { ID: '1', MaKH: 'KH1', Ky: '2026-08', TrangThai: 'Chưa nhận' },
    { ID: '2', MaKH: 'KH1', Ky: '2026-09', TrangThai: 'Thiếu' },
    { ID: '3', MaKH: 'KH2', Ky: '2026-10', TrangThai: 'Chưa nhận' },
    { ID: '4', MaKH: 'KH2', Ky: '2026-08', TrangThai: 'Đã nhận' },
    { ID: '5', MaKH: 'KH3', Ky: '2026-08', TrangThai: 'Chưa nhận' },
  ],
  ChuKySo: [
    { MaCKS: 'C1', MaKH: 'KH1', NguoiGiuToken: 'Văn phòng' },
    { MaCKS: 'C2', MaKH: 'KH1', NguoiGiuToken: 'Khách giữ' },
    { MaCKS: 'C3', MaKH: 'KH2', NguoiGiuToken: '' },
  ],
  TaiKhoanKH: [{ ID: '1', MaKH: 'KH1' }],
};
for (const [ten, tu, den] of [['thang', '2026-09-01', '2026-09-30'], ['tuan', '2026-09-28', '2026-10-04'], ['nam', '2026-01-01', '2026-12-31'], ['rong', '2025-01-01', '2025-01-31']]) {
  chay(`stats-${ten}`, 'nv_stats_', DL, { maND: 'NV1', tu, den }, (c) => c.nv_stats_('NV1', tu, den));
  chay(`bgstats-${ten}`, 'bgnv_stats_', DL, { maND: 'NV1', tu, den }, (c) => c.bgnv_stats_('NV1', tu, den));
} // prettier-ignore

// ── Danh mục bàn giao hồ sơ ────────────────────────────────────────
chay('mau-mac-dinh', 'bgkh_mauMacDinh_', {}, {}, (c) => c.bgkh_mauMacDinh_());

const HS = {
  KhachHang: [
    { MaKH: 'KH1', TenDN: 'Công ty Một', GiayPhepKD: 'Giấy phép.pdf :: https://vi.du/1\nPhụ lục.pdf :: https://vi.du/2' }, // prettier-ignore
    { MaKH: 'KH2', TenDN: 'Công ty Hai', GiayPhepKD: '' },
  ],
  CH_MauBanGiao: [],
  BaoCao: [
    ...['2025-11', '2025-12', '2026-01', '2026-02', '2026-03'].map((Ky, i) => ({ MaBC: `B${i}`, MaKH: 'KH1', LoaiBC: 'Tờ khai GTGT', Ky, TrangThai: 'Hoàn tất' })), // prettier-ignore
    { MaBC: 'Q1', MaKH: 'KH1', LoaiBC: 'BCTC', Ky: '2025', TrangThai: 'Hoàn tất' },
    { MaBC: 'Q2', MaKH: 'KH1', LoaiBC: 'Tờ khai TNCN', Ky: '2026-Q1', TrangThai: 'Hoàn tất' },
    { MaBC: 'X1', MaKH: 'KH1', LoaiBC: 'Tờ khai GTGT', Ky: '2026-04', TrangThai: 'Đang lập' },
    { MaBC: 'X2', MaKH: 'KH2', LoaiBC: 'Tờ khai GTGT', Ky: '2026-01', TrangThai: 'Hoàn tất' },
  ],
  HoSoChungTu: [
    { ID: '1', MaKH: 'KH1', Ky: '2026-01', LoaiChungTu: 'Sổ phụ ngân hàng', TrangThai: 'Đã nhận' },
    { ID: '2', MaKH: 'KH1', Ky: '2026-02', LoaiChungTu: 'Sổ phụ ngân hàng', TrangThai: 'Đã nhận' },
    { ID: '3', MaKH: 'KH1', Ky: '2026-01', LoaiChungTu: 'Hóa đơn đầu vào', TrangThai: 'Đã nhận' },
    { ID: '4', MaKH: 'KH1', Ky: '2026-03', LoaiChungTu: 'Hóa đơn đầu vào', TrangThai: 'Thiếu' },
  ],
  ChuKySo: [
    { MaCKS: 'C1', MaKH: 'KH1', NhaCungCap: 'VNPT', SoSerial: '123', DenNgay: '2027-03-01', NguoiGiuToken: 'Văn phòng' }, // prettier-ignore
    { MaCKS: 'C2', MaKH: 'KH1', NhaCungCap: 'Viettel', NguoiGiuToken: 'Khách giữ' },
    { MaCKS: 'C3', MaKH: 'KH1', NhaCungCap: '', SoSerial: '', DenNgay: '', NguoiGiuToken: '' },
  ],
  TaiKhoanKH: [],
  HopDong: [
    { MaHD: 'HDG00001', MaKH: 'KH1', SoHD: '01/2025/HĐKT', LoaiHD: 'Dịch vụ kế toán', TuNgay: '2025-01-01', DenNgay: '2026-12-31' }, // prettier-ignore
    { MaHD: 'HDG00002', MaKH: 'KH1', SoHD: '', LoaiHD: 'Khác', TuNgay: '', DenNgay: '' },
  ],
  HoaDonDienTu: [
    { ID: 'H1', MaKH: 'KH1', NhaCungCap: 'MISA', KyHieu: '1C26TAA', GoiSoLuong: 300, NgayMua: '2026-01-01', SoDaDungDauKy: 0, TrangThai: 'Đang dùng' }, // prettier-ignore
    { ID: 'H2', MaKH: 'KH1', NhaCungCap: 'Cũ', KyHieu: 'X', GoiSoLuong: 100, TrangThai: 'Ngừng dùng' },
  ],
  HoaDonThang: [{ ID: '1', MaKH: 'KH1', Ky: '2026-02', SoHD_DauRa: 40 }],
};
for (const [ten, maKH, tu, den] of [
  ['tat-ca', 'KH1', '', ''],
  ['khoang', 'KH1', '2026-01', '2026-03'],
  ['tu-quy', 'KH1', '2026-Q1', ''],
  ['den-nam', 'KH1', '', '2025'],
  ['trong', 'KH2', '', ''],
]) {
  chay(`goi-y-hs-${ten}`, 'bgkh_suggest_', HS, { maKH, tu, den }, (c) => c.bgkh_suggest_(maKH, tu, den)); // prettier-ignore
}

chay('dong-hs', 'bgkh_rows_', {}, { rows: [{ TenHoSo: '  ' }, { TenHoSo: 'A'.repeat(500), SoLuong: 3 }, { Nhom: 'x' }] }, (c) => // prettier-ignore
  c.bgkh_rows_([{ TenHoSo: '  ' }, { TenHoSo: 'A'.repeat(500), SoLuong: 3 }, { Nhom: 'x' }]),
);
chay('gop-ky', 'kyList_', {}, { ds: ['2026-02', '2026-01', '2026-01', '2026-Q2', '2025'] }, (c) =>
  c.kyList_(['2026-02', '2026-01', '2026-01', '2026-Q2', '2025']),
);
chay('gop-ky-nhieu', 'kyList_', {}, { ds: ['2026-05', '2026-04', '2026-03', '2026-02', '2026-01'] }, (c) => // prettier-ignore
  c.kyList_(['2026-05', '2026-04', '2026-03', '2026-02', '2026-01']),
);

// ── Ngày nhắc nộp báo cáo ──────────────────────────────────────────
const NV_NHAC = {
  NguoiDung: [{ MaND: 'NV1', HoTen: 'Một', VaiTro: 'Nhân viên', Email: 'a@vi.du' }],
};
for (const ngay of [
  '2026-09-07', '2026-09-08', '2026-09-09', '2026-09-01', '2026-09-03', '2026-10-01', '2026-10-03',
  '2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05', '2026-04-01',
]) {
  const du_lieu = { ...NV_NHAC, BaoCaoNV: [], CaiDat: [{ Ten: 'BCNV_BatBuoc', GiaTri: 'Tuần,Tháng,Quý,Năm' }] };
  chay(`nhac-${ngay}`, 'bcnv_reminders_', du_lieu, { ngay }, (c, m) => {
    c.setting_ = (ten, md) => (ten === 'BCNV_BatBuoc' ? 'Tuần,Tháng,Quý,Năm' : md);
    c.bcnv_reminders_();
    return m.thu.map((t) => t.noi_dung.split('\n')[0].replace('Bạn chưa gửi báo cáo công việc: ', ''));
  }, ngay);
} // prettier-ignore

const nguon_bam = Object.fromEntries(
  [...nguon.file.filter((f) => f.ten === 'Handover.js'), ...them].map((f) => [
    f.ten,
    `sha256:${createHash('sha256').update(f.ma, 'utf8').digest('hex').slice(0, 16)}`,
  ]),
);
const thu_muc = join(GOC, 'docs/input/golden/bao-cao-ban-giao');
mkdirSync(thu_muc, { recursive: true });
writeFileSync(
  join(thu_muc, 'vector.jsonl'),
  [
    { nguon: nguon_bam, sinh_boi: 'tools/legacy/golden-bao-cao-ban-giao/sinh.mjs' },
    ...vectors,
  ]
    .map((v) => JSON.stringify(v))
    .join('\n') + '\n',
);
console.log(`Đã ghi ${vectors.length} vector.`);
const loi = vectors.filter((v) => v.ket_qua?.loi);
console.log(loi.map((v) => `${v.id}: ${v.ket_qua.loi}`).join('\n'));
