// G7–G10, G15: cấu hình, hạn duyệt, ô và đơn vị chấm, ai duyệt, gửi duyệt / xác nhận / trả lại.
import {
  buoc,
  cai_dat,
  DICH_VU,
  dv_khach,
  kb,
  khach,
  lich_su,
  mau,
  ngay_le,
  NHAN_VIEN,
  nguoi,
  viec,
} from './chung.mjs';

const KY = '2026-12';

export const MAU_BV = [
  mau('M01', { TenViec: 'Nhận chứng từ' }),
  mau('M02', { TenViec: 'Tờ khai thuế GTGT tháng', LoaiBC: 'Thuế GTGT', ApDung_KyKeKhai: 'Tháng' }),
  mau('M03', { TenViec: 'Tờ khai thuế GTGT quý', LoaiBC: 'Thuế GTGT', ChuKy: 'Quý', ApDung_KyKeKhai: 'Quý', HanNgay: '', HanCongThang: 0 }),
  mau('M04', { TenViec: 'Hồ sơ BHXH hàng tháng' }),
  mau('M09', { TenViec: 'Nhập liệu PMKT', HanNgay: 15 }),
];

export const cau_hinh = (them = {}) => cai_dat('BangViec_CauHinh', { pmktMau: 'M09', ...them });

const nen = (them = {}) => ({
  NguoiDung: NHAN_VIEN,
  CH_DichVu: DICH_VU,
  CH_DanhMuc: [cau_hinh(), ngay_le('2027-01-01')],
  CH_MauCongViec: MAU_BV,
  KhachHang: [khach('KH0001')],
  KH_DichVu: [dv_khach('KH0001')],
  ...them,
});

// ---- Cấu hình mở rộng ----
const rut_cfg = (c) => {
  const o = c.bv_cfg_();
  const ra = {};
  for (const k of Object.keys(o)) {
    if (k === 'mauCot') continue;
    ra[k] = k === 'cot' ? o.cot.map(({ i, ...x }) => x) : o[k];
  }
  return ra;
};
const cfg = (id, mo_ta, raw, mau_viec) =>
  kb(
    id,
    mo_ta,
    'bv_cfg_',
    { CH_DanhMuc: [cai_dat('BangViec_CauHinh', raw)], CH_MauCongViec: mau_viec },
    {},
    rut_cfg,
  );

const MAU_NHIEU = [
  ...MAU_BV,
  mau('M05', { TenViec: 'Thông báo nộp thuế', ChuKy: 'Sự vụ' }),
  mau('M06', { TenViec: 'Báo cáo tình hình lao động theo năm', ChuKy: 'Năm' }),
  mau('M07', { TenViec: 'Thu phí dịch vụ hằng tháng' }),
  mau('M08', { TenViec: 'Đăng ký tăng/giảm lao động BHXH', ChuKy: 'Sự vụ' }),
  mau('M10', { TenViec: 'Dọn dẹp tủ hồ sơ' }),
  mau('M11', { TenViec: 'Tư vấn lẻ', ChuKy: 'Sự vụ' }),
  mau('M12', { TenViec: 'Mẫu tắt (quý)', KichHoat: 'Không' }),
  mau('M13', { TenViec: 'Mẫu không chu kỳ', ChuKy: '' }),
  mau('M14', { TenViec: 'Lập báo cáo tài chính, quyết toán thuế TNDN và TNCN năm', ChuKy: 'Năm' }),
  mau('M15', { TenViec: 'Tờ khai thuế GTGT (quý)', ChuKy: 'Quý' }),
];

const CFG = [
  cfg('CFG-01', 'Chưa cấu hình: nhóm và cột mặc định tự gom từ mẫu', {}, MAU_NHIEU),
  cfg('CFG-02', 'Số 0, chuỗi rỗng, chữ trong cấu hình', { wCL: 0, hanDuyet: '', ngayCT: 'x', traVeToiDa: 0, qlDuyet: '30' }, MAU_BV),
  cfg(
    'CFG-03',
    'Nhóm, cột, bước, mục duyệt tự đặt; cột trỏ mẫu không tồn tại bị bỏ',
    {
      nhom: [
        { id: 'moi', ten: 'Nhóm mới', w: 30 },
        { id: 'thue', ten: '', w: '' },
        { id: 'bhxh', w: 'abc', bat: false },
      ],
      cot: [
        { id: 'mau:M02', nhom: 'moi', mau: ['M02', 'M03', 'XX'], duyet: true },
        { id: '', nhom: 'khong_co', mau: ['M04', 'M02'], kpi: false },
        { id: 'tb', ten: 'Nhắc nộp', bat: false },
        { id: 'mau:ZZ', mau: ['ZZ'] },
      ],
      duyetMuc: ['Một', '', 'Hai'],
    },
    MAU_BV,
  ),
  cfg('CFG-04', 'Chưa khai mẫu nhập liệu: tìm theo tên, ưu tiên mẫu bật', {}, [
    mau('M20', { TenViec: 'Nhập liệu cũ', KichHoat: 'Không' }),
    mau('M21', { TenViec: 'Nhập liệu sổ sách' }),
  ]),
  cfg('CFG-05', 'Không có mẫu nhập liệu', {}, [mau('M02', { TenViec: 'Tờ khai' })]),
];

const luu = (id, mo_ta, p) =>
  kb(id, mo_ta, 'bv_cfgSave_', { CH_DanhMuc: [cau_hinh()], CH_MauCongViec: MAU_BV, NguoiDung: NHAN_VIEN }, { p }, (c, a) => {
    c.bv_cfgSave_(nguoi('ND001'), a.p);
    return JSON.parse(c.setting_('BangViec_CauHinh', '{}'));
  });
const nhom_du = (w) => [
  { id: 'thue', ten: 'Thuế', w },
  ...['bhxh', 'ct', 'pmkt', 'phi', 'tb', 'ps'].map((id, i) => ({ id, ten: id, w: [10, 10, 20, 10, 5, 5][i] })),
];
const LUU = [
  luu('CFG-L1', 'Tổng trọng số khác 100 bị từ chối', { nhom: nhom_du(30), wCL: 15 }),
  luu('CFG-L2', 'Tỷ lệ quản lý khác 100 bị từ chối', { so: { qlRieng: 40, qlNhom: 40, qlDuyet: 30 } }),
  luu('CFG-L3', 'Trùng mã nhóm', { nhom: [{ id: 'a', ten: 'A', w: 1 }, { id: 'a', ten: 'B', w: 1 }] }),
  luu('CFG-L4', 'Thiếu tên nhóm', { nhom: [{ id: 'a', ten: ' ', w: 1 }] }),
  luu('CFG-L5', 'Lưu hợp lệ: chuẩn hóa bước, cột, số âm', {
    nhom: nhom_du(25),
    wCL: 15,
    cot: [{ id: 'mau:M02', nhom: 'x', mau: ['M02', 'XX'] }, { id: 'mau:M03', mau: ['M02'] }, { id: 'phi', bat: false }],
    buoc: [{ t: ' Bước ', lv: ['Dịch vụ', 'Lạ'], dk: 'ZZ', ky: 'zz' }, { t: ' ' }],
    so: { qlRieng: 50, qlNhom: 30, qlDuyet: 20, ngayCT: -3 },
  }),
];

// ---- G7 hạn duyệt ----
const hd = (id, mo_ta, gui, han, so = {}) =>
  kb(
    id,
    mo_ta,
    'bv_hanDuyet_',
    { CH_DanhMuc: [cau_hinh(so), ngay_le('2027-01-01')], CH_MauCongViec: MAU_BV },
    { gui, han },
    (c, a) => c.bv_hanDuyet_(a.gui, { HanXuLy: a.han }),
  );
const G7 = [
  hd('G7-01', '3 ngày làm việc', '2026-12-08 10:00:00', '2026-11-20'),
  hd('G7-02', 'Qua cuối tuần', '2026-12-04', '2026-11-20'),
  hd('G7-03', 'Chặn ở ngày 20 của tháng hạn việc', '2026-12-18', '2026-12-15'),
  hd('G7-04', 'Gửi sau ngày 20: không chặn', '2026-12-22', '2026-12-15'),
  hd('G7-05', 'Qua ngày lễ', '2026-12-30', '2026-11-15'),
  hd('G7-06', 'Số 0 rơi về mặc định', '2026-12-08', '2026-12-15', { hanDuyet: 0, hanDuyetNgay: 0 }),
  hd('G7-07', 'Cấu hình 1 ngày, chặn ngày 9', '2026-12-08', '2026-12-15', { hanDuyet: 5, hanDuyetNgay: 9 }),
  hd('G7-08', 'Việc không có hạn', '2026-12-08', ''),
];

// ---- G8, G10 ô công việc + đơn vị chấm (qua ngữ cảnh tháng) ----
const rut_ctx = (c, a) => {
  const x = c.bv_ctx_(a.ky);
  const ra = [];
  for (const list of Object.values(x.cvByKH)) {
    for (const o of list) {
      ra.push({
        ma: o.t.MaCV,
        ton: o.ton,
        cot: c.bv_colOf_(o.t, x.cfg),
        o: c.bv_taskCell_(o, x),
        unit: c.bv_taskUnit_(o, x),
      });
    }
  }
  return ra.sort((p, q) => p.ma.localeCompare(q.ma));
};
const o_viec = (id, mo_ta, cong_viec, them = {}, ky = KY) =>
  kb(id, mo_ta, 'bv_taskCell_', nen({ CongViec: cong_viec, ...them }), { ky }, rut_ctx);

const v = (so, o) => viec(`CV${String(so).padStart(6, '0')}`, { MaMau: 'M02', HanXuLy: '2026-12-20', ...o });

const G8 = [
  o_viec('G8-01', 'Chưa tới hạn, đúng hạn hôm nay, sắp tới hạn', [
    v(1, {}),
    v(2, { HanXuLy: '2026-12-10' }),
    v(3, { HanXuLy: '2026-12-13' }),
    v(4, { HanXuLy: '2026-12-14', TrangThai: 'Đang làm' }),
    v(5, { HanXuLy: '2026-12-25', TienDo: 40, Checklist: buoc(['a', true], ['b', false]) }),
    v(6, { HanXuLy: '2026-12-25', TienDo: 30 }),
  ]),
  o_viec('G8-02', 'Quá hạn 1, 7, 8, 30 ngày', [
    v(1, { HanXuLy: '2026-12-09' }),
    v(2, { HanXuLy: '2026-12-03' }),
    v(3, { HanXuLy: '2026-12-02', Checklist: buoc('a') }),
    v(4, { HanXuLy: '2026-11-10' }),
  ]),
  o_viec('G8-03', 'Hoàn thành đúng hạn, trễ, đã quản lý xác nhận', [
    v(1, { TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-08' }),
    v(2, { HanXuLy: '2026-12-05', TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-08' }),
    v(3, { TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-09', LichSuDuyet: lich_su(['gui', '2026-12-07', 'ND004'], ['xn', '2026-12-09', 'ND003']) }),
    v(4, { TrangThai: 'Hoàn thành', NgayHoanThanh: '' }),
  ]),
  o_viec('G8-04', 'Chờ duyệt, chờ khách, bị trả lại, hủy', [
    v(1, { TrangThai: 'Chờ duyệt', NgayGuiDuyet: '2026-12-08 09:00:00' }),
    v(2, { HanXuLy: '2026-12-05', TrangThai: 'Chờ duyệt', NgayGuiDuyet: '2026-12-08' }),
    v(3, { HanXuLy: '2026-12-05', TrangThai: 'Chờ duyệt', NgayGuiDuyet: '' }),
    v(4, { HanXuLy: '2026-12-05', TrangThai: 'Chờ khách bổ sung' }),
    v(5, { TrangThai: 'Đang làm', LichSuDuyet: lich_su(['gui', '2026-12-07', 'ND004'], ['tl', '2026-12-09', 'ND003']) }),
    v(6, { HanXuLy: '2026-12-05', TrangThai: 'Đang làm', LichSuDuyet: lich_su(['tl', '2026-12-09', 'ND003']) }),
    v(7, { TrangThai: 'Hủy' }),
  ]),
  o_viec(
    'G8-05',
    'Việc gắn phiếu: chấm theo ngày nộp cơ quan; phiếu không phát sinh',
    [
      v(1, { HanXuLy: '2026-12-05', MaBC: 'BC000001', TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-09' }),
      v(2, { MaBC: 'BC000002' }),
    ],
    {
      BaoCao: [
        { MaBC: 'BC000001', MaCV: 'CV000001', NgayNopCQ: '2026-12-04' },
        { MaBC: 'BC000002', MaCV: 'CV000002', TinhTrangPS: 'Không phát sinh' },
      ],
    },
  ),
  o_viec('G8-06', 'Việc tồn tháng trước: chưa xong, xong trong tháng, xong từ trước, hủy; việc dự án không khách', [
    v(1, { HanXuLy: '2026-11-20' }),
    v(2, { HanXuLy: '2026-11-20', TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-02' }),
    v(3, { HanXuLy: '2026-11-20', TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-11-19' }),
    v(4, { HanXuLy: '2026-11-20', TrangThai: 'Hủy' }),
    v(5, { MaDA: 'DA0001', MaKH: '' }),
    v(6, { HanXuLy: '2027-01-05' }),
    v(7, { HanXuLy: '' }),
  ]),
  o_viec('G8-07', 'Tháng tương lai không kéo việc tồn', [v(1, { HanXuLy: '2026-12-20' }), v(2, { HanXuLy: '2027-01-20' })], {}, '2027-01'),
  o_viec('G8-08', 'Cột theo mẫu: thông báo nợ, nhập liệu, việc không mẫu', [
    v(1, { MaNo: 'NT000001' }),
    v(2, { MaMau: 'M09' }),
    v(3, { MaMau: '' }),
  ]),
];

// ---- G9 ô dữ liệu: chứng từ, hóa đơn, phí, thông báo, quý ----
const o_du_lieu = (id, mo_ta, ham, them, ky = KY) =>
  kb(id, mo_ta, ham, nen(them), { ky, maKH: 'KH0001' }, (c, a) => {
    const x = c.bv_ctx_(a.ky);
    return c[ham](x.kh[a.maKH], x);
  });
const ctu = (trang_thai, ngay = '') => ({ ID: `CT-${trang_thai}-${ngay}`, MaKH: 'KH0001', Ky: '2026-11', TrangThai: trang_thai, NgayNhan: ngay });
const G9CT = [
  o_du_lieu('G9-CT-01', 'Không có dòng chứng từ', 'bv_ctCell_', {}),
  o_du_lieu('G9-CT-02', 'Đủ, đúng hạn', 'bv_ctCell_', { HoSoChungTu: [ctu('Đã nhận', '2026-12-08'), ctu('Không phát sinh')] }),
  o_du_lieu('G9-CT-03', 'Đủ nhưng nhận trễ', 'bv_ctCell_', { HoSoChungTu: [ctu('Đã nhận', '2026-12-15')] }),
  o_du_lieu('G9-CT-04', 'Thiếu, còn hạn', 'bv_ctCell_', { HoSoChungTu: [ctu('Đã nhận', '2026-12-08'), ctu('Chưa nhận')] }),
  o_du_lieu('G9-CT-05', 'Thiếu, quá hạn', 'bv_ctCell_', { HoSoChungTu: [ctu('Chưa nhận')], CH_DanhMuc: [cau_hinh({ ngayCT: 5 })] }),
  o_du_lieu('G9-CT-06', 'Thiếu, quá hạn trên 7 ngày', 'bv_ctCell_', { HoSoChungTu: [ctu('Chưa nhận')], CH_DanhMuc: [cau_hinh({ ngayCT: 1 })] }),
  o_du_lieu('G9-CT-07', 'Thiếu, hạn còn xa', 'bv_ctCell_', { HoSoChungTu: [ctu('Chưa nhận')], CH_DanhMuc: [cau_hinh({ ngayCT: 25 })] }),
];
const hdon = [{ ID: 'HD1', MaKH: 'KH0001', Ky: '2026-11', SoHD_DauVao: 12, SoHD_DauRa: '3' }];
const G9HD = [
  o_du_lieu('G9-HD-01', 'Đã nhập', 'bv_hdCell_', { HoaDonThang: hdon }),
  o_du_lieu('G9-HD-02', 'Chưa nhập, còn hạn xa', 'bv_hdCell_', { CH_DanhMuc: [cau_hinh({ ngayCT: 25 })] }),
  o_du_lieu('G9-HD-03', 'Chưa nhập, hạn hôm nay', 'bv_hdCell_', {}),
  o_du_lieu('G9-HD-04', 'Chưa nhập, quá hạn', 'bv_hdCell_', { CH_DanhMuc: [cau_hinh({ ngayCT: 9 })] }),
  o_du_lieu('G9-HD-05', 'Chưa nhập, quá hạn trên 7 ngày', 'bv_hdCell_', { CH_DanhMuc: [cau_hinh({ ngayCT: 2 })] }),
];
const cn = (so, o) => ({
  MaCN: `CN${so}`,
  MaKH: 'KH0001',
  Ky: '2026-12',
  TongTien: 1000000,
  ConLai: 1000000,
  HanTT: '2026-12-20',
  HanGiaHan: '',
  TrangThai: 'Chưa thu',
  ...o,
});
const phi = (id, mo_ta, rows, ky) => o_du_lieu(id, mo_ta, 'bv_phiCell_', { CongNo: rows }, ky);
const G9PHI = [
  phi('G9-PHI-01', 'Không có công nợ', []),
  phi('G9-PHI-02', 'Chờ số liệu và tiền 0 bị loại', [cn(1, { TrangThai: 'Chờ số liệu' }), cn(2, { TongTien: 0 })]),
  phi('G9-PHI-03', 'Chưa tới hạn', [cn(1, {})]),
  phi('G9-PHI-04', 'Sắp tới hạn', [cn(1, { HanTT: '2026-12-12' })]),
  phi('G9-PHI-05', 'Quá hạn', [cn(1, { HanTT: '2026-12-05' })]),
  phi('G9-PHI-06', 'Đã thu', [cn(1, { TrangThai: 'Đã thu', ConLai: 0 })]),
  phi('G9-PHI-07', 'Gia hạn sang tháng sau', [cn(1, { HanTT: '2026-12-05', HanGiaHan: '2027-01-10' })]),
  phi('G9-PHI-08', 'Đã thu một khoản, gia hạn một khoản', [
    cn(1, { TrangThai: 'Đã thu', ConLai: 0 }),
    cn(2, { HanTT: '2026-12-05', HanGiaHan: '2027-01-10' }),
  ]),
  phi('G9-PHI-09', 'Nợ cũ quá 30 ngày kèm khoản đã thu', [
    cn(1, { Ky: '2026-10', HanTT: '2026-10-20' }),
    cn(2, { TrangThai: 'Đã thu', ConLai: 0 }),
  ]),
  phi('G9-PHI-10', 'Nợ cũ đúng 30 ngày chưa tính', [cn(1, { Ky: '2026-11', HanTT: '2026-11-10' })]),
  phi('G9-PHI-11', 'Thu theo quý: chưa tới hạn thu', [cn(1, { Ky: '2026-12', HanTT: '2027-01-15' })]),
  phi('G9-PHI-12', 'Gia hạn trong tháng', [cn(1, { HanTT: '2026-11-20', HanGiaHan: '2026-12-25' })]),
];
const no = (so, o) => ({
  ID: `NT00000${so}`,
  MaKH: 'KH0001',
  HanNop: '2026-12-20',
  SoPhaiNop: 5000000,
  ConNo: 5000000,
  TrangThai: 'Chưa nộp',
  ...o,
});
const tb = (id, mo_ta, them) => o_du_lieu(id, mo_ta, 'bv_tbCell_', them);
const G9TB = [
  tb('G9-TB-01', 'Không có khoản phải nộp', { NoThue: [no(1, { TrangThai: 'Đã chuyển kỳ sau' }), no(2, { SoPhaiNop: 0, ConNo: 0 })] }),
  tb('G9-TB-02', 'Chưa thông báo, còn hạn', { NoThue: [no(1, {})] }),
  tb('G9-TB-03', 'Chưa thông báo, quá hạn', { NoThue: [no(1, { HanNop: '2026-12-05' })] }),
  tb('G9-TB-04', 'Đã báo bằng việc hoàn thành đúng hạn', {
    NoThue: [no(1, {})],
    CongViec: [viec('CV000001', { MaNo: 'NT000001', TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-07' })],
  }),
  tb('G9-TB-05', 'Đã báo bằng email trễ; một khoản đã nộp đủ không cần báo', {
    NoThue: [no(1, { HanNop: '2026-12-05' })],
    NoBaoHiem: [no(2, { ID: 'NB000001', TrangThai: 'Đã nộp đủ' })],
    CongViec: [viec('CV000001', { MaNo: 'NT000001, NB000009', TrangThai: 'Đang làm' })],
    CV_EmailKH: [
      { ID: 'E1', MaCV: 'CV000001', ThoiGian: '2026-12-08 10:00:00' },
      { ID: 'E2', MaCV: 'CV000001', ThoiGian: '2026-12-02 10:00:00' },
    ],
  }),
  tb('G9-TB-06', 'Sắp tới hạn, một khoản đã báo', {
    NoThue: [no(1, { HanNop: '2026-12-12' }), no(2, { HanNop: '2026-12-12' })],
    CongViec: [viec('CV000001', { MaNo: 'NT000001', TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-09' })],
  }),
];
const q = (id, mo_ta, kh, ky, cot = 'M03') =>
  kb(id, mo_ta, 'bv_qCell_', nen({ KhachHang: [khach('KH0001', kh)] }), { ky, cot }, (c, a) => {
    const x = c.bv_ctx_(a.ky);
    return c.bv_qCell_(x.cfg.mauCot[a.cot], x.kh.KH0001, x);
  });
const G9Q = [
  q('G9-Q-01', 'Khách quý, giữa quý', { KyKeKhaiThue: 'Quý' }, '2026-11'),
  q('G9-Q-02', 'Khách quý, tháng nộp', { KyKeKhaiThue: 'Quý' }, '2027-01'),
  q('G9-Q-03', 'Khách quý, tháng 12 → hạn tháng 1 năm sau', { KyKeKhaiThue: 'Quý' }, '2026-12'),
  q('G9-Q-04', 'Khách kê khai tháng', {}, '2026-11'),
  q('G9-Q-05', 'Cột không có mẫu quý', { KyKeKhaiThue: 'Quý' }, '2026-11', 'M04'),
];

// ---- G15 ai duyệt ----
const duyet_kh = (kh = {}) => nen({ KhachHang: [khach('KH0001', kh)] });
const ai = (id, mo_ta, nguoi_lam, kh = {}) =>
  kb(id, mo_ta, 'bv_canReview_', duyet_kh(kh), { nguoi_lam }, (c, a) => {
    const t = { MaKH: 'KH0001', NguoiThucHien: a.nguoi_lam };
    return {
      nguoi_duyet: c.bv_reviewer_(t),
      duoc: NHAN_VIEN.filter((u) => c.bv_canReview_(u, t)).map((u) => u.MaND),
    };
  });
const G15 = [
  ai('G15-01', 'Nhân viên làm: trưởng nhóm của khách duyệt', 'ND004'),
  ai('G15-02', 'Trưởng nhóm tự làm: không tự duyệt', 'ND003'),
  ai('G15-03', 'Quản lý tự làm, khách không có trưởng nhóm', 'ND002', { TruongNhom: '' }),
  ai('G15-04', 'Admin tự làm cũng không tự duyệt', 'ND001'),
  ai('G15-05', 'Người ngoài nhóm làm: trưởng nhóm của khách vẫn duyệt được', 'ND006'),
  kb('G15-06', 'Cột cần duyệt: mẫu nhập liệu, mẫu thường, cột tắt, việc không mẫu', 'bv_needReview_', nen({
    CH_DanhMuc: [cau_hinh({ cot: [{ id: 'mau:M02', nhom: 'thue', mau: ['M02'], duyet: true, bat: false }] })],
  }), {}, (c) => ['M09', 'M01', 'M02', '', 'M04'].map((m) => c.bv_needReview_({ MaMau: m }))),
];

// ---- Gửi duyệt / xác nhận / trả lại ----
const CL = buoc(['Bước 1', true], ['Bước 2', true]);
const pmkt = (o = {}) => viec('CV000001', { MaMau: 'M09', HanXuLy: '2026-12-15', Checklist: CL, ...o });
const TK = [{ ID: 'PM00001', MaKH: 'KH0001', TaiKhoan: '111,112', TKDoiChieu: '111,112' }];
const gui = (id, mo_ta, u, cv, patch, them = {}) =>
  kb(id, mo_ta, 'bv_onStatus_', nen({ CongViec: [cv], ...them }), { u, patch }, (c, a) => {
    const p = { ...a.patch };
    c.bv_onStatus_(nguoi(a.u), c.db_find_('CongViec', 'CV000001'), p);
    return p;
  });
const GUI = [
  gui('G15-G1', 'Nhân viên bấm Hoàn thành → Chờ duyệt', 'ND004', pmkt(), { TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-10' }),
  gui('G15-G2', 'Còn bước chưa tick', 'ND004', pmkt({ Checklist: buoc(['a', true], ['b', false]) }), { TrangThai: 'Hoàn thành' }),
  gui('G15-G3', 'Người duyệt bấm Hoàn thành = xác nhận', 'ND003', pmkt(), { TrangThai: 'Hoàn thành' }),
  gui('G15-G4', 'Đang chờ duyệt: không đổi gì', 'ND004', pmkt({ TrangThai: 'Chờ duyệt' }), { TrangThai: 'Hoàn thành', NgayHoanThanh: 'x' }),
  gui('G15-G5', 'Thiếu đối chiếu một tài khoản', 'ND004', pmkt({ DoiChieuTK: JSON.stringify({ 111: { x: 1 } }) }), { TrangThai: 'Hoàn thành' }, { PMKT_ThongTin: TK }),
  gui('G15-G6', 'Người duyệt xác nhận trực tiếp bỏ qua đối chiếu', 'ND003', pmkt(), { TrangThai: 'Hoàn thành' }, { PMKT_ThongTin: TK }),
];
const xet = (id, mo_ta, u, p, cv = {}, them = {}) =>
  kb(
    id,
    mo_ta,
    'bv_review_',
    nen({ CongViec: [pmkt({ TrangThai: 'Chờ duyệt', NgayGuiDuyet: '2026-12-09 08:00:00', ...cv })], ...them }),
    { u, p },
    (c, a) => {
      c.bv_review_(nguoi(a.u), { maCV: 'CV000001', ...a.p });
      return {
        cong_viec: { ...c.db_find_('CongViec', 'CV000001') },
        bao_cao: c.db_all_('BaoCao').map((b) => ({ ...b })),
      };
    },
  );
const DU_MUC = [0, 1, 2, 3, 4];
const XET = [
  xet('G15-X1', 'Xác nhận đủ mục: hoàn thành, ngày chấm = ngày gửi', 'ND003', { quyetDinh: 'xacNhan', muc: DU_MUC }),
  xet('G15-X2', 'Thiếu mục kiểm tra', 'ND003', { quyetDinh: 'xacNhan', muc: [0, 1] }),
  xet('G15-X3', 'Không tự duyệt', 'ND004', { quyetDinh: 'xacNhan', muc: DU_MUC }),
  xet('G15-X4', 'Nhân viên khác không có quyền', 'ND005', { quyetDinh: 'xacNhan', muc: DU_MUC }),
  xet('G15-X5', 'Trả lại thiếu lý do', 'ND003', { quyetDinh: 'traLai', lyDo: '  ' }),
  xet('G15-X6', 'Trả lại: bỏ tick bước và tài khoản sai, tăng số lần', 'ND003', { quyetDinh: 'traLai', lyDo: 'Sai số dư', buoc: [1, 9], tk: ['112'] }, {
    SoLanTraLai: 1,
    DoiChieuTK: JSON.stringify({ 111: { x: 1 }, 112: { x: 1 } }),
  }),
  xet('G15-X7', 'Không ở trạng thái chờ duyệt', 'ND003', { quyetDinh: 'xacNhan' }, { TrangThai: 'Đang làm' }),
  xet('G15-X8', 'Quyết định lạ', 'ND003', { quyetDinh: 'x' }),
  xet('G15-X9', 'Xác nhận kéo phiếu báo cáo phải nộp sang Hoàn tất (hệ mới chặn, Q8)', 'ND003', { quyetDinh: 'xacNhan', muc: DU_MUC }, { MaBC: 'BC000001' }, {
    BaoCao: [{ MaBC: 'BC000001', MaCV: 'CV000001', MaKH: 'KH0001', TrangThai: 'Nháp', CanNopCQ: 'Có', CanDuyetKH: 'Có' }],
  }),
  xet('G15-X10', 'Xác nhận với phiếu nội bộ (không nộp, không khách duyệt)', 'ND003', { quyetDinh: 'xacNhan', muc: DU_MUC }, { MaBC: 'BC000001' }, {
    BaoCao: [{ MaBC: 'BC000001', MaCV: 'CV000001', MaKH: 'KH0001', TrangThai: 'Nháp', CanNopCQ: 'Không', CanDuyetKH: 'Không' }],
  }),
];

export const KICH_BAN_BANG_VIEC = [
  ...CFG,
  ...LUU,
  ...G7,
  ...G8,
  ...G9CT,
  ...G9HD,
  ...G9PHI,
  ...G9TB,
  ...G9Q,
  ...G15,
  ...GUI,
  ...XET,
];
