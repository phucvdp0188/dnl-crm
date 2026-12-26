import { describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { TIEU_DE_SHEET, sheet_goc } from '../legacy/sheets.js';
import { id_cua_ma } from '../uuid.js';
import { sinh_du_lieu_gia } from './fake.js';
import { transform, type BanGhi } from './transform.js';

function thanh_sheet(bo: ReturnType<typeof sinh_du_lieu_gia>): Map<string, Sheet> {
  return new Map(
    [...bo.sheet].map(([ten, dong]) => [
      ten,
      { ten, cot: [...TIEU_DE_SHEET[sheet_goc(ten)]!], dong },
    ]),
  );
}

describe('fake', () => {
  it('tất định theo seed', () => {
    const a = sinh_du_lieu_gia({ khach: 20, seed: 7 });
    const b = sinh_du_lieu_gia({ khach: 20, seed: 7 });
    expect([...a.sheet]).toEqual([...b.sheet]);
    expect(sinh_du_lieu_gia({ khach: 20, seed: 8 }).sheet.get('KhachHang')).not.toEqual(
      a.sheet.get('KhachHang'),
    );
  });

  it('đủ sheet, tiêu đề đúng, có số 0 đầu', () => {
    const bo = sinh_du_lieu_gia({ khach: 200, seed: 42 });
    expect(bo.sheet.get('KhachHang')).toHaveLength(200);
    for (const ten of Object.keys(TIEU_DE_SHEET)) {
      expect(bo.sheet.get(ten)?.length, ten).toBeGreaterThan(0);
      expect(Object.keys(bo.sheet.get(ten)![0]!).sort(), ten).toEqual(
        [...TIEU_DE_SHEET[ten]!].sort(),
      );
    }
    expect(bo.sheet.get('KhachHang')!.some((k) => k.MST?.startsWith('0'))).toBe(true);
  });
});

describe('transform trên dữ liệu giả sạch', () => {
  const kq = transform(thanh_sheet(sinh_du_lieu_gia({ khach: 40, seed: 3 })), new Map());
  const ban_ghi = (b: string) => kq.bang.get(b) ?? [];
  const theo_code = (b: string, code: string) => ban_ghi(b).find((d) => d.code === code) as BanGhi;

  it('không có lỗi, chỉ bỏ cài đặt không được chuyển', () => {
    expect(kq.issues.ds.filter((i) => i.muc_do === 'loi')).toEqual([]);
    for (const [sheet, tk] of Object.entries(kq.thong_ke)) {
      // 6 cài đặt của bộ giả ngoài danh sách (`mapping/cai-dat.ts`), gồm hai bí mật.
      expect(tk.so_bo, sheet).toBe({ CH_DanhMuc: 6 }[sheet] ?? 0);
    }
  });

  it('khóa tất định, khóa ngoại trỏ đúng id', () => {
    const kh = ban_ghi('crm.khach_hang')[0]!;
    expect(kh.id).toBe(id_cua_ma('crm.khach_hang', String(kh.code)));
    const nv = ban_ghi('sys.users').map((u) => u.id);
    expect(nv).toContain(kh.nv_phu_trach);
  });

  it('enum → mã, MST giữ chuỗi, tiền là chuỗi số', () => {
    for (const d of ban_ghi('crm.khach_hang')) {
      expect(d.trang_thai).toMatch(/^[a-z_]+$/);
      if (d.mst) expect(d.mst).toMatch(/^0\d{9}(-\d{3})?$/);
    }
    for (const d of ban_ghi('sales.don_hang')) expect(d.tong_tien).toMatch(/^\d+$/);
  });

  it('gia hạn dịch vụ, chữ ký số (S18): mã giữ nguyên, enum → mã, chuỗi thay thế nối đúng', () => {
    const cks = ban_ghi('crm.chu_ky_so');
    const dv = ban_ghi('crm.dich_vu_co_han');
    expect(cks.length).toBe(Math.round(40 * 1.2));
    expect(dv.length).toBe(Math.round(40 * 0.7));
    const c1 = theo_code('crm.chu_ky_so', 'CKS00001');
    expect(c1.id).toBe(id_cua_ma('crm.chu_ky_so', 'CKS00001'));
    for (const d of cks) {
      expect(d.goi_nam).toMatch(/^nam_[1-4]$/);
      expect(String(d.den_ngay) >= String(d.tu_ngay)).toBe(true);
      expect(d.trang_thai_sd ?? 'dang_dung').toMatch(/^(dang_dung|da_thay_the|ngung_su_dung)$/);
      expect(d.thay_bang_id === null || cks.some((x) => x.id === d.thay_bang_id)).toBe(true);
    }
    // Trạng thái trống ở nguồn → null (nghĩa là đang dùng).
    expect(cks.some((d) => d.trang_thai_sd === null)).toBe(true);
    const thay = cks.find((d) => d.trang_thai_sd === 'da_thay_the')!;
    expect(thay.thay_bang_id).not.toBeNull();
    for (const d of dv) expect(d.trang_thai).toMatch(/^(dang_dung|da_gia_han|ngung)$/);
    expect(kq.thong_ke.ChuKySo?.so_dong).toBe(cks.length);
  });

  it('tách bảng con và gộp sheet lưu trữ', () => {
    expect(ban_ghi('sales.bao_gia_dong').length).toBeGreaterThan(ban_ghi('sales.bao_gia').length);
    expect(ban_ghi('ops.cong_viec_checklist').length).toBeGreaterThan(0);
    expect(ban_ghi('ops.cong_viec').some((d) => d.luu_tru === true)).toBe(true);
    expect(
      ban_ghi('fin.phan_bo_thanh_toan').every((d) => /^CN\d{6}$/.test(String(d.cong_no_code))),
    ).toBe(true);
  });

  it('công nợ: kỳ, nguồn, nhãn quý và sheet lưu trữ', () => {
    const cn = ban_ghi('fin.cong_no');
    const thang = cn.find((d) => d.loai_ky === 'thang')!;
    expect(thang.ngay_dau_ky).toBe(`${String(thang.ky)}-01`);
    const quy = cn.find((d) => d.loai_ky === 'quy')!;
    expect(String(quy.ky)).toMatch(/^\d{4}-Q[1-4]$/);
    expect(String(quy.ngay_dau_ky)).toMatch(/^\d{4}-(01|04|07|10)-01$/);
    expect(quy.quy_thu).toBe(quy.ky); // nhãn "· Thu theo Quý n/YYYY" đã tách khỏi diễn giải
    expect(String(quy.dien_giai)).not.toContain('Thu theo Quý');
    const nam = cn.find((d) => d.loai_ky === 'nam')!;
    expect(nam.ngay_dau_ky).toBe(`${String(nam.ky)}-01-01`);

    // `[DVK…]` → phí định kỳ + kh_dich_vu_id; `[NOCU]` → nợ cũ; còn lại → nhập tay.
    const dvk = new Set(ban_ghi('crm.kh_dich_vu').map((d) => d.id));
    const pdk = cn.filter((d) => d.nguon === 'phi_dinh_ky');
    expect(pdk.length).toBeGreaterThan(0);
    expect(pdk.every((d) => dvk.has(d.kh_dich_vu_id))).toBe(true);
    expect(cn.some((d) => d.nguon === 'no_cu')).toBe(true);
    expect(cn.some((d) => d.nguon === 'nhap_tay')).toBe(true);
    expect(cn.every((d) => !String(d.dien_giai ?? '').startsWith('['))).toBe(true);
    expect(cn.every((d) => d.con_lai === undefined)).toBe(true); // cột sinh: không nạp

    // Sheet lưu trữ CongNo_LT và `da_thu_khi_lap` = DaThu chưa có phiếu thu.
    expect(cn.some((d) => d.luu_tru === true)).toBe(true);
    const pb = new Map<string, bigint>();
    for (const x of ban_ghi('fin.phan_bo_thanh_toan')) {
      const id = String(x.cong_no_id);
      pb.set(id, (pb.get(id) ?? 0n) + BigInt(String(x.so_tien)));
    }
    for (const d of cn) {
      const con = BigInt(String(d.da_thu)) - (pb.get(String(d.id)) ?? 0n);
      expect(d.da_thu_khi_lap, String(d.code)).toBe(String(con > 0n ? con : 0n));
    }
    expect(cn.some((d) => BigInt(String(d.da_thu_khi_lap)) > 0n)).toBe(true);
  });

  it('bậc thang: thứ tự dòng, "trở lên" và bậc không có hóa đơn', () => {
    const bt = ban_ghi('sales.bac_thang');
    expect(bt.map((d) => d.thu_tu)).toEqual(bt.map((_, i) => i + 1));
    expect(bt.some((d) => d.den_so_hd === null && Number(d.tu_so_hd) > 0)).toBe(true);
    // Dòng 0–0 là bậc "không có hóa đơn" chỉ khi khung còn bậc khác có TuSoHD > 0.
    const khung = (d: BanGhi) =>
      `${String(d.ma_dv)}|${String(d.khach_hang_id ?? '')}|${String(d.linh_vuc ?? '')}`;
    for (const d of bt) {
      const co_bac_duong = bt.some((x) => khung(x) === khung(d) && Number(x.tu_so_hd) > 0);
      const la_0_0 = Number(d.tu_so_hd) === 0 && d.den_so_hd === null;
      expect(d.chi_khi_khong_hd, String(d.code)).toBe(la_0_0 && co_bac_duong);
    }
    expect(bt.some((d) => d.chi_khi_khong_hd === true)).toBe(true);
    expect(bt.some((d) => Number(d.tu_so_hd) === 0 && d.chi_khi_khong_hd === false)).toBe(true);
    // `thu_tu` của dịch vụ cũng lấy từ số dòng nguồn.
    expect(ban_ghi('sales.dich_vu').map((d) => d.thu_tu)).toEqual(
      ban_ghi('sales.dich_vu').map((_, i) => i + 1),
    );
  });

  it('hóa đơn tháng: không phát sinh và ToKhaiXNK trống khác 0', () => {
    const hdt = ban_ghi('fin.hoa_don_thang');
    expect(hdt.some((d) => d.khong_phat_sinh === true)).toBe(true);
    expect(hdt.some((d) => d.to_khai_xnk === null)).toBe(true);
    expect(hdt.some((d) => d.to_khai_xnk === 0)).toBe(true);
  });

  it('nhắc nợ, đối chiếu, gia hạn, rủi ro nợ', () => {
    const nn = ban_ghi('fin.nhac_no');
    expect(nn.some((d) => d.loai === 'rui_ro_ket_qua')).toBe(true);
    expect(nn.some((d) => d.loai === 'thong_bao_no_1')).toBe(true);
    expect(nn.some((d) => d.loai === 'thong_bao_tam_ngung')).toBe(true);
    expect(ban_ghi('fin.doi_chieu').every((d) => d.token === undefined)).toBe(true);
    expect(ban_ghi('fin.gia_han_tt_cong_no').length).toBeGreaterThan(0);
    expect(ban_ghi('fin.rui_ro_no_nhat_ky')[0]!.noi_dung).toBeTruthy();
    expect(ban_ghi('fin.rui_ro_no').every((d) => Number(d.muc) >= 1 && Number(d.muc) <= 3)).toBe(
      true,
    );
  });

  it('CaiDat tách tên và giá trị; ma trận quyền như mặc định', () => {
    const vat = ban_ghi('sys.cai_dat').find((d) => d.ten === 'VAT_MacDinh');
    expect(vat?.gia_tri).toBe('8%');
    expect(theo_code('sys.users', 'ND001').role_id).toBe('AD');
    expect(kq.ma_tran_quyen?.vai_tro.KH).toContain('KH_XEM');
    expect(kq.ma_tran_quyen?.vai_tro.KH).not.toContain('KH_SUA');
    expect(kq.issues.ds.filter((i) => i.ma_loi === 'quyen_trung')).toHaveLength(6);
  });
});

describe('trao đổi trên công việc, dự án', () => {
  const bo = sinh_du_lieu_gia({ khach: 20, seed: 5 });
  const [mot, hai] = bo.sheet.get('TraoDoiNB')!;
  mot!.NhacTen = 'ND001, ND002';
  mot!.MaND = 'HỆ THỐNG';
  hai!.MaDT = 'CV999999';
  bo.sheet.get('DuAn_TraoDoi')![0]!.MaDA = 'DA9999';
  const kq = transform(thanh_sheet(bo), new Map());

  it('nối đúng việc, người được nhắc; dòng đề xuất sang bảng riêng', () => {
    const b = kq.bang.get('ops.cong_viec_binh_luan')!.find((d) => d.code === mot!.ID)!;
    expect(b.cong_viec_id).toBe(id_cua_ma('ops.cong_viec', mot!.MaDT!));
    expect(b.nhac_ten).toEqual([id_cua_ma('sys.users', 'ND001'), id_cua_ma('sys.users', 'ND002')]);
    expect(b.nguoi).toBeNull();
    expect(kq.thong_ke.TraoDoiNB!.so_bo).toBe(1);
    expect(kq.bang.get('ops.de_xuat_binh_luan')).toHaveLength(3);
    expect(kq.bang.get('ops.cong_viec_binh_luan')).toHaveLength(26);
  });

  it('dòng trỏ việc, dự án không còn là lỗi', () => {
    const loi = kq.issues.ds.filter((i) => i.muc_do === 'loi').map((i) => `${i.bang} ${i.code}`);
    expect(loi).toContain(`TraoDoiNB ${hai!.ID}`);
    expect(loi).toContain(`DuAn_TraoDoi ${bo.sheet.get('DuAn_TraoDoi')![0]!.ID}`);
  });
});

describe('transform trên dữ liệu lỗi có chủ đích', () => {
  const kq = transform(thanh_sheet(sinh_du_lieu_gia({ khach: 40, seed: 3, loi: true })), new Map());
  const co = (ma_loi: string, bang: string) =>
    kq.issues.ds.some((i) => i.ma_loi === ma_loi && i.bang === bang);

  it.each([
    ['bo_dong', 'KH_LienHe'],
    ['bo_dong', 'ChiTietDon'],
    ['bo_dong', 'LienHe'],
    ['salt_hong', 'NguoiDung'],
    ['mo_coi', 'CoHoi'],
    ['sai_dinh_dang', 'CoHoi'],
    ['enum_la', 'DonHang'],
    ['mst_dem_so_0', 'KhachHang'],
    ['json_loi', 'BaoGia'],
    // S7-CN: công nợ, hóa đơn tháng, gia hạn, rủi ro nợ
    ['lech_tong_tien_cn', 'CongNo'],
    ['dvk_mo_coi', 'CongNo'],
    ['bo_dong', 'CongNo'],
    ['bo_dong', 'HoaDonThang'],
    ['rui_ro_trung_ho_so', 'RuiRoNo'],
    ['bo_phan_tu', 'fin.gia_han_tt_cong_no'],
    // S7-M2: chứng từ trùng, lịch sử trỏ phiếu không có, hành động lạ, việc định kỳ trùng
    ['bo_dong', 'HoSoChungTu'],
    ['bo_dong', 'BaoCao_LichSu'],
    ['hanh_dong_la', 'BaoCao_LichSu'],
    ['viec_dinh_ky_trung', 'CongViec'],
    // S18: lịch sử gia hạn chữ ký số hỏng
    ['json_loi', 'ChuKySo'],
  ])('%s ở %s', (ma_loi, bang) => expect(co(ma_loi, bang)).toBe(true));

  it('mỗi dòng bị bỏ có đúng một issue bo_dong', () => {
    const bo = kq.issues.ds.filter((i) => i.ma_loi === 'bo_dong').length;
    const tk = Object.values(kq.thong_ke).reduce((s, t) => s + t.so_bo, 0);
    expect(bo).toBe(tk);
    expect(tk).toBe(7 + 6); // 6 cài đặt không được chuyển
  });

  it('người dùng có salt hỏng vẫn được chuyển nhưng không có mật khẩu', () => {
    const u = kq.bang.get('sys.users')!.find((d) => d.code === 'ND006')!;
    expect(u.password_hash).toBeNull();
    expect(u.password_algo).toBeNull();
  });
});

describe('giá trị gặp trong dữ liệu thật', () => {
  const bo = sinh_du_lieu_gia({ khach: 20, seed: 5 });
  bo.sheet.get('CongViec')![0]!.NguoiGiao = 'HỆ THỐNG';
  bo.sheet.get('CH_DichVu')![0]!.ChuKyThu = 'Gói';
  bo.sheet.get('DuAn')![0]!.DongDon = '["CTD9999999"]';
  const kq = transform(thanh_sheet(bo), new Map());

  it('tác nhân hệ thống → null, mức thông tin', () => {
    expect(kq.bang.get('ops.cong_viec')![0]!.nguoi_giao).toBeNull();
    const i = kq.issues.ds.filter((x) => x.ma_loi === 'tac_nhan_he_thong' && x.bang === 'CongViec');
    expect(i.map((x) => x.muc_do)).toEqual(['thong_tin']);
  });

  it('enum bổ sung được giữ; DongDon mồ côi chỉ cảnh báo', () => {
    expect(kq.bang.get('sales.dich_vu')![0]!.chu_ky_thu).toBe('goi');
    expect(kq.issues.ds.find((x) => x.ma_loi === 'bo_phan_tu')?.muc_do).toBe('canh_bao');
    expect(kq.issues.dem('loi')).toBe(0);
  });
});

describe('mã quyền ZNS của hệ cũ 3.16.30 (ZaloZNS.js:zns_ensure_)', () => {
  const bo = sinh_du_lieu_gia({ khach: 10, seed: 11 });
  const truoc = transform(thanh_sheet(bo), new Map());
  bo.sheet
    .get('CH_PhanQuyen')!
    .push(
      { ChucNang: 'ZNS_CD', MoTa: 'Chiến dịch ZNS', Quản_lý: 'Có' },
      { ChucNang: 'ZNS_DUYET', MoTa: 'Duyệt ZNS' },
    );
  const sau = transform(thanh_sheet(bo), new Map());

  it('bỏ qua ở mức thông tin, không đổi ma trận', () => {
    const zns = sau.issues.ds.filter((i) => i.code?.startsWith('ZNS_'));
    expect(zns.map((i) => [i.code, i.muc_do, i.ma_loi])).toEqual([
      ['ZNS_CD', 'thong_tin', 'quyen_chua_chuyen'],
      ['ZNS_DUYET', 'thong_tin', 'quyen_chua_chuyen'],
    ]);
    expect(sau.ma_tran_quyen).toEqual(truoc.ma_tran_quyen);
  });
});

describe('trạng thái giới thiệu đối tác 3.16.30 (Config.js:E.TT_GTD)', () => {
  const nhan = [
    'Đã gửi',
    'Đối tác đã nhận',
    'Cần bổ sung hồ sơ',
    'Đối tác đã liên hệ khách',
    'Đã gửi báo giá',
    'Khách đồng ý dùng',
    'Đã bàn giao',
    'Vướng mắc',
    'Khách không dùng',
    'Không nhận được',
  ];
  const bo = sinh_du_lieu_gia({ khach: 10, seed: 13 });
  const mau = bo.sheet.get('GioiThieuDT')![0]!;
  bo.sheet.set(
    'GioiThieuDT',
    nhan.map((tt, i) => ({ ...mau, MaGTD: `GTD0000${i}`, TrangThai: tt })),
  );
  const kq = transform(thanh_sheet(bo), new Map());

  it('giữ đủ 10 trạng thái, không enum_la', () => {
    const tt = kq.bang.get('sales.gioi_thieu_dt')!.map((d) => d.trang_thai);
    expect(tt).toHaveLength(10);
    expect(tt).not.toContain(null);
    expect(new Set(tt).size).toBe(10);
    expect(kq.issues.ds.filter((i) => i.bang === 'GioiThieuDT' && i.ma_loi === 'enum_la')).toEqual(
      [],
    );
  });
});
