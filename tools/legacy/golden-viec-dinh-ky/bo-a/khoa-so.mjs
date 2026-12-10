// G16–G17, G23: ô tháng nhập liệu, khóa / mở khóa sổ, chặn sửa, đối chiếu tài khoản.
import { cau_hinh, MAU_BV } from './bang-viec.mjs';
import { dv_khach, DICH_VU, kb, khach, lich_su, NHAN_VIEN, nguoi, viec } from './chung.mjs';

const o_thang = (id, mo_ta, t, lk = null) =>
  kb(id, mo_ta, 'pm_cell_', {}, { t, lk, today: '2026-12-10' }, (c, a) => c.pm_cell_(a.t, a.lk, a.today));
const t = (o = {}) => viec('CV000001', { MaMau: 'M09', HanXuLy: '2026-12-15', ...o });
const G16 = [
  o_thang('G16-01', 'Đã khóa thắng mọi trạng thái', t(), { NgayKhoa: '2026-12-09 10:00:00' }),
  o_thang('G16-02', 'Không có việc', null),
  o_thang('G16-03', 'Việc hủy', t({ TrangThai: 'Hủy' })),
  o_thang('G16-04', 'Hoàn thành đúng hạn (chấm theo ngày gửi)', t({ TrangThai: 'Hoàn thành', NgayGuiDuyet: '2026-12-14', NgayDuyet: '2026-12-18', NgayHoanThanh: '2026-12-14' })),
  o_thang('G16-05', 'Hoàn thành trễ', t({ TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-16' })),
  o_thang('G16-06', 'Chờ duyệt đúng hạn', t({ TrangThai: 'Chờ duyệt', NgayGuiDuyet: '2026-12-09' })),
  o_thang('G16-07', 'Chờ duyệt gửi trễ', t({ HanXuLy: '2026-12-05', TrangThai: 'Chờ duyệt', NgayGuiDuyet: '2026-12-09' })),
  o_thang('G16-08', 'Vừa mở khóa', t({ LichSuDuyet: lich_su(['mo', '2026-12-09', 'ND002']) })),
  o_thang('G16-09', 'Bị trả, còn hạn', t({ LichSuDuyet: lich_su(['tl', '2026-12-09', 'ND003']) })),
  o_thang('G16-10', 'Bị trả, quá hạn', t({ HanXuLy: '2026-12-05', LichSuDuyet: lich_su(['tl', '2026-12-09', 'ND003']) })),
  o_thang('G16-11', 'Quá hạn', t({ HanXuLy: '2026-12-05' })),
  o_thang('G16-12', 'Đang làm theo tiến độ', t({ TienDo: 10 })),
  o_thang('G16-13', 'Chưa bắt đầu', t()),
];

const nen = (them = {}) => ({
  NguoiDung: NHAN_VIEN,
  CH_DichVu: DICH_VU,
  CH_DanhMuc: [cau_hinh()],
  CH_MauCongViec: MAU_BV,
  KhachHang: [khach('KH0001')],
  KH_DichVu: [dv_khach('KH0001')],
  ...them,
});
const KHOA = { ID: 'KS000001', MaKH: 'KH0001', Ky: '2026-11', TrangThai: 'Đã khóa', NguoiKhoa: 'ND003', NgayKhoa: '2026-12-09 06:00:00', LichSu: '[]' };
const viec_ky = (o = {}) => t({ Ky: '2026-11', TrangThai: 'Hoàn thành', NgayHoanThanh: '2026-12-08', ...o });

const trang_thai = (c) => ({
  khoa: c.db_all_('PMKT_KhoaSo').map((r) => ({ ...r })),
  cong_viec: c.db_all_('CongViec').map((r) => ({ ...r })),
});
const khoa = (id, mo_ta, u, them) =>
  kb(id, mo_ta, 'pm_lock_', nen(them), { u }, (c, a) => {
    const r = c.pm_lock_(nguoi(a.u), { items: [{ maKH: 'KH0001', ky: '2026-11' }] });
    return { r, ...trang_thai(c) };
  });
const mo = (id, mo_ta, u, lyDo, them) =>
  kb(id, mo_ta, 'pm_unlock_', nen(them), { u, lyDo }, (c, a) => {
    c.pm_unlock_(nguoi(a.u), { maKH: 'KH0001', ky: '2026-11', lyDo: a.lyDo });
    return trang_thai(c);
  });
const G17 = [
  khoa('G17-01', 'Khóa khi việc đã xác nhận', 'ND003', { CongViec: [viec_ky()] }),
  khoa('G17-02', 'Khóa khi việc chưa xác nhận', 'ND003', { CongViec: [viec_ky({ TrangThai: 'Chờ duyệt' })] }),
  khoa('G17-03', 'Khóa tháng không có việc', 'ND002', {}),
  khoa('G17-04', 'Khóa tháng việc đã hủy', 'ND002', { CongViec: [viec_ky({ TrangThai: 'Hủy' })] }),
  khoa('G17-05', 'Khóa hai lần', 'ND002', { PMKT_KhoaSo: [KHOA] }),
  khoa('G17-06', 'Nhân viên không được khóa', 'ND004', { CongViec: [viec_ky()] }),
  mo('G17-07', 'Mở khóa trả việc về Đang làm', 'ND002', 'Sửa hóa đơn', { PMKT_KhoaSo: [KHOA], CongViec: [viec_ky()] }),
  mo('G17-08', 'Mở khóa thiếu lý do', 'ND002', '  ', { PMKT_KhoaSo: [KHOA] }),
  mo('G17-09', 'Trưởng nhóm không được mở khóa', 'ND003', 'x', { PMKT_KhoaSo: [KHOA] }),
  mo('G17-10', 'Tháng chưa khóa', 'ND002', 'x', {}),
  kb('G17-11', 'Quyền khóa / mở theo vai trò', 'pm_canLock_', {}, {}, (c) =>
    NHAN_VIEN.map((u) => ({ u: u.MaND, khoa: c.pm_canLock_(u), mo: c.pm_canUnlock_(u) })),
  ),
  kb('G17-12', 'Kỳ mặc định: tháng trước', 'pm_kyMac_', {}, {}, (c) => c.pm_kyMac_()),
  kb('G17-13', 'Kỳ mặc định trong tháng 1', 'pm_kyMac_', {}, {}, (c) => c.pm_kyMac_(), '2027-01-05'),
];

const chan = (id, mo_ta, cv, lk) =>
  kb(id, mo_ta, 'pm_assertOpen_', nen({ PMKT_KhoaSo: lk }), { cv }, (c, a) => {
    c.pm_assertOpen_(nguoi('ND004'), a.cv);
    return { cho_phep: true };
  });
const G23 = [
  chan('G23-01', 'Tháng đã khóa chặn sửa việc nhập liệu', viec_ky(), [KHOA]),
  chan('G23-02', 'Tháng đã mở khóa', viec_ky(), [{ ...KHOA, TrangThai: 'Đã mở khóa' }]),
  chan('G23-03', 'Việc khác không bị chặn', viec_ky({ MaMau: 'M02' }), [KHOA]),
  chan('G23-04', 'Kỳ khác', viec_ky({ Ky: '2026-10' }), [KHOA]),
];

const tk = (o) => ({ ID: 'PM00001', MaKH: 'KH0001', TaiKhoan: '', TKDoiChieu: '', TKChiTiet: '', CheDoKT: 'TT 133', ...o });
const ds_dc = (id, mo_ta, info) =>
  kb(id, mo_ta, 'pm_dcList_', nen({ PMKT_ThongTin: info }), {}, (c) => c.pm_dcList_('KH0001').map((x) => x.tk));
const tick = (id, mo_ta, u, tai_khoan, done, cv = {}, lk = []) =>
  kb(
    id,
    mo_ta,
    'pm_tick_',
    nen({ PMKT_ThongTin: [tk({ TaiKhoan: '111 112 131' })], CongViec: [viec_ky({ TrangThai: 'Đang làm', ...cv })], PMKT_KhoaSo: lk }),
    { u, tai_khoan, done },
    (c, a) => {
      c.pm_tick_(nguoi(a.u), { maCV: 'CV000001', tk: a.tai_khoan, done: a.done });
      return JSON.parse(c.db_find_('CongViec', 'CV000001').DoiChieuTK || '{}');
    },
  );
const du = (id, mo_ta, state, info) =>
  kb(id, mo_ta, 'pm_dcAssert_', nen({ PMKT_ThongTin: info }), { state }, (c, a) => {
    c.pm_dcAssert_(viec_ky({ DoiChieuTK: a.state }));
    return { du: true };
  });
const DC = [
  ds_dc('G16-DC-01', 'Chưa khai phần mềm', []),
  ds_dc('G16-DC-02', 'Chưa khai tài khoản', [tk()]),
  ds_dc('G16-DC-03', 'Mặc định: tài khoản mặc định giao với tài khoản dùng (khớp tiền tố hai chiều)', [tk({ TaiKhoan: '1111, 1121; 33311 156 156 !!' })]),
  ds_dc('G16-DC-04', 'Khai riêng danh sách đối chiếu', [tk({ TaiKhoan: '111', TKDoiChieu: '111 999' })]),
  tick('G16-DC-05', 'Tick một tài khoản', 'ND004', '112', true),
  tick('G16-DC-06', 'Bỏ tick', 'ND004', '112', false, { DoiChieuTK: JSON.stringify({ 111: { x: 1 }, 112: { x: 1 } }) }),
  tick('G16-DC-07', 'Tài khoản ngoài danh sách', 'ND004', '999', true),
  tick('G16-DC-08', 'Việc đã gửi duyệt', 'ND004', '112', true, { TrangThai: 'Chờ duyệt' }),
  tick('G16-DC-09', 'Tháng đã khóa', 'ND004', '112', true, {}, [KHOA]),
  du('G16-DC-10', 'Thiếu một tài khoản', JSON.stringify({ 111: { x: 1 }, 112: { x: 0 } }), [tk({ TaiKhoan: '111 112' })]),
  du('G16-DC-11', 'Đủ tick', JSON.stringify({ 111: { x: 1 }, 112: { x: 1 } }), [tk({ TaiKhoan: '111 112' })]),
  du('G16-DC-12', 'Không phải JSON coi như chưa tick', 'hỏng', [tk({ TaiKhoan: '111' })]),
];

export const KICH_BAN_KHOA_SO = [...G16, ...G17, ...G23, ...DC];
