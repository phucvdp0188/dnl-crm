// G9–G12: trạng thái, thu nhanh, giảm trừ, đọc kỳ và tiền của nợ cũ.
import { ADMIN, KH, NHAN_VIEN, cong_no, dich_vu, khach, thanh_toan } from './chung.mjs';

const KH2 = 'KH002';

const thuan = (id, mo_ta, ham, args, chay, du_lieu = {}) => ({
  id,
  mo_ta,
  ham,
  hom_nay: '2026-10-20',
  du_lieu,
  args,
  chay,
});

const vector_thu = (id, mo_ta, du_lieu, args, hom_nay = '2026-10-20') => ({
  id,
  mo_ta,
  ham: 'debt_quickPay_',
  hom_nay,
  du_lieu,
  args: { user: NHAN_VIEN, ...args },
  chay: (ctx, a) => ctx.debt_quickPay_(a.user, a.p),
});

const vector_giam_tru = (id, mo_ta, du_lieu, p, user = ADMIN) => ({
  id,
  mo_ta,
  ham: 'cn_adjust_',
  hom_nay: '2026-10-20',
  du_lieu,
  args: { user, p },
  chay: (ctx, a) => ctx.cn_adjust_(a.user, a.p),
});

const HAI_DONG = {
  KhachHang: [khach()],
  CH_DichVu: [dich_vu()],
  CongNo: [
    cong_no({ MaCN: 'CN000001', Ky: '2026-08', HanTT: '2026-09-10', TongTien: 1_000_000, ConLai: 1_000_000 }), // prettier-ignore
    cong_no({ MaCN: 'CN000002', Ky: '2026-09', HanTT: '2026-10-12', TongTien: 800_000, ConLai: 800_000 }), // prettier-ignore
  ],
};

export const KICH_BAN_THU = [
  // ---- G9: debtStatus_, cn_tinh_ ----
  thuan(
    'trang-thai-ma-tran',
    'debtStatus_ mọi tổ hợp (tổng, đã thu)',
    'debtStatus_',
    {
      ds: [
        [0, 0],
        [1_000_000, 0],
        [1_000_000, 400_000],
        [1_000_000, 1_000_000],
        [1_000_000, 1_200_000],
        [0, 500_000],
      ],
    },
    (ctx, a) => a.ds.map(([t, d]) => ({ tong: t, da_thu: d, trang_thai: ctx.debtStatus_(t, d) })),
  ),
  thuan(
    'trang-thai-cn-tinh',
    'cn_tinh_: ConLai = TongTien − DaThu − GiamTru',
    'cn_tinh_',
    {
      ds: [
        { TongTien: 1_000_000, GiamTru: 0, daThu: 0 },
        { TongTien: 1_000_000, GiamTru: 200_000, daThu: 300_000 },
        { TongTien: 1_000_000, GiamTru: 1_000_000, daThu: 0 },
        { TongTien: 1_000_000, GiamTru: 0, daThu: 1_500_000 },
        { TongTien: 0, GiamTru: 0, daThu: 0 },
      ],
    },
    (ctx, a) => a.ds.map((x) => ctx.cn_tinh_(x, x.daThu)),
  ),

  // ---- G10: thu nhanh ----
  vector_thu('thu-dung-tong', 'thu đúng tổng còn lại của hai dòng', HAI_DONG, {
    p: { maCN: ['CN000001', 'CN000002'], soTien: '', ngay: '2026-10-20' },
  }),
  vector_thu('thu-mot-phan', 'thu 1.500.000 → dòng cũ nhất đủ, dòng sau còn 300.000', HAI_DONG, {
    p: { maCN: ['CN000001', 'CN000002'], soTien: 1_500_000, ngay: '2026-10-20' },
  }),
  vector_thu('thu-thu-tu-theo-han-va-ky', 'thứ tự phân bổ theo HanTT + Ky (chọn đảo thứ tự)', HAI_DONG, { // prettier-ignore
    p: { maCN: ['CN000002', 'CN000001'], soTien: 1_200_000 },
  }),
  vector_thu('thu-vuot-tong', 'thu lớn hơn tổng còn lại → từ chối', HAI_DONG, {
    p: { maCN: ['CN000001', 'CN000002'], soTien: 2_000_000 },
  }),
  vector_thu('thu-so-tien-0', 'số tiền 0 → từ chối', HAI_DONG, {
    p: { maCN: ['CN000001'], soTien: 0 },
  }),
  vector_thu(
    'thu-co-dong-cho-so-lieu',
    'có dòng Chờ số liệu → từ chối cả phiếu',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', TongTien: 1_000_000, ConLai: 1_000_000 }),
        cong_no({ MaCN: 'CN000002', Ky: '2026-09', TrangThai: 'Chờ số liệu', TongTien: 0, ConLai: 0 }), // prettier-ignore
      ],
    },
    { p: { maCN: ['CN000001', 'CN000002'], soTien: 500_000 } },
  ),
  vector_thu(
    'thu-bo-dong-con-lai-0',
    'bỏ dòng ConLai ≤ 0, chỉ thu dòng còn nợ',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', TongTien: 1_000_000, DaThu: 1_000_000, ConLai: 0, TrangThai: 'Đã thu' }), // prettier-ignore
        cong_no({ MaCN: 'CN000002', Ky: '2026-09', TongTien: 600_000, ConLai: 600_000 }),
      ],
    },
    { p: { maCN: ['CN000001', 'CN000002'], soTien: '' } },
  ),
  vector_thu(
    'thu-tat-ca-da-thu',
    'mọi dòng đã thu đủ → từ chối',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', TongTien: 1_000_000, DaThu: 1_000_000, ConLai: 0, TrangThai: 'Đã thu' }), // prettier-ignore
      ],
    },
    { p: { maCN: ['CN000001'], soTien: '' } },
  ),
  vector_thu(
    'thu-khac-khach',
    'hai dòng khác khách → từ chối',
    {
      KhachHang: [khach(), khach({ MaKH: KH2, TenDN: 'Công ty B' })],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', TongTien: 500_000, ConLai: 500_000 }),
        cong_no({ MaCN: 'CN000002', MaKH: KH2, TongTien: 500_000, ConLai: 500_000 }),
      ],
    },
    { p: { maCN: ['CN000001', 'CN000002'], soTien: '' } },
  ),
  vector_thu('thu-khong-tim-thay-dong', 'mã công nợ không tồn tại → từ chối', HAI_DONG, {
    p: { maCN: ['CN999999'], soTien: '' },
  }),
  vector_thu('thu-khong-chon-dong', 'không chọn dòng nào → từ chối', HAI_DONG, {
    p: { maCN: [], soTien: '' },
  }),
  vector_thu('thu-ngay-sau-hom-nay', 'ngày thu sau hôm nay → từ chối', HAI_DONG, {
    p: { maCN: ['CN000001'], soTien: 100_000, ngay: '2026-10-21' },
  }),
  vector_thu(
    'thu-han-tt-trong',
    'HanTT trống: vẫn sắp được (chuỗi rỗng + Ky)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', Ky: '2026-09', HanTT: '2026-10-12', TongTien: 500_000, ConLai: 500_000 }), // prettier-ignore
        cong_no({ MaCN: 'CN000002', Ky: '2026-08', HanTT: '', TongTien: 700_000, ConLai: 700_000 }),
      ],
    },
    { p: { maCN: ['CN000001', 'CN000002'], soTien: 900_000 } },
  ),
  vector_thu(
    'thu-hai-dong-cung-han-khac-ky',
    'hai dòng cùng HanTT, khác Ky → kỳ nhỏ hơn trước',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', Ky: '2026-09', HanTT: '2026-10-12', TongTien: 500_000, ConLai: 500_000 }), // prettier-ignore
        cong_no({ MaCN: 'CN000002', Ky: '2026-08', HanTT: '2026-10-12', TongTien: 700_000, ConLai: 700_000 }), // prettier-ignore
      ],
    },
    { p: { maCN: ['CN000001', 'CN000002'], soTien: 800_000 } },
  ),
  vector_thu(
    'thu-dong-co-giam-tru',
    'dòng có giảm trừ: chỉ thu phần ConLai còn lại',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', TongTien: 1_000_000, GiamTru: 300_000, ConLai: 700_000 }),
      ],
    },
    { p: { maCN: ['CN000001'], soTien: '' } },
  ),

  // ---- G11: giảm trừ ----
  vector_giam_tru(
    'giam-tru-hop-le',
    'giảm trừ 300.000 có lý do → ConLai, TrangThai mới',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ TongTien: 1_000_000, ConLai: 1_000_000 })],
    },
    { maCN: 'CN000001', soTien: 300_000, loai: 'Xóa nợ không thu được', lyDo: 'Khách đã giải thể' },
  ),
  vector_giam_tru(
    'giam-tru-het-con-lai',
    'giảm trừ đúng phần còn phải thu → Đã thu',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ TongTien: 1_000_000, DaThu: 400_000, ConLai: 600_000, TrangThai: 'Thu 1 phần' }),
      ],
    },
    { maCN: 'CN000001', soTien: 600_000, loai: 'Điều chỉnh khác', lyDo: 'Chốt công nợ cuối năm' },
  ),
  vector_giam_tru(
    'giam-tru-vuot-toi-da',
    'giảm trừ lớn hơn (TongTien − DaThu) → từ chối',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ TongTien: 1_000_000, DaThu: 400_000, ConLai: 600_000, TrangThai: 'Thu 1 phần' }),
      ],
    },
    { maCN: 'CN000001', soTien: 700_000, loai: 'Điều chỉnh khác', lyDo: 'Quá số còn lại' },
  ),
  vector_giam_tru(
    'giam-tru-ly-do-ngan',
    'lý do dưới 5 ký tự → từ chối',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ TongTien: 1_000_000, ConLai: 1_000_000 })],
    },
    { maCN: 'CN000001', soTien: 100_000, loai: 'Điều chỉnh khác', lyDo: 'abc' },
  ),
  vector_giam_tru(
    'giam-tru-bo-ve-0',
    'giảm trừ 0 → bỏ giảm trừ, xóa lý do',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ TongTien: 1_000_000, GiamTru: 300_000, ConLai: 700_000, LyDoGiamTru: 'Điều chỉnh khác: cũ (Lê Quản Trị, 01/10/2026)' }), // prettier-ignore
      ],
    },
    { maCN: 'CN000001', soTien: 0, loai: '', lyDo: '' },
  ),
  vector_giam_tru(
    'giam-tru-loai-khong-hop-le',
    'loại ngoài danh sách → về "Điều chỉnh khác"',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ TongTien: 1_000_000, ConLai: 1_000_000 })],
    },
    { maCN: 'CN000001', soTien: 50_000, loai: 'Loại lạ', lyDo: 'Thỏa thuận với khách' },
  ),
  vector_giam_tru(
    'giam-tru-khong-phai-admin',
    'người không phải Admin → từ chối (Q13: hệ mới dùng mã quyền CN_GIAMTRU)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ TongTien: 1_000_000, ConLai: 1_000_000 })],
    },
    { maCN: 'CN000001', soTien: 50_000, loai: 'Điều chỉnh khác', lyDo: 'Thỏa thuận với khách' },
    NHAN_VIEN,
  ),
  vector_giam_tru(
    'giam-tru-khong-tim-thay',
    'mã công nợ không tồn tại → từ chối',
    { KhachHang: [khach()], CH_DichVu: [dich_vu()], CongNo: [] },
    { maCN: 'CN999999', soTien: 0, loai: '', lyDo: '' },
  ),

  // ---- G12: đọc kỳ và tiền của nợ cũ ----
  thuan(
    'no-cu-doc-ky',
    'cn_oldKy_: mọi dạng kỳ đọc được và dạng không đọc được',
    'cn_oldKy_',
    {
      ds: [
        '2024',
        '2024-12',
        '2024-1',
        '12/2024',
        'Q4/2024',
        'Quý 4/2024',
        '2024-Q4',
        'năm 2024',
        'tháng 3/2024',
        '15/03/2024',
        '15/03/24',
        '2024-03-05 10:00',
        '45000',
        '2024-13',
        'rác',
        '',
      ],
    },
    (ctx, a) => a.ds.map((v) => ({ vao: v, ra: ctx.cn_oldKy_(v) })),
  ),
  // `imp_date_` của hệ cũ không kiểm tháng/ngày, nên ngày vô lý vẫn ra kỳ (`'2024-13'`).
  // Hệ mới trả null — một dòng trong `khac-co-chu-dich.md` (`ngay-nhap-khong-hop-le`).
  thuan(
    'no-cu-doc-ky-khong-hop-le',
    'cn_oldKy_: ngày có tháng hoặc ngày vô lý (hệ cũ không kiểm)',
    'cn_oldKy_',
    { ds: ['2024-13-05', '2024-00-10', '2024-02-30', '2024-04-31', '31/02/2024'] },
    (ctx, a) => a.ds.map((v) => ({ vao: v, ra: ctx.cn_oldKy_(v) })),
  ),
  thuan(
    'no-cu-doc-tien',
    'cn_money_: chuỗi tiền nhiều dạng, null khi không đọc được',
    'cn_money_',
    {
      ds: [
        1234.6,
        1234.5,
        '1.234.000',
        '1,234,000',
        '1234000',
        '12 000 đ',
        '1,5',
        '1.5',
        '-1.000.000',
        'abc',
        '',
      ],
    },
    (ctx, a) => a.ds.map((v) => ({ vao: v, ra: ctx.cn_money_(v) })),
  ),
  thuan(
    'no-cu-lam-tron-dong',
    'money_: làm tròn nửa đồng lên (số âm theo Math.round)',
    'money_',
    { ds: [0.5, 1.5, -0.5, -1.5, 2.49, 2.5, '', null, 'abc'] },
    (ctx, a) => a.ds.map((v) => ({ vao: v, ra: ctx.money_(v) })),
  ),
  {
    id: 'thu-gom-quy-de-nghi',
    mo_ta: 'cn_quyGroup_: gom các tháng cùng quý còn phải thu',
    ham: 'cn_quyGroup_',
    hom_nay: '2026-10-20',
    du_lieu: {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', Ky: '2026-07', TongTien: 500_000, ConLai: 500_000, DienGiai: '[DVK00001] Kế toán thuế – Phí cố định · Thu theo Quý 3/2026' }), // prettier-ignore
        cong_no({ MaCN: 'CN000002', Ky: '2026-08', TongTien: 500_000, ConLai: 500_000, DienGiai: '[DVK00001] Kế toán thuế – Phí cố định · Thu theo Quý 3/2026' }), // prettier-ignore
        cong_no({ MaCN: 'CN000003', Ky: '2026-09', TongTien: 500_000, DaThu: 500_000, ConLai: 0, TrangThai: 'Đã thu', DienGiai: '[DVK00001] Kế toán thuế – Phí cố định · Thu theo Quý 3/2026' }), // prettier-ignore
        cong_no({ MaCN: 'CN000004', Ky: '2026-10', TongTien: 500_000, ConLai: 500_000, DienGiai: '[DVK00001] Kế toán thuế – Phí cố định · Thu theo Quý 4/2026' }), // prettier-ignore
      ],
      ThanhToan: [thanh_toan({ SoTien: 500_000, DanhSachCN: 'CN000003:500000' })],
    },
    args: { maCN: ['CN000001'] },
    chay: (ctx, a) => ctx.cn_quyGroup_(a.maCN.map((id) => ctx.db_find_('CongNo', id))).map((c) => c.MaCN), // prettier-ignore
  },
  {
    id: 'thu-tuoi-no',
    mo_ta: 'debt_view_: số ngày quá hạn và nhãn tuổi nợ',
    ham: 'debt_view_',
    hom_nay: '2026-12-08',
    du_lieu: {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', HanTT: '2026-12-10', TongTien: 100, ConLai: 100 }),
        cong_no({ MaCN: 'CN000002', HanTT: '2026-11-20', TongTien: 100, ConLai: 100 }),
        cong_no({ MaCN: 'CN000003', HanTT: '2026-10-20', TongTien: 100, ConLai: 100 }),
        cong_no({ MaCN: 'CN000004', HanTT: '2026-08-20', TongTien: 100, ConLai: 100 }),
        cong_no({ MaCN: 'CN000005', HanTT: '2026-08-20', TongTien: 100, DaThu: 100, ConLai: 0, TrangThai: 'Đã thu' }), // prettier-ignore
      ],
    },
    args: { ds: ['CN000001', 'CN000002', 'CN000003', 'CN000004', 'CN000005'] },
    chay: (ctx, a) =>
      a.ds.map((id) => {
        const v = ctx.debt_view_(ctx.db_find_('CongNo', id));
        return { ma: id, so_ngay_qua_han: v.SoNgayQuaHan, tuoi_no: v.TuoiNo };
      }),
  },
];
