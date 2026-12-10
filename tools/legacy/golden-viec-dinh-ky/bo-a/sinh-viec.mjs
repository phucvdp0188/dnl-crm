// G1–G4, G14: kỳ và hạn của mẫu, điều kiện áp dụng, dịch vụ hiệu lực, kế hoạch sinh việc, bước nhập liệu.
import {
  buoc,
  cai_dat,
  DICH_VU,
  dv_khach,
  kb,
  khach,
  loai_ct,
  mau,
  ngay_le,
  NHAN_VIEN,
  viec,
} from './chung.mjs';

const LE = [ngay_le('2026-04-30'), ngay_le('2026-05-01'), ngay_le('2027-01-01')];

// ---- G1 tpl_period_ ----
const g1 = (id, mo_ta, o, ngay, { force = false, le = LE } = {}) =>
  kb(id, mo_ta, 'tpl_period_', { CH_DanhMuc: le }, { mau: mau('M01', o), ngay, force }, (c, a) =>
    c.tpl_period_(a.mau, a.ngay, a.force),
  );

const G1 = [
  g1('G1-01', 'Tháng, hạn ngày 20 rơi Chủ nhật → thứ Hai', {}, '2026-12-01'),
  g1('G1-02', 'Tháng 1 → kỳ tháng 12 năm trước', {}, '2027-01-05'),
  g1('G1-03', 'HanNgay 31 trong tháng 2 năm thường', { HanNgay: 31 }, '2026-02-02'),
  g1('G1-04', 'HanNgay 31 trong tháng 2 năm nhuận', { HanNgay: 31 }, '2028-02-02'),
  g1('G1-05', 'HanCongThang 1 kẹp cuối tháng', { HanNgay: 31, HanCongThang: 1 }, '2026-01-05'),
  g1('G1-06', 'HanCongThang 2 qua năm', { HanCongThang: 2 }, '2026-11-02'),
  g1('G1-07', 'Chưa tới ngày sinh việc', { NgaySinh: 15 }, '2026-12-14'),
  g1('G1-08', 'Đúng ngày sinh việc', { NgaySinh: 15 }, '2026-12-15'),
  g1('G1-09', 'Chưa tới ngày nhưng ép sinh', { NgaySinh: 15 }, '2026-12-01', { force: true }),
  g1('G1-10', 'HanNgay trống → 28', { HanNgay: '' }, '2026-11-02'),
  g1('G1-11', 'HanNgay 0 → 28', { HanNgay: 0 }, '2026-11-02'),
  g1('G1-12', 'Hạn 30/4 kèm 1/5 và cuối tuần', { HanNgay: 30 }, '2026-04-01'),
  g1('G1-13', 'Ngày lễ lưu kèm giờ không được nhận khi lùi hạn', { HanNgay: 21 }, '2026-12-01', {
    le: [ngay_le('2026-12-21 00:00:00')],
  }),
  g1('G1-14', 'Quý: tháng 1 → Q4 năm trước', { ChuKy: 'Quý', HanNgay: 31 }, '2027-01-04'),
  g1('G1-15', 'Quý: tháng 4 → Q1', { ChuKy: 'Quý', HanNgay: 30 }, '2026-04-06'),
  g1('G1-16', 'Quý: tháng 7 → Q2, hạn cộng 1 tháng', { ChuKy: 'Quý', HanCongThang: 1 }, '2026-07-01'),
  g1('G1-17', 'Quý: tháng 10 → Q3', { ChuKy: 'Quý' }, '2026-10-01'),
  g1('G1-18', 'Quý: tháng giữa quý không sinh dù ép', { ChuKy: 'Quý' }, '2026-02-10', { force: true }),
  g1('G1-19', 'Năm: ThangSinh trống = tháng 1', { ChuKy: 'Năm', HanNgay: 31, HanCongThang: 2 }, '2027-01-04'),
  g1('G1-20', 'Năm: ThangSinh 3, HanNgay 31 → 31/03', { ChuKy: 'Năm', ThangSinh: 3, HanNgay: 31 }, '2027-03-01'),
  g1('G1-21', 'Năm: không đúng tháng sinh', { ChuKy: 'Năm', ThangSinh: 3 }, '2027-04-01', { force: true }),
  g1('G1-22', 'Sự vụ không sinh định kỳ', { ChuKy: 'Sự vụ' }, '2026-12-01'),
  g1('G1-23', 'Chu kỳ lạ (1 lần) không sinh', { ChuKy: '1 lần' }, '2026-12-01'),
  g1('G1-24', 'Hạn 31/01 rơi Chủ nhật → 01/02', { HanNgay: 31 }, '2027-01-04'),
];

// ---- G3 kh_activeServices_ ----
const g3 = (id, mo_ta, dv, ngay) =>
  kb(id, mo_ta, 'kh_activeServices_', { KH_DichVu: dv }, { maKH: 'KH0001', ngay }, (c, a) =>
    c.kh_activeServices_(a.maKH, a.ngay).map((s) => s.ID),
  );
const MOT = (o) => [dv_khach('KH0001', 'KT01', { ID: 'S1', ...o })];
const G3 = [
  g3('G3-01', 'Đang dùng, không giới hạn', MOT({ TuNgay: '', DenNgay: '' }), '2026-11-30'),
  g3('G3-02', 'Tạm dừng bị loại', MOT({ TrangThai: 'Tạm dừng' }), '2026-11-30'),
  g3('G3-03', 'Trạng thái Đã thanh lý không bị loại theo trạng thái', MOT({ TrangThai: 'Đã thanh lý' }), '2026-11-30'),
  g3('G3-04', 'Hết hạn ngày 15 trong tháng vẫn tính (Q3)', MOT({ DenNgay: '2026-11-15' }), '2026-11-30'),
  g3('G3-05', 'Hết hạn ngày 01 trong tháng vẫn tính', MOT({ DenNgay: '2026-11-01' }), '2026-11-30'),
  g3('G3-06', 'Hết hạn cuối tháng trước thì không', MOT({ DenNgay: '2026-10-31' }), '2026-11-30'),
  g3('G3-07', 'Bắt đầu ngày 20 vẫn tính ở cuối tháng', MOT({ TuNgay: '2026-11-20' }), '2026-11-30'),
  g3('G3-08', 'Bắt đầu sau ngày tham chiếu', MOT({ TuNgay: '2026-12-01' }), '2026-11-30'),
];

// ---- G2 tpl_match_ ----
const g2 = (id, mo_ta, tpl, kh, dv = [dv_khach('KH0001')], periodEnd = '2026-11-30') =>
  kb(
    id,
    mo_ta,
    'tpl_match_',
    { KH_DichVu: dv },
    { mau: mau('M01', tpl), khach: khach('KH0001', kh), periodEnd },
    (c, a) => c.tpl_match_(a.mau, a.khach, a.periodEnd),
  );
const G2 = [
  g2('G2-01', 'Mẫu không điều kiện', {}, {}),
  g2('G2-02', 'Khách tạm dừng', {}, { TrangThai: 'Tạm dừng' }),
  g2('G2-03', 'Khách ngừng', {}, { TrangThai: 'Ngừng' }),
  g2('G2-04', 'Bắt đầu hợp tác sau cuối kỳ', {}, { NgayBatDau: '2026-12-01' }),
  g2('G2-05', 'Bắt đầu đúng cuối kỳ', {}, { NgayBatDau: '2026-11-30' }),
  g2('G2-06', 'Không có ngày bắt đầu', {}, { NgayBatDau: '' }),
  g2('G2-07', 'Sai kỳ kê khai', { ApDung_KyKeKhai: 'Quý' }, {}),
  g2('G2-08', 'Đúng kỳ kê khai', { ApDung_KyKeKhai: 'Quý' }, { KyKeKhaiThue: 'Quý' }),
  g2('G2-09', 'Cần lao động mà khách không có', { ApDung_LaoDong: 'Có' }, { CoLaoDong: 'Không' }),
  g2('G2-10', 'Cần lao động, khách chưa ghi', { ApDung_LaoDong: 'Có' }, { CoLaoDong: '' }),
  g2('G2-11', 'Lĩnh vực trong danh sách (phân tách ; và ,)', { ApDung_LinhVuc: 'Sản xuất; Dịch vụ,Vận tải' }, {}),
  g2('G2-12', 'Khách thiếu lĩnh vực khi mẫu yêu cầu', { ApDung_LinhVuc: 'Dịch vụ' }, { LinhVuc: '' }),
  g2('G2-13', 'Có một trong các dịch vụ yêu cầu', { ApDung_DichVu: 'KT01,BH01' }, {}),
  g2('G2-14', 'Không có dịch vụ yêu cầu', { ApDung_DichVu: 'BH01' }, {}),
  g2('G2-15', 'Dịch vụ hết trước tháng tham chiếu', { ApDung_DichVu: 'KT01' }, {}, [
    dv_khach('KH0001', 'KT01', { DenNgay: '2026-10-31' }),
  ]),
];

// ---- G4 task_plan_ / task_generate_ ----
const LOAI_CT = ['Hóa đơn đầu vào', 'Bảng lương', 'Tờ khai hải quan', 'Phiếu nhập/xuất kho'].map(loai_ct);
const nen = () => ({
  NguoiDung: NHAN_VIEN,
  CH_DichVu: DICH_VU,
  CH_DanhMuc: [...LE, ...LOAI_CT, cai_dat('BangViec_CauHinh', { pmktMau: 'M09', pmktTu: '2026-11' })],
  KhachHang: [
    khach('KH0001'),
    khach('KH0002', { LinhVuc: 'Thương mại - Có XNK', CoLaoDong: 'Không', NV_PhuTrach: 'ND005' }),
    khach('KH0003', { TrangThai: 'Tạm dừng' }),
    khach('KH0004', { NgayBatDau: '2026-12-15' }),
  ],
  KH_DichVu: [dv_khach('KH0001'), dv_khach('KH0002'), dv_khach('KH0003')],
  CH_MauCongViec: [
    mau('M01', { TenViec: 'Nhận chứng từ', ApDung_DichVu: 'KT01', HanNgay: 10, Checklist: 'Nhận\n\n  Kiểm tra  ' }),
    mau('M02', { TenViec: 'Tờ khai thuế GTGT tháng', LoaiBC: 'Thuế GTGT', ApDung_KyKeKhai: 'Tháng', UuTien: 'Cao' }),
    mau('M09', { TenViec: 'Nhập liệu PMKT', ApDung_DichVu: 'KT01', HanNgay: 15, DanhMuc: 'Kế toán' }),
    mau('M10', { TenViec: 'Đầu việc riêng', ApDung_DichVu: 'KT01' }),
    mau('M11', { TenViec: 'Mẫu đã tắt', KichHoat: 'Không' }),
    mau('M12', { TenViec: 'Báo cáo năm', ChuKy: 'Năm', LoaiBC: 'BCTC', HanNgay: 31, HanCongThang: 2 }),
  ],
});

const rut_ke_hoach = (p) => ({
  viec: p.newTasks.map((x) => x.t),
  chung_tu: p.newCT,
  bo_qua: p.skip,
});
const g4 = (id, mo_ta, sua, ngay, opt = {}) => {
  const du_lieu = nen();
  sua(du_lieu);
  return kb(id, mo_ta, 'task_plan_', du_lieu, { ngay, opt }, (c, a) =>
    rut_ke_hoach(c.task_plan_(a.ngay, c.task_optNorm_('', a.opt))),
  );
};
const da_co = (trang_thai, o = {}) => (d) => {
  d.CongViec = [viec('CV000001', { MaKH: 'KH0001', MaMau: 'M01', Ky: '2026-11', TrangThai: trang_thai, ...o })];
};

const G4 = [
  g4('G4-01', 'Tháng 12/2026: sinh cho khách đang hợp tác', () => {}, '2026-12-01'),
  g4('G4-02', 'Tháng 1: thêm mẫu năm', () => {}, '2027-01-04'),
  g4('G4-03', 'Đã có việc đang làm', da_co('Đang làm'), '2026-12-01', { mau: ['M01'] }),
  g4('G4-04', 'Việc đã hủy vẫn chặn sinh lại (Q5)', da_co('Hủy'), '2026-12-01', { mau: ['M01'] }),
  g4('G4-05', 'Việc tạo tay cùng kỳ, không có mã mẫu', da_co('Đang làm', { MaMau: '' }), '2026-12-01', {
    mau: ['M01'],
  }),
  g4('G4-06', 'Chỉ khách được chỉ định cho đầu việc (Q6)', (d) => {
    d.CH_DanhMuc = [...LE, cai_dat('BangViec_CauHinh', { chiKhach: { M10: ['KH0002'] } })];
  }, '2026-12-01', { mau: ['M10'] }),
  g4('G4-07', 'Việc nhập liệu trước tháng bắt đầu bị bỏ qua', (d) => {
    d.CH_DanhMuc = [...LE, cai_dat('BangViec_CauHinh', { pmktMau: 'M09', pmktTu: '2026-12' })];
  }, '2026-12-01', { mau: ['M09'] }),
  g4('G4-08', 'Lọc theo nhân viên phụ trách', () => {}, '2026-12-01', { nv: 'ND005' }),
  g4('G4-09', 'Chứng từ đã có không tạo lại', (d) => {
    d.HoSoChungTu = [{ ID: 'CT000001', MaKH: 'KH0001', Ky: '2026-11', LoaiChungTu: 'Hóa đơn đầu vào' }];
  }, '2026-12-01', { mau: ['M01'] }),
  g4('G4-10', 'Mẫu sinh chứng từ đổi theo cài đặt', (d) => {
    d.CH_DanhMuc = [...LE, ...LOAI_CT, cai_dat('MauSinhChecklist', 'M02')];
  }, '2026-12-01', { mau: ['M01', 'M02'] }),
  g4('G4-11', 'Quy tắc chứng từ riêng của khách (thêm, bỏ)', (d) => {
    d.KhachHang[0].BoChungTu = JSON.stringify({ them: ['Tờ khai hải quan'], bo: ['Hóa đơn đầu vào'] });
  }, '2026-12-01', { mau: ['M01'], khs: ['KH0001'] }),
  kb('G4-12', 'Sinh việc rồi chạy lại: lần hai rỗng, phiếu báo cáo gắn việc', 'task_generate_', nen(), { ngay: '2026-12-01' }, (c, a) => {
    const lan1 = c.task_generate_(a.ngay);
    const bao_cao = c.db_all_('BaoCao').map((b) => ({ ...b }));
    c._MEMO = {};
    const lan2 = c.task_generate_(a.ngay);
    return { lan1, lan2, bao_cao };
  }),
];

// ---- ct_ruleOk_ ----
const ct = (id, mo_ta, rule, kh) =>
  kb(id, mo_ta, 'ct_ruleOk_', {}, { rule, khach: khach('KH0001', kh) }, (c, a) => c.ct_ruleOk_(a.rule, a.khach));
const CT = [
  ct('G4-CT-01', 'Không có quy tắc', null, {}),
  ct('G4-CT-02', 'Khách chưa ghi lĩnh vực → áp tất cả', { lv: ['Sản xuất'], dk: '' }, { LinhVuc: '' }),
  ct('G4-CT-03', 'XNK theo cờ', { lv: [], dk: 'XNK' }, { CoXNK: 'Có' }),
  ct('G4-CT-04', 'XNK theo tên lĩnh vực', { lv: [], dk: 'XNK' }, { LinhVuc: 'Thương mại - Có XNK' }),
  ct('G4-CT-05', 'XNK: không cờ, không thuộc', { lv: [], dk: 'XNK' }, {}),
  ct('G4-CT-06', 'XNK theo danh sách lĩnh vực', { lv: ['Dịch vụ'], dk: 'XNK' }, {}),
  ct('G4-CT-07', 'Lao động: khách ghi Không', { lv: [], dk: 'LD' }, { CoLaoDong: 'Không' }),
  ct('G4-CT-08', 'Lao động: khách chưa ghi → vẫn áp', { lv: [], dk: 'LD' }, { CoLaoDong: '' }),
  ct('G4-CT-09', 'Lĩnh vực không thuộc', { lv: ['Sản xuất'], dk: '' }, {}),
];

// ---- G14 bước nhập liệu ----
const g14 = (id, mo_ta, kh, ky, { cfg = {}, tk } = {}) =>
  kb(
    id,
    mo_ta,
    'bv_stepsFor_',
    {
      CH_DanhMuc: [cai_dat('BangViec_CauHinh', cfg)],
      CH_MauCongViec: [mau('M09', { TenViec: 'Nhập liệu PMKT' })],
      PMKT_ThongTin: tk === undefined ? [] : [{ ID: 'PM00001', MaKH: 'KH0001', TaiKhoan: tk }],
    },
    { khach: khach('KH0001', kh), ky },
    (c, a) => c.bv_stepsFor_(a.khach, a.ky),
  );
const G14 = [
  g14('G14-01', 'Dịch vụ, có lao động, tháng thường', {}, '2026-11'),
  g14('G14-02', 'Sản xuất, cuối quý: kiểm kê và kết xuất theo mặc định', { LinhVuc: 'Sản xuất' }, '2026-12'),
  g14('G14-03', 'Không lao động', { CoLaoDong: 'Không' }, '2026-11'),
  g14('G14-04', 'Kê khai quý: kết xuất chỉ cuối quý', { KyKeKhaiThue: 'Quý' }, '2026-09'),
  g14('G14-05', 'Kết xuất theo năm', { KyKetXuat: 'Năm' }, '2026-12'),
  g14('G14-06', 'Kết xuất theo yêu cầu', { KyKetXuat: 'Theo yêu cầu' }, '2026-12'),
  g14('G14-07', 'Kiểm kê hằng tháng', { LinhVuc: 'Ăn uống', KyKiemKe: 'Tháng' }, '2026-11'),
  g14('G14-08', 'Thêm và bỏ riêng của khách', {
    NhapLieuRieng: JSON.stringify({ them: ['Tính giá thành'], bo: ['Lương nhân viên'] }),
  }, '2026-11'),
  g14('G14-09', 'Khai tài khoản: bước gắn tài khoản theo tài khoản dùng', { LinhVuc: 'Dịch vụ' }, '2026-12', {
    tk: '111, 112; 1561 2141 3341',
  }),
  g14('G14-10', 'Khai tài khoản rỗng → theo quy tắc cũ', { LinhVuc: 'Sản xuất' }, '2026-11', { tk: '' }),
  g14('G14-11', 'Bước đã tắt và bước tự đặt trong cấu hình', {}, '2026-11', {
    cfg: { buoc: [{ t: 'Bước A', lv: [], dk: '' }, { t: 'Bước B', bat: false }, { t: '', lv: [] }, { t: 'Bước C', lv: ['Sản xuất'] }] },
  }),
  kb(
    'G14-12',
    'Checklist việc nhập liệu sinh theo khách; mẫu khác giữ checklist mẫu',
    'bv_checklistFor_',
    { CH_DanhMuc: [cai_dat('BangViec_CauHinh', { pmktMau: 'M09' })], CH_MauCongViec: [mau('M09'), mau('M01')] },
    { khach: khach('KH0001'), ky: '2026-11' },
    (c, a) => ({
      pmkt: c.bv_checklistFor_({ MaMau: 'M09' }, a.khach, { ky: a.ky }),
      khac: c.bv_checklistFor_({ MaMau: 'M01' }, a.khach, { ky: a.ky }),
      ky_quy: c.bv_checklistFor_({ MaMau: 'M09' }, a.khach, { ky: '2026-Q4' }),
      mau_tu_dong: c.cl_fromLines_(`${'x'.repeat(3)}\n  y  \n\n`),
      tien_do: c.cl_progress_(buoc(['a', true], ['b', false], ['c', false])),
    }),
  ),
];

export const KICH_BAN_SINH_VIEC = [...G1, ...G3, ...G2, ...G4, ...CT, ...G14];
