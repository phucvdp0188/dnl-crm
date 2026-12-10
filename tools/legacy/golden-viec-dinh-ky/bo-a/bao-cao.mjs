// G18–G22: quy trình duyệt, chuyển trạng thái, thao tác cho phép, checklist xác nhận, mốc nhắc.
import { kb, khach, NHAN_VIEN, nguoi, PHAN_QUYEN, viec } from './chung.mjs';

const KHACH_USER = { MaND: 'KHU001', HoTen: 'Khách Thử', VaiTro: 'Khách hàng', MaKH: 'KH0001', TrangThai: 'Hoạt động' };
const ai = (ma) => (ma === 'KH' ? { ...KHACH_USER } : nguoi(ma));

const dong_qt = (o) => ({ ID: 'QT001', LoaiBC: 'Thuế GTGT', TinhTrangPS: '', DuyetGD: '', DuyetKH: '', XacNhanSauNop: '', NopCQ: '', ChoChapNhan: '', BatBuocFile: '', ...o });

// ---- G18 ----
const g18 = (id, mo_ta, rows, ps = 'Có phát sinh', loai = 'Thuế GTGT') =>
  kb(id, mo_ta, 'bc_rule_', { CH_QuyTrinhDuyet: rows }, { LoaiBC: loai, TinhTrangPS: ps }, (c, a) => c.bc_rule_(a));
const G18 = [
  g18('G18-01', 'Không có dòng cấu hình (Q7: hệ mới đổi mặc định)', []),
  g18('G18-02', 'Dòng toàn ô trống', [dong_qt({})]),
  g18('G18-03', 'Dòng khớp đúng tình trạng thắng dòng chung', [
    dong_qt({ DuyetGD: 'Có' }),
    dong_qt({ ID: 'QT002', TinhTrangPS: 'Không phát sinh', DuyetKH: 'Không', XacNhanSauNop: 'Không' }),
  ], 'Không phát sinh'),
  g18('G18-04', 'Dòng "Tất cả"', [dong_qt({ TinhTrangPS: 'Tất cả', DuyetGD: 'Có', BatBuocFile: 'Không' })]),
  g18('G18-05', 'Chỉ có dòng cho tình trạng khác → như không có', [dong_qt({ TinhTrangPS: 'Không phát sinh', DuyetKH: 'Không' })]),
  g18('G18-06', 'Không nộp cơ quan thì không chờ chấp nhận', [dong_qt({ NopCQ: 'Không', ChoChapNhan: 'Có' })]),
  g18('G18-07', 'Nộp nhưng không chờ chấp nhận', [dong_qt({ ChoChapNhan: 'Không' })]),
  g18('G18-08', 'Giá trị lạ', [dong_qt({ DuyetGD: 'có', DuyetKH: 'không', NopCQ: 'x' })]),
];

// ---- Dữ liệu chung ----
const bc = (o = {}) => ({
  MaBC: 'BC000001',
  MaKH: 'KH0001',
  LoaiBC: 'Thuế GTGT',
  Ky: '2026-11',
  TinhTrangPS: 'Có phát sinh',
  NguoiLap: 'ND004',
  HanNop: '2026-12-21',
  TrangThai: 'Nháp',
  MaCV: 'CV000001',
  FileDinhKem: 'https://harness.invalid/f.pdf',
  CanDuyetGD: 'Không',
  CanDuyetKH: 'Có',
  CanXacNhan: 'Có',
  CanNopCQ: 'Có',
  CanChapNhan: 'Có',
  ...o,
});
const nen = (phieu, them = {}) => ({
  NguoiDung: NHAN_VIEN,
  KhachHang: [khach('KH0001')],
  CH_PhanQuyen: PHAN_QUYEN,
  BaoCao: [phieu],
  CongViec: [viec('CV000001', { MaBC: 'BC000001', TrangThai: 'Đang làm' })],
  ...them,
});
const sau = (c) => ({
  bao_cao: { ...c.db_find_('BaoCao', 'BC000001') },
  cong_viec: { ...c.db_find_('CongViec', 'CV000001') },
  yeu_cau: c.db_all_('BaoCao_YeuCau').map((r) => ({ ...r })),
  lich_su: c.db_all_('BaoCao_LichSu').map((r) => r.HanhDong),
});
const hanh_dong = (id, mo_ta, ham, u, p, phieu, them = {}) =>
  kb(id, mo_ta, ham, nen(phieu, them), { u, p }, (c, a) => {
    c[ham](ai(a.u), { maBC: 'BC000001', ...a.p });
    return sau(c);
  });

// ---- G19: gửi duyệt ----
const GUI = [
  hanh_dong('G19-S1', 'Gửi duyệt lần đầu: chốt cờ quy trình', 'bc_submit_', 'ND004', {}, bc(), { CH_QuyTrinhDuyet: [dong_qt({ DuyetGD: 'Có', DuyetKH: 'Không' })] }),
  hanh_dong('G19-S2', 'Thiếu file bắt buộc', 'bc_submit_', 'ND004', {}, bc({ FileDinhKem: '' })),
  hanh_dong('G19-S3', 'Không bắt file', 'bc_submit_', 'ND004', {}, bc({ FileDinhKem: '' }), { CH_QuyTrinhDuyet: [dong_qt({ BatBuocFile: 'Không' })] }),
  hanh_dong('G19-S4', 'Gửi lại khi còn mục chưa xử lý', 'bc_submit_', 'ND004', {}, bc({ TrangThai: 'Trả về' }), {
    BaoCao_YeuCau: [{ ID: 'YC000001', MaBC: 'BC000001', TrangThai: 'Chưa xử lý' }],
  }),
  hanh_dong('G19-S5', 'Gửi lại sau khi xử lý hết, đổi tình trạng phát sinh đổi quy trình', 'bc_submit_', 'ND004', { tinhTrangPS: 'Không phát sinh' }, bc({ TrangThai: 'Trả về' }), {
    BaoCao_YeuCau: [{ ID: 'YC000001', MaBC: 'BC000001', TrangThai: 'Đã xử lý' }],
    CH_QuyTrinhDuyet: [dong_qt({ TinhTrangPS: 'Không phát sinh', DuyetKH: 'Không', NopCQ: 'Không', XacNhanSauNop: 'Không' })],
  }),
  hanh_dong('G19-S6', 'Sai trạng thái', 'bc_submit_', 'ND004', {}, bc({ TrangThai: 'Đã duyệt' })),
];

// ---- Duyệt: mọi tổ hợp cờ ----
const TO_HOP = [];
for (const gd of ['Có', 'Không']) {
  for (const kh of ['Có', 'Không']) {
    for (const nop of ['Có', 'Không']) {
      for (const xn of ['Có', 'Không']) {
        const cap = gd === 'Có' ? 'Chờ GĐ duyệt' : 'Chờ TN duyệt';
        TO_HOP.push(
          hanh_dong(
            `G19-D-${gd === 'Có' ? 1 : 0}${kh === 'Có' ? 1 : 0}${nop === 'Có' ? 1 : 0}${xn === 'Có' ? 1 : 0}`,
            `Duyệt cấp cuối: GĐ=${gd}, KH=${kh}, nộp=${nop}, xác nhận=${xn}`,
            'bc_approve_',
            gd === 'Có' ? 'ND002' : 'ND003',
            {},
            bc({ TrangThai: cap, CanDuyetGD: gd, CanDuyetKH: kh, CanNopCQ: nop, CanXacNhan: xn }),
          ),
        );
      }
    }
  }
}
const DUYET = [
  ...TO_HOP,
  hanh_dong('G19-D1', 'Cấp 1 chuyển sang cấp 2', 'bc_approve_', 'ND003', {}, bc({ TrangThai: 'Chờ TN duyệt', CanDuyetGD: 'Có' })),
  hanh_dong('G19-D2', 'Không tự duyệt', 'bc_approve_', 'ND003', {}, bc({ TrangThai: 'Chờ TN duyệt', NguoiLap: 'ND003' })),
  hanh_dong('G19-D3', 'Admin được tự duyệt', 'bc_approve_', 'ND001', {}, bc({ TrangThai: 'Chờ TN duyệt', NguoiLap: 'ND001' })),
  hanh_dong('G19-D4', 'Nhân viên không có quyền cấp 1', 'bc_approve_', 'ND005', {}, bc({ TrangThai: 'Chờ TN duyệt' }), {
    KhachHang: [khach('KH0001', { NV_PhuTrach: 'ND005' })],
  }),
  hanh_dong('G19-D5', 'Trưởng nhóm không có quyền cấp 2', 'bc_approve_', 'ND003', {}, bc({ TrangThai: 'Chờ GĐ duyệt', CanDuyetGD: 'Có' })),
  hanh_dong('G19-D6', 'Sai trạng thái', 'bc_approve_', 'ND003', {}, bc()),
  hanh_dong('G19-T1', 'Trả về cấp 1, hạn mặc định +2 ngày', 'bc_reject_', 'ND003', { items: [{ NoiDung: 'Sai MST' }, { NoiDung: ' ' }, { NoiDung: 'Thiếu', HanXuLy: '2026-12-30' }] }, bc({ TrangThai: 'Chờ TN duyệt' })),
  hanh_dong('G19-T2', 'Trả về cấp 2', 'bc_reject_', 'ND002', { items: [{ NoiDung: 'x' }] }, bc({ TrangThai: 'Chờ GĐ duyệt' })),
  hanh_dong('G19-T3', 'Trả về không có mục', 'bc_reject_', 'ND003', { items: [] }, bc({ TrangThai: 'Chờ TN duyệt' })),
  hanh_dong('G19-T4', 'Người lập có quyền trả về phiếu của chính mình', 'bc_reject_', 'ND003', { items: [{ NoiDung: 'x' }] }, bc({ TrangThai: 'Chờ TN duyệt', NguoiLap: 'ND003' })),
];

const kh_quyet = (id, mo_ta, quyet, note, phieu) =>
  kb(id, mo_ta, 'bc_customerDecide_', nen(phieu), { quyet, note }, (c, a) => {
    c.bc_customerDecide_(c.db_find_('BaoCao', 'BC000001'), a.quyet, a.note, 'KHU001', 'Khách Thử', 'trong app');
    return sau(c);
  });
const KH = [
  kh_quyet('G19-K1', 'Khách đồng ý, còn phải nộp', 'dong-y', '', bc({ TrangThai: 'Chờ KH duyệt' })),
  kh_quyet('G19-K2', 'Khách đồng ý, không nộp, cần xác nhận', 'dong-y', '', bc({ TrangThai: 'Chờ KH duyệt', CanNopCQ: 'Không' })),
  kh_quyet('G19-K3', 'Khách đồng ý, không nộp, không xác nhận → hoàn tất', 'dong-y', '', bc({ TrangThai: 'Chờ KH duyệt', CanNopCQ: 'Không', CanXacNhan: 'Không' })),
  kh_quyet('G19-K4', 'Khách yêu cầu sửa', 'sua', 'Sai doanh thu', bc({ TrangThai: 'Chờ KH duyệt' })),
  kh_quyet('G19-K5', 'Yêu cầu sửa thiếu nội dung', 'sua', ' ', bc({ TrangThai: 'Chờ KH duyệt' })),
  kh_quyet('G19-K6', 'Không còn ở bước chờ khách', 'dong-y', '', bc({ TrangThai: 'Đã duyệt' })),
];

const NOP = [
  hanh_dong('G19-N1', 'Nộp, chờ chấp nhận', 'bc_filed_', 'ND004', { linkDaKy: 'https://harness.invalid/k.pdf', maGiaoDich: 'GD1' }, bc({ TrangThai: 'Đã duyệt' })),
  hanh_dong('G19-N2', 'Nộp thiếu mã giao dịch', 'bc_filed_', 'ND004', { linkDaKy: 'https://harness.invalid/k.pdf' }, bc({ TrangThai: 'Đã duyệt' })),
  hanh_dong('G19-N3', 'Nộp thiếu file đã ký', 'bc_filed_', 'ND004', { maGiaoDich: 'GD1' }, bc({ TrangThai: 'Đã duyệt' })),
  hanh_dong('G19-N4', 'Không chờ chấp nhận, cần xác nhận', 'bc_filed_', 'ND004', { linkDaKy: 'https://harness.invalid/k.pdf' }, bc({ TrangThai: 'Đã duyệt', CanChapNhan: 'Không' })),
  hanh_dong('G19-N5', 'Không chờ chấp nhận, không xác nhận → hoàn tất', 'bc_filed_', 'ND004', { linkDaKy: 'https://harness.invalid/k.pdf' }, bc({ TrangThai: 'Đã duyệt', CanChapNhan: 'Không', CanXacNhan: 'Không' })),
  hanh_dong('G19-N6', 'Loại không nộp cơ quan', 'bc_filed_', 'ND004', {}, bc({ TrangThai: 'Đã duyệt', CanNopCQ: 'Không' })),
  hanh_dong('G19-A1', 'Cơ quan chấp nhận, chờ quản lý xác nhận', 'bc_accepted_', 'ND004', { ketQua: 'Chấp nhận', link: 'https://harness.invalid/tb.pdf' }, bc({ TrangThai: 'Đã nộp – chờ chấp nhận' })),
  hanh_dong('G19-A2', 'Chấp nhận, không cần xác nhận → hoàn tất', 'bc_accepted_', 'ND004', { ketQua: 'Chấp nhận', link: 'https://harness.invalid/tb.pdf' }, bc({ TrangThai: 'Đã nộp – chờ chấp nhận', CanXacNhan: 'Không' })),
  hanh_dong('G19-A3', 'Chấp nhận thiếu thông báo', 'bc_accepted_', 'ND004', { ketQua: 'Chấp nhận' }, bc({ TrangThai: 'Đã nộp – chờ chấp nhận' })),
  hanh_dong('G19-A4', 'Cơ quan không chấp nhận', 'bc_accepted_', 'ND004', { ketQua: 'Không chấp nhận', ghiChu: 'Sai kỳ' }, bc({ TrangThai: 'Đã nộp – chờ chấp nhận' })),
  hanh_dong('G19-A5', 'Không chấp nhận thiếu lý do', 'bc_accepted_', 'ND004', { ketQua: 'Không chấp nhận' }, bc({ TrangThai: 'Đã nộp – chờ chấp nhận' })),
  hanh_dong('G19-A6', 'Chưa chọn kết quả', 'bc_accepted_', 'ND004', {}, bc({ TrangThai: 'Đã nộp – chờ chấp nhận' })),
];

const DU5 = { mst: true, ky: true, maGD: true, chapNhan: true, hanNop: true };
const XN = [
  hanh_dong('G20-01', 'Xác nhận đủ 5 mục', 'bc_confirm_', 'ND003', { checklist: DU5 }, bc({ TrangThai: 'Chờ QL xác nhận' })),
  hanh_dong('G20-02', 'Thiếu 1 trong 5 mục', 'bc_confirm_', 'ND003', { checklist: { ...DU5, maGD: false } }, bc({ TrangThai: 'Chờ QL xác nhận' })),
  hanh_dong('G20-03', 'Loại không chờ chấp nhận: 3 mục', 'bc_confirm_', 'ND003', { checklist: { mst: true, ky: true, hanNop: true } }, bc({ TrangThai: 'Chờ QL xác nhận', CanChapNhan: 'Không' })),
  hanh_dong('G20-04', 'Loại không nộp: 2 mục', 'bc_confirm_', 'ND003', { checklist: { ketQua: true, ky: true } }, bc({ TrangThai: 'Chờ QL xác nhận', CanNopCQ: 'Không' })),
  hanh_dong('G20-05', 'Yêu cầu kiểm tra lại', 'bc_confirm_', 'ND003', { recheck: true, ghiChu: 'Xem lại' }, bc({ TrangThai: 'Chờ QL xác nhận', KetQuaCQ: 'Chấp nhận' })),
  hanh_dong('G20-06', 'Kiểm tra lại thiếu nội dung', 'bc_confirm_', 'ND003', { recheck: true }, bc({ TrangThai: 'Chờ QL xác nhận' })),
  hanh_dong('G20-07', 'Người lập không tự xác nhận', 'bc_confirm_', 'ND003', { checklist: DU5 }, bc({ TrangThai: 'Chờ QL xác nhận', NguoiLap: 'ND003' })),
  hanh_dong('G20-08', 'Đánh dấu xử lý yêu cầu', 'bc_resolve_', 'ND004', { id: 'YC000001', ghiChu: 'Đã sửa' }, bc({ TrangThai: 'Trả về' }), {
    BaoCao_YeuCau: [{ ID: 'YC000001', MaBC: 'BC000001', TrangThai: 'Chưa xử lý' }],
  }),
  hanh_dong('G20-09', 'Xử lý yêu cầu thiếu ghi chú', 'bc_resolve_', 'ND004', { id: 'YC000001' }, bc({ TrangThai: 'Trả về' }), {
    BaoCao_YeuCau: [{ ID: 'YC000001', MaBC: 'BC000001', TrangThai: 'Chưa xử lý' }],
  }),
  kb('G20-10', 'Danh sách mục xác nhận theo quy trình', 'bc_checklist_', {}, {}, (c) =>
    [
      { CanNopCQ: 'Không' },
      { CanNopCQ: 'Có', CanChapNhan: 'Không' },
      { CanNopCQ: 'Có', CanChapNhan: 'Có' },
      { CanNopCQ: '', CanChapNhan: '' },
    ].map((x) => c.bc_checklist_(x).map((m) => m[0])),
  ),
];

const TRANG_THAI = ['Nháp', 'Chờ TN duyệt', 'Chờ GĐ duyệt', 'Chờ KH duyệt', 'Đã duyệt', 'Đã nộp – chờ chấp nhận', 'Chờ QL xác nhận', 'Hoàn tất', 'Trả về'];
const thao_tac = (id, mo_ta, u, o = {}) =>
  kb(id, mo_ta, 'bc_actions_', { CH_PhanQuyen: PHAN_QUYEN }, { u, o }, (c, a) =>
    Object.fromEntries(TRANG_THAI.map((tt) => [tt, c.bc_actions_(ai(a.u), bc({ ...a.o, TrangThai: tt }))])),
  );
const TT = [
  thao_tac('G19-X1', 'Nhân viên lập phiếu', 'ND004'),
  thao_tac('G19-X2', 'Trưởng nhóm', 'ND003'),
  thao_tac('G19-X3', 'Quản lý', 'ND002'),
  thao_tac('G19-X4', 'Trưởng nhóm là người lập', 'ND003', { NguoiLap: 'ND003' }),
  thao_tac('G19-X5', 'Admin là người lập', 'ND001', { NguoiLap: 'ND001' }),
  thao_tac('G19-X6', 'Khách hàng', 'KH'),
  thao_tac('G19-X7', 'Quản lý, loại không nộp', 'ND002', { CanNopCQ: 'Không' }),
  kb('G21-01', 'Trạng thái khách được thấy', 'BC_VISIBLE_KH', {}, {}, (c) => TRANG_THAI.filter((tt) => c.BC_VISIBLE_KH.includes(tt))),
  kb('G21-02', 'Người duyệt cấp 1 để gửi thông báo', 'bc_approver1_', { NguoiDung: NHAN_VIEN, KhachHang: [khach('KH0001'), khach('KH0002', { TruongNhom: 'ND002' })] }, {}, (c) => [
    c.bc_approver1_({ NguoiLap: 'ND004', MaKH: 'KH0002' }),
    c.bc_approver1_({ NguoiLap: 'ND002', MaKH: 'KH0002' }),
    c.bc_approver1_({ NguoiLap: 'ND002', MaKH: 'KHXXXX' }),
  ]),
];

const nhac = (id, mo_ta, phieu) =>
  kb(id, mo_ta, 'bc_reminders_', { NguoiDung: NHAN_VIEN, KhachHang: [khach('KH0001')], BaoCao: phieu }, {}, (c) => {
    const gui = [];
    c.bc_notify_ = (nguoi_nhan, tieu_de, noi_dung) => gui.push({ nguoi_nhan, tieu_de, noi_dung });
    const so = c.bc_reminders_();
    return { so, gui };
  });
const p = (so, o) => bc({ MaBC: `BC00000${so}`, HanNop: '2027-01-30', ...o });
const NHAC = [
  nhac('G22-01', 'Chưa có thông báo chấp nhận: 0, 1, 3 ngày', [
    p(1, { TrangThai: 'Đã nộp – chờ chấp nhận', NgayNopCQ: '2026-12-10' }),
    p(2, { TrangThai: 'Đã nộp – chờ chấp nhận', NgayNopCQ: '2026-12-09' }),
    p(3, { TrangThai: 'Đã nộp – chờ chấp nhận', NgayNopCQ: '2026-12-07' }),
    p(4, { TrangThai: 'Đã nộp – chờ chấp nhận', NgayNopCQ: '2026-12-01', CanChapNhan: 'Không' }),
  ]),
  nhac('G22-02', 'Khách chưa duyệt từ 2 ngày', [
    p(1, { TrangThai: 'Chờ KH duyệt', NgayGuiKH: '2026-12-08 10:00:00' }),
    p(2, { TrangThai: 'Chờ KH duyệt', NgayGuiKH: '2026-12-09 10:00:00' }),
    p(3, { TrangThai: 'Chờ KH duyệt', NgayGuiKH: '' }),
  ]),
  nhac('G22-03', 'Sắp đến hạn, quá hạn, trạng thái đã nộp không nhắc hạn', [
    p(1, { HanNop: '2026-12-12' }),
    p(2, { HanNop: '2026-12-13' }),
    p(3, { HanNop: '2026-12-09', TrangThai: 'Trả về' }),
    p(4, { HanNop: '2026-12-01', TrangThai: 'Hoàn tất' }),
    p(5, { HanNop: '2026-12-01', TrangThai: 'Chờ QL xác nhận' }),
    p(6, { HanNop: '' }),
  ]),
];

export const KICH_BAN_BAO_CAO = [...G18, ...GUI, ...DUYET, ...KH, ...NOP, ...XN, ...TT, ...NHAC];
