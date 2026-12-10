// G11–G13: bảng của một nhân viên, điểm nhóm, chất lượng, điểm duyệt, KPI quản lý.
import { cau_hinh, MAU_BV } from './bang-viec.mjs';
import { DICH_VU, dv_khach, kb, khach, lich_su, ngay_le, NHAN_VIEN, viec } from './chung.mjs';

const KY = '2026-12';

const v = (so, o) => viec(`CV${String(so).padStart(6, '0')}`, { MaMau: 'M02', HanXuLy: '2026-12-08', ...o });
const xong = (so, ngay, o) => v(so, { TrangThai: 'Hoàn thành', NgayHoanThanh: ngay, ...o });
const duyet_roi = (so, gui, quyet, hd = 'xn', o = {}) =>
  v(so, {
    MaMau: 'M09',
    HanXuLy: '2026-12-15',
    TrangThai: hd === 'xn' ? 'Hoàn thành' : 'Đang làm',
    NgayHoanThanh: hd === 'xn' ? gui : '',
    NgayGuiDuyet: gui,
    LichSuDuyet: lich_su(['gui', `${gui} 08:00:00`, o.NguoiThucHien ?? 'ND004'], [hd, `${quyet} 08:00:00`, 'ND003']),
    ...o,
  });

const KHACH = [
  khach('KH0001'),
  khach('KH0002', { NV_PhuTrach: 'ND005', KyKeKhaiThue: 'Quý' }),
  khach('KH0003', { NV_PhuTrach: 'ND003' }),
  khach('KH0004', { NV_PhuTrach: 'ND004', LinhVuc: 'Khác' }),
];
const nen = (them = {}) => ({
  NguoiDung: NHAN_VIEN,
  CH_DichVu: DICH_VU,
  CH_DanhMuc: [cau_hinh(), ngay_le('2027-01-01')],
  CH_MauCongViec: MAU_BV,
  KhachHang: KHACH,
  KH_DichVu: [dv_khach('KH0001'), dv_khach('KH0002'), dv_khach('KH0003'), dv_khach('KH0004', 'PL01')],
  ...them,
});

/** Dữ liệu đủ nhiều nhóm cho một tháng. */
const THANG_DAY = () => ({
  CongViec: [
    xong(1, '2026-12-07'),
    xong(2, '2026-12-09'),
    v(3, {}),
    v(4, { MaMau: 'M04', HanXuLy: '2026-12-25' }),
    v(5, { MaMau: '', HanXuLy: '2026-12-02' }),
    v(6, { MaMau: '', HanXuLy: '2026-11-20' }),
    v(7, { TrangThai: 'Chờ khách bổ sung' }),
    v(8, { TrangThai: 'Hủy' }),
    duyet_roi(9, '2026-12-07', '2026-12-08'),
    duyet_roi(10, '2026-12-01', '2026-12-09', 'tl', { MaKH: 'KH0004' }),
    xong(11, '2026-12-07', { MaKH: 'KH0002', NguoiThucHien: 'ND004' }),
    xong(12, '2026-12-07', { NguoiThucHien: 'ND005' }),
    xong(13, '2026-12-07', { MaKH: 'KH0002', NguoiThucHien: 'ND005' }),
    v(14, { MaKH: 'KH0002', NguoiThucHien: 'ND005' }),
    v(15, { MaKH: 'KH0002', NguoiThucHien: 'ND005', HanXuLy: '2026-12-03' }),
    xong(16, '2026-12-04', { MaKH: 'KH0003', NguoiThucHien: 'ND003' }),
  ],
  HoSoChungTu: [
    { ID: 'C1', MaKH: 'KH0001', Ky: '2026-11', TrangThai: 'Đã nhận', NgayNhan: '2026-12-09' },
    { ID: 'C2', MaKH: 'KH0004', Ky: '2026-11', TrangThai: 'Chưa nhận' },
    { ID: 'C3', MaKH: 'KH0002', Ky: '2026-11', TrangThai: 'Đã nhận', NgayNhan: '2026-12-20' },
  ],
  HoaDonThang: [{ ID: 'H1', MaKH: 'KH0001', Ky: '2026-11', SoHD_DauVao: 1, SoHD_DauRa: 1 }],
  CongNo: [
    { MaCN: 'CN1', MaKH: 'KH0001', Ky: '2026-12', TongTien: 100, ConLai: 100, HanTT: '2026-12-05', TrangThai: 'Chưa thu' },
    { MaCN: 'CN2', MaKH: 'KH0002', Ky: '2026-12', TongTien: 100, ConLai: 0, HanTT: '2026-12-05', TrangThai: 'Đã thu' },
  ],
  NoThue: [{ ID: 'NT000001', MaKH: 'KH0001', HanNop: '2026-12-20', SoPhaiNop: 10, ConNo: 10, TrangThai: 'Chưa nộp' }],
});

const rut_bang = (b) => ({
  rows: b.rows.map((r) => ({
    MaKH: r.MaKH,
    keToan: r.keToan,
    loaiKH: r.loaiKH,
    xong: r.xong,
    tong: r.tong,
    worst: r.worst,
    cells: r.cells,
  })),
  khac: b.khac,
  units: b.units,
});

const bang = (id, mo_ta, du_lieu, nv, ky = KY) =>
  kb(id, mo_ta, 'bv_compute_', du_lieu, { nv, ky }, (c, a) => rut_bang(c.bv_compute_(a.nv, a.ky)));
const diem = (id, mo_ta, du_lieu, nv, ky = KY) =>
  kb(id, mo_ta, 'bv_score_', du_lieu, { nv, ky }, (c, a) => c.bv_score_(a.nv, a.ky));
const kpi = (id, mo_ta, du_lieu, nv, ky = KY) =>
  kb(id, mo_ta, 'bv_kpi_', du_lieu, { nv, ky }, (c, a) => c.bv_kpi_(a.nv, a.ky));

const bc_tra = (hanh_dong, luc, i) => ({ ID: `LS${i}`, MaBC: 'BC000001', ThoiGian: `${luc} 09:00:00`, HanhDong: hanh_dong });
const chat_luong = (id, mo_ta, them) =>
  kb(id, mo_ta, 'bv_quality_', nen(them), { nv: 'ND004', ky: KY }, (c, a) => c.bv_quality_(a.nv, a.ky));
const BC = [{ MaBC: 'BC000001', MaKH: 'KH0001', NguoiLap: 'ND004' }];

const G12 = [
  chat_luong('G12-01', 'Không bị trả lần nào, chưa có khảo sát', {}),
  chat_luong('G12-02', 'Đếm theo tiền tố hành động và trả lại nhập liệu trong tháng', {
    BaoCao: BC,
    BaoCao_LichSu: [
      bc_tra('Trả về (cấp 1)', '2026-12-02', 1),
      bc_tra('Khách yêu cầu chỉnh sửa', '2026-12-03', 2),
      bc_tra('Cơ quan KHÔNG chấp nhận', '2026-12-04', 3),
      bc_tra('Gửi duyệt', '2026-12-04', 4),
      bc_tra('Trả về (cấp 2)', '2026-11-30', 5),
      bc_tra('trả về', '2026-12-04', 6),
    ],
    CongViec: [duyet_roi(1, '2026-12-01', '2026-12-02', 'tl')],
  }),
  chat_luong('G12-03', 'Trả 6 lần vượt mức tối đa → 0, khảo sát tốt cộng 10', {
    BaoCao: BC,
    BaoCao_LichSu: [1, 2, 3, 4, 5, 6].map((i) => bc_tra('Trả về (cấp 1)', '2026-12-02', i)),
    KhaoSat: [
      { ID: 'K1', NV: 'ND004', Diem: 4, LucTraLoi: '2026-12-05' },
      { ID: 'K2', NV: 'ND004', Diem: 5, LucTraLoi: '2026-12-06' },
    ],
  }),
  chat_luong('G12-04', 'Khảo sát dưới 4 sao, tối đa 3 lần', {
    CH_DanhMuc: [cau_hinh({ traVeToiDa: 3 })],
    BaoCao: BC,
    BaoCao_LichSu: [bc_tra('Trả về (cấp 1)', '2026-12-02', 1)],
    KhaoSat: [
      { ID: 'K1', NV: 'ND004', Diem: 3, LucTraLoi: '2026-12-05' },
      { ID: 'K2', NV: 'ND004', Diem: 4, LucTraLoi: '2026-12-06' },
      { ID: 'K3', NV: 'ND004', Diem: 0, LucTraLoi: '2026-12-06' },
      { ID: 'K4', NV: 'ND004', Diem: 5, LucTraLoi: '2026-11-06' },
    ],
  }),
];

const rv = (id, mo_ta, cv, nguoi_duyet = 'ND003') =>
  kb(id, mo_ta, 'bv_reviewScore_', nen({ CongViec: cv }), { rv: nguoi_duyet, ky: KY }, (c, a) => c.bv_reviewScore_(a.rv, a.ky));
const cho_duyet = (so, gui, o = {}) =>
  v(so, {
    MaMau: 'M09',
    HanXuLy: '2026-12-15',
    TrangThai: 'Chờ duyệt',
    NgayGuiDuyet: gui,
    LichSuDuyet: lich_su(['gui', `${gui} 08:00:00`, 'ND004']),
    ...o,
  });
const G13RV = [
  rv('G13-RV-01', 'Duyệt đúng hạn, duyệt trễ, chưa duyệt quá hạn, còn chờ', [
    duyet_roi(1, '2026-12-01', '2026-12-02'),
    duyet_roi(2, '2026-12-01', '2026-12-09', 'tl'),
    cho_duyet(3, '2026-12-01'),
    cho_duyet(4, '2026-12-09'),
  ]),
  rv('G13-RV-02', 'Gửi hai lần: lần đầu không có quyết định trước khi gửi lại', [
    v(1, {
      MaMau: 'M09',
      HanXuLy: '2026-12-15',
      LichSuDuyet: lich_su(['gui', '2026-12-01', 'ND004'], ['gui', '2026-12-08', 'ND004'], ['xn', '2026-12-09', 'ND003']),
    }),
  ]),
  rv('G13-RV-03', 'Người khác duyệt thay thì không tính cho người này', [duyet_roi(1, '2026-12-01', '2026-12-02')], 'ND002'),
  rv('G13-RV-04', 'Không có lần gửi nào', []),
];

const G11 = [
  bang('G11-B1', 'Bảng đầy đủ của nhân viên A', nen(THANG_DAY()), 'ND004'),
  bang('G11-B2', 'Bảng của nhân viên B (khách quý)', nen(THANG_DAY()), 'ND005'),
  bang('G11-B3', 'Tháng giữa quý: ô Q cho khách kê khai quý', nen({}), 'ND005', '2026-11'),
  bang('G11-B4', 'Cột tắt và cột không tính KPI', nen({
    ...THANG_DAY(),
    CH_DanhMuc: [cau_hinh({ cot: [{ id: 'ct', bat: false }, { id: 'phi', kpi: false }, { id: 'mau:M02', nhom: 'thue', mau: ['M02'], kpi: false }, { id: 'mau:M04', nhom: 'bhxh', mau: ['M04'], bat: false }] })],
  }), 'ND004'),
  diem('G11-01', 'Điểm nhân viên A, nhiều nhóm', nen(THANG_DAY()), 'ND004'),
  diem('G11-02', 'Điểm nhân viên B', nen(THANG_DAY()), 'ND005'),
  diem('G11-03', 'Không có việc nhóm nào: chỉ còn chất lượng', nen({ KhachHang: [] }), 'ND004'),
  diem('G11-04', 'Đúng một nhóm', nen({ KhachHang: [], CongViec: [xong(1, '2026-12-07'), v(2, {}), v(3, {})] }), 'ND004'),
  diem('G11-05', 'Trọng số khác mặc định, nhóm tắt', nen({
    ...THANG_DAY(),
    CH_DanhMuc: [cau_hinh({ wCL: 33, nhom: [{ id: 'thue', w: 7 }, { id: 'ct', w: 13, bat: false }, { id: 'phi', w: 47 }] })],
  }), 'ND004'),
  diem('G11-06', 'Không trọng số nào: điểm 100', nen({ KhachHang: [], CH_DanhMuc: [cau_hinh({ wCL: 0 })] }), 'ND004'),
  diem('G11-07', 'Làm tròn: 2/3 đúng hạn', nen({ KhachHang: [], CongViec: [xong(1, '2026-12-07'), xong(2, '2026-12-07'), v(3, {})] }), 'ND004'),
  diem('G11-08', 'Tháng trước tháng hiện tại', nen(THANG_DAY()), 'ND004', '2026-11'),
];

const G13 = [
  kpi('G13-01', 'Nhân viên: điểm KPI = điểm cơ bản', nen(THANG_DAY()), 'ND004'),
  kpi('G13-02', 'Trưởng nhóm: khách riêng + trung bình nhóm + duyệt', nen(THANG_DAY()), 'ND003'),
  kpi('G13-03', 'Quản lý không có khách riêng: gộp trọng số vào nhóm', nen(THANG_DAY()), 'ND002'),
  kpi('G13-04', 'Trưởng nhóm không có thành viên có khách', nen({ KhachHang: [KHACH[2]] }), 'ND003'),
  kpi('G13-05', 'Admin không tính phần quản lý', nen(THANG_DAY()), 'ND001'),
  kpi('G13-06', 'Tỷ lệ quản lý khác mặc định, không có phần duyệt', nen({
    CH_DanhMuc: [cau_hinh({ qlRieng: 10, qlNhom: 20, qlDuyet: 70 })],
    CongViec: [xong(1, '2026-12-09', { MaKH: 'KH0003', NguoiThucHien: 'ND003' }), xong(2, '2026-12-07')],
  }), 'ND003'),
];

export const KICH_BAN_KPI = [...G11, ...G12, ...G13RV, ...G13];
