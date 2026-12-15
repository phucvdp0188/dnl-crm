/**
 * Vector viết tay từ mã cũ, mỗi quy tắc Z20–Z54 ít nhất một (`docs/legacy-map-tich-hop.md` mục 4).
 * Tên, số điện thoại, email, uid đều là dữ liệu giả.
 */
import { describe, expect, it } from 'vitest';
import {
  BANG_KENH_MAC_DINH,
  CUA_SO_MAC_DINH,
  bang_kenh,
  chon_nguoi_nhan,
  chuan_cau_hinh_cua_so,
  chuan_loai_tin,
  cua_so_zalo,
  doc_ma_lien_ket,
  duoc_thu_ma,
  email_nhan_cua_khach,
  email_theo_ket_qua,
  gom_giu_ket_noi,
  gom_nguoi_lien_he,
  ke_hoach_gui,
  khi_khach_nhan_lai,
  la_loi_token_zalo,
  loi_dong_cua_so,
  ma_theo_doi_zns,
  nen_bao_tin_zalo,
  nhan_loai_tin,
  noi_dung_giu_ket_noi,
  quyet_dinh_giu_ket_noi,
  sau_khi_gui_giu_ket_noi,
  so_dien_thoai_zns,
  tien_to_zalo,
  tom_tat_ket_qua,
  trang_thai_zalo_dn,
  trong_gio_gui,
  tuong_tac_moi,
  viec_can_phan_hoi,
  type DauVaoGui,
  type GanLienHe,
  type HoSoLienHe,
  type NguoiNhanTin,
} from './kenh-gui.js';

/** 10:00 giờ Việt Nam ngày 15/12/2026. */
const NOW = new Date('2026-12-15T10:00:00+07:00');
const truoc = (ngay: number) => new Date(NOW.getTime() - ngay * 86_400_000);
const UID = '1000000000000001';

function ho_so(id: string, ghi_de: Partial<HoSoLienHe> = {}): HoSoLienHe {
  return {
    id,
    ho_ten: `Người ${id}`,
    chuc_danh: null,
    email: `${id}@vidu.test`,
    sdt: null,
    zalo_uid: null,
    zalo_tuong_tac_cuoi: null,
    zalo_uu_tien_email: false,
    ...ghi_de,
  };
}

function nguoi(id: string, ghi_de: Partial<NguoiNhanTin> = {}): NguoiNhanTin {
  return {
    ...ho_so(id),
    chinh: false,
    vai_tro: '',
    kenh_tin: '',
    loai_tin: [],
    nhan_thong_bao: false,
    ...ghi_de,
  };
}

const zalo_mo = (uid = UID) => ({ zalo_uid: uid, zalo_tuong_tac_cuoi: truoc(1) });
const zalo_dong = (uid = UID) => ({ zalo_uid: uid, zalo_tuong_tac_cuoi: truoc(10) });

function dau_vao(ghi_de: Partial<DauVaoGui> = {}): DauVaoGui {
  return {
    loai: 'thanhToan',
    noi_dung: 'Phí tháng 12 đến hạn',
    khach: { ma: 'KH0001', ten: 'Công ty Giả', sdt: '0900000009', email: 'kt@vidu.test' },
    lien_he: [nguoi('lh1', { chinh: true, vai_tro: 'Giám đốc', ...zalo_mo() })],
    lien_ket_cu: null,
    bang: BANG_KENH_MAC_DINH,
    zalo_bat: true,
    zns: null,
    now: NOW,
    cua_so: CUA_SO_MAC_DINH,
    ...ghi_de,
  };
}

const KHONG_ZALO = { so_tin_ok: 0, zns_ok: false, lien_he_loi: [] };

describe('cửa sổ Zalo (Zalo.js:zl_window_)', () => {
  it('Z20: chưa liên kết → không liên kết; liên kết nhưng chưa nhắn → đóng (Zalo.js:zl_window_)', () => {
    expect(cua_so_zalo(null, NOW).da_lien_ket).toBe(false);
    expect(cua_so_zalo({ zalo_uid: '', zalo_tuong_tac_cuoi: null }, NOW).mo).toBe(false);
    expect(cua_so_zalo({ zalo_uid: UID, zalo_tuong_tac_cuoi: null }, NOW)).toEqual({
      da_lien_ket: true,
      mo: false,
      con_gio: null,
      het_luc: null,
    });
  });

  it('Z21: hết hạn = tương tác + 7 ngày; mở khi còn hơn 0 giờ sau biên 12 giờ (Zalo.js:zl_window_)', () => {
    // 7 ngày − 12 giờ = 156 giờ; nhắn trước đó 155 giờ thì còn đúng 1 giờ.
    const con_1 = cua_so_zalo(
      { zalo_uid: UID, zalo_tuong_tac_cuoi: new Date(NOW.getTime() - 155 * 3_600_000) },
      NOW,
    );
    expect(con_1).toMatchObject({ mo: true, con_gio: 1 });
    const gan_het = cua_so_zalo(
      { zalo_uid: UID, zalo_tuong_tac_cuoi: new Date(NOW.getTime() - 155.5 * 3_600_000) },
      NOW,
    );
    expect(gan_het).toMatchObject({ mo: false, con_gio: 0 });
    expect(cua_so_zalo(zalo_mo(), NOW).het_luc).toEqual(new Date('2026-12-21T10:00:00+07:00'));
  });

  it('Z21: cấu hình ngoài khoảng 1–30 ngày / 0–72 giờ dùng mặc định (Zalo.js:zl_save_)', () => {
    expect(chuan_cau_hinh_cua_so({ so_ngay: '3', an_toan_gio: 0 })).toEqual({
      so_ngay: 3,
      an_toan_gio: 0,
    });
    expect(chuan_cau_hinh_cua_so({ so_ngay: 31, an_toan_gio: -1 })).toEqual(CUA_SO_MAC_DINH);
    expect(chuan_cau_hinh_cua_so({ so_ngay: '', an_toan_gio: 'x' })).toEqual(CUA_SO_MAC_DINH);
  });

  it('Z22: chỉ tin khách nhắn vào mới dời mốc (Zalo.js:zl_sync_)', () => {
    expect(tuong_tac_moi(null, { tu_oa: true, luc: NOW })).toBeNull();
    expect(tuong_tac_moi(truoc(2), { tu_oa: false, luc: NOW })).toEqual(NOW);
    expect(tuong_tac_moi(NOW, { tu_oa: false, luc: truoc(2) })).toEqual(NOW);
  });

  it('Z23: lỗi không phải token thì đóng cửa sổ (ZaloKH.js:zlkh_notify_)', () => {
    expect(la_loi_token_zalo(-216)).toBe(true);
    expect(loi_dong_cua_so(-216)).toBe(false);
    expect(loi_dong_cua_so(-213)).toBe(true);
    expect(loi_dong_cua_so(0)).toBe(false);
  });

  it('Z24: trạng thái doanh nghiệp lấy người đang mở còn nhiều giờ nhất (ZaloKH.js:zlkh_status_)', () => {
    const kq = trang_thai_zalo_dn(
      [
        { ten: 'A', ...zalo_dong('1') },
        { ten: 'B', zalo_uid: '2', zalo_tuong_tac_cuoi: truoc(3) },
        { ten: 'C', zalo_uid: '3', zalo_tuong_tac_cuoi: truoc(1) },
        { ten: 'D', zalo_uid: null, zalo_tuong_tac_cuoi: null },
      ],
      { ten: 'Cũ', ...zalo_mo('3') },
      NOW,
    );
    expect(kq).toMatchObject({ da_lien_ket: true, mo: true, ten: 'C', so: 3, so_mo: 2 });
  });

  it('Z24: không ai mở thì lấy tương tác gần nhất; chưa ai liên kết thì rỗng (ZaloKH.js:zlkh_status_)', () => {
    const kq = trang_thai_zalo_dn(
      [{ ten: 'A', zalo_uid: '1', zalo_tuong_tac_cuoi: truoc(30) }],
      { ten: 'Cũ', ...zalo_dong('9') },
      NOW,
    );
    expect(kq).toMatchObject({ mo: false, ten: 'Cũ', so: 2, so_mo: 0 });
    expect(trang_thai_zalo_dn([], null, NOW)).toMatchObject({
      da_lien_ket: false,
      uid: '',
      con_gio: null,
    });
  });
});

describe('người nhận và loại tin (ZaloKH.js)', () => {
  const gan = (n: HoSoLienHe, ghi_de: Partial<GanLienHe> = {}): GanLienHe => ({
    nguoi: n,
    vai_tro: null,
    kenh_tin: null,
    loai_tin: null,
    nhan_thong_bao: false,
    ...ghi_de,
  });

  it('Z30: gộp người gắn và người chính, mỗi người một lần (ZaloKH.js:zlkh_contacts_)', () => {
    const a = ho_so('a', { chuc_danh: 'Kế toán' });
    const chinh = ho_so('b');
    const ds = gom_nguoi_lien_he(
      [gan(a, { loai_tin: [' chungTu ', ''] }), gan(a, { vai_tro: 'Khác' })],
      chinh,
    );
    expect(ds).toHaveLength(2);
    expect(ds[0]).toMatchObject({ vai_tro: 'Kế toán', chinh: false, loai_tin: ['chungTu'] });
    expect(ds[1]).toMatchObject({ vai_tro: 'Chủ DN', chinh: true, kenh_tin: '' });
    const khi_da_gan = gom_nguoi_lien_he([gan(chinh, { vai_tro: 'Thủ quỹ' })], chinh);
    expect(khi_da_gan).toHaveLength(1);
    expect(khi_da_gan[0]).toMatchObject({ chinh: true, vai_tro: 'Thủ quỹ' });
    expect(gom_nguoi_lien_he([], null)).toEqual([]);
  });

  it('Z31: 11 loại tin với kênh mặc định (ZLKH_LOAI) (ZaloKH.js:ZLKH_LOAI)', () => {
    expect(Object.keys(BANG_KENH_MAC_DINH)).toHaveLength(11);
    expect(BANG_KENH_MAC_DINH.thanhToan).toMatchObject({ email: 'song_song', zns: 'loi' });
    expect(BANG_KENH_MAC_DINH.chat).toMatchObject({ email: 'loi', zns: 'khong' });
    expect(BANG_KENH_MAC_DINH.doiChieu.nhom).toBe('dt');
    expect(chuan_loai_tin('khongCo')).toBe('khac');
    expect(chuan_loai_tin('constructor')).toBe('khac');
    expect(chuan_loai_tin(null)).toBe('khac');
  });

  it('Z31: cài đặt đã lưu phủ lên bảng mặc định (ZaloKH.js:zlkh_matrix_)', () => {
    const b = bang_kenh(
      JSON.stringify({
        thanhToan: { vt: 'Thủ quỹ', zalo: 0, email: 'loi', zns: 'khong', gap: 0 },
        chat: { email: 1, zns: 'loi' },
        khac: { email: 0, zalo: '0' },
        daNop: { email: '?' },
      }),
    );
    expect(b.thanhToan).toMatchObject({
      vai_tro: 'Thủ quỹ',
      zalo: false,
      email: 'loi',
      zns: 'khong',
      gap: false,
    });
    expect(b.chat).toMatchObject({ email: 'song_song', zns: 'loi' });
    expect(b.khac).toMatchObject({ email: 'khong', zalo: false });
    expect(b.daNop.email).toBe('song_song');
    expect(bang_kenh('{hỏng')).toEqual(BANG_KENH_MAC_DINH);
    expect(bang_kenh('')).toEqual(BANG_KENH_MAC_DINH);
    expect(bang_kenh(null)).toEqual(BANG_KENH_MAC_DINH);
  });

  it('Z32: loại tin riêng đè vai trò (ZaloKH.js:zlkh_wants_)', () => {
    const a = nguoi('a', { vai_tro: 'Giám đốc', loai_tin: ['chungTu'] });
    expect(nhan_loai_tin(a, 'chungTu', BANG_KENH_MAC_DINH, [a])).toBe(true);
    expect(nhan_loai_tin(a, 'thanhToan', BANG_KENH_MAC_DINH, [a])).toBe(false);
  });

  it('Z32: khớp vai trò theo chuỗi con; "giám đốc" khớp cả chủ DN, đại diện (ZaloKH.js:zlkh_wants_)', () => {
    const ke_toan = nguoi('kt', { vai_tro: 'Kế toán trưởng' });
    const chu = nguoi('c', { vai_tro: 'Chủ doanh nghiệp', chinh: true });
    const ds = [ke_toan, chu];
    expect(chon_nguoi_nhan(ds, 'chungTu', BANG_KENH_MAC_DINH)).toEqual([ke_toan]);
    expect(chon_nguoi_nhan(ds, 'giaHan', BANG_KENH_MAC_DINH)).toEqual([chu]);
  });

  it('Z32: không ai khớp vai trò → người chính hoặc người 🔔 (ZaloKH.js:zlkh_wants_)', () => {
    const chinh = nguoi('c', { chinh: true });
    const chuong = nguoi('b', { nhan_thong_bao: true });
    const khac = nguoi('k');
    expect(chon_nguoi_nhan([chinh, chuong, khac], 'chungTu', BANG_KENH_MAC_DINH)).toEqual([
      chinh,
      chuong,
    ]);
  });

  it('Z32: loại không có vai trò → người chính, người 🔔, hoặc người duy nhất (ZaloKH.js:zlkh_wants_)', () => {
    const khac = nguoi('k');
    expect(nhan_loai_tin(khac, 'chat', BANG_KENH_MAC_DINH, [khac])).toBe(true);
    expect(nhan_loai_tin(khac, 'chat', BANG_KENH_MAC_DINH, [khac, nguoi('x')])).toBe(false);
  });

  it('Z33: không ai được chọn thì gửi người chính (ZaloKH.js:zlkh_notify_)', () => {
    const chinh = nguoi('c', { chinh: true, loai_tin: ['chungTu'] });
    expect(chon_nguoi_nhan([chinh], 'giaHan', BANG_KENH_MAC_DINH)).toEqual([chinh]);
  });
});

describe('kế hoạch gửi (ZaloKH.js:zlkh_notify_)', () => {
  it('Z40: mỗi uid một tin, bỏ "Chỉ Email" và ưu tiên email, ghi người ngoài cửa sổ (ZaloKH.js:zlkh_notify_)', () => {
    const kh = ke_hoach_gui(
      dau_vao({
        lien_he: [
          nguoi('a', { nhan_thong_bao: true, ...zalo_mo('1') }),
          nguoi('b', { nhan_thong_bao: true, ...zalo_mo('1') }),
          nguoi('c', { nhan_thong_bao: true, kenh_tin: 'Chỉ Email', ...zalo_mo('2') }),
          nguoi('d', { nhan_thong_bao: true, zalo_uu_tien_email: true, ...zalo_mo('3') }),
          nguoi('e', { nhan_thong_bao: true, ...zalo_dong('4') }),
        ],
        loai: 'khac',
        lien_ket_cu: { ten: 'Cũ', ...zalo_mo('9') },
      }),
    );
    expect(kh.tin_zalo.map((t) => t.uid)).toEqual(['1']);
    expect(kh.khong_gui_zalo).toEqual([{ lien_he_id: 'e', ten: 'Người e' }]);
  });

  it('Z40: cắt 2000 ký tự, nút chỉ khi có url và chữ, tiêu đề ≤ 35 (ZaloKH.js:zlkh_notify_)', () => {
    const kh = ke_hoach_gui(
      dau_vao({ noi_dung: 'x'.repeat(2100), url: 'https://vidu.test', nut: 'n'.repeat(40) }),
    );
    expect(kh.tin_zalo[0]!.noi_dung).toHaveLength(2000);
    expect(kh.tin_zalo[0]!.nut).toEqual({ tieu_de: 'n'.repeat(35), url: 'https://vidu.test' });
    const khong_nut = ke_hoach_gui(dau_vao({ url: 'https://vidu.test' }));
    expect(khong_nut.tin_zalo[0]!.nut).toBeNull();
    expect(khong_nut.tin_zalo[0]!.noi_dung).toBe('Phí tháng 12 đến hạn\nhttps://vidu.test');
  });

  it('Z40: liên kết kiểu cũ chỉ dùng khi không người liên hệ nào có uid (Q18) (ZaloKH.js:zlkh_notify_)', () => {
    const kh = ke_hoach_gui(
      dau_vao({
        lien_he: [nguoi('a', { chinh: true })],
        lien_ket_cu: { ten: 'Cũ', ...zalo_mo('9') },
      }),
    );
    expect(kh.tin_zalo).toMatchObject([{ uid: '9', lien_he_id: null }]);
    const dong = ke_hoach_gui(
      dau_vao({ lien_he: [], lien_ket_cu: { ten: 'Cũ', ...zalo_dong('9') } }),
    );
    expect(dong.khong_gui_zalo).toEqual([{ lien_he_id: null, ten: 'Cũ' }]);
  });

  it('Z40: Zalo tắt hoặc loại tin tắt kênh Zalo thì không có tin (ZaloKH.js:zlkh_notify_)', () => {
    expect(ke_hoach_gui(dau_vao({ zalo_bat: false })).tin_zalo).toEqual([]);
    const bang = bang_kenh({ thanhToan: { zalo: 0 } });
    expect(ke_hoach_gui(dau_vao({ bang })).tin_zalo).toEqual([]);
  });

  it('Z41: ZNS dự phòng cho loại zns=loi khi đã cấu hình mẫu (Q14) (ZaloKH.js:zlkh_notify_)', () => {
    const zns = {
      mau_id: '12345',
      du_lieu: {
        ten: '{TenKH}',
        ma: '{MaKH}',
        nd: '{NoiDung}',
        l: '{Link}',
        d: '{Ngay}',
        x: '{La}',
      },
    };
    const kh = ke_hoach_gui(
      dau_vao({
        zns,
        noi_dung: 'y'.repeat(400),
        lien_he: [
          nguoi('a', { nhan_thong_bao: true, sdt: 'không có' }),
          nguoi('b', { sdt: '0900 000 002 / 0911' }),
        ],
      }),
    );
    expect(kh.zns).toEqual({
      sdt: '84900000002',
      mau_id: '12345',
      du_lieu: {
        ten: 'Công ty Giả',
        ma: 'KH0001',
        nd: 'y'.repeat(300),
        l: '',
        d: '15/12/2026',
        x: '{La}',
      },
    });
    expect(ke_hoach_gui(dau_vao({ zns: null })).zns).toBeNull();
    expect(ke_hoach_gui(dau_vao({ zns, loai: 'chungTu' })).zns).toBeNull();
    expect(ke_hoach_gui(dau_vao({ zns })).zns?.sdt).toBe('84900000009');
    const khong_so = dau_vao({ zns, khach: { ma: 'K', ten: 'T', sdt: null, email: null } });
    expect(ke_hoach_gui(khong_so).zns).toBeNull();
  });

  it('Z41: đổi số về dạng 84… (Zalo.js:zl_phone_)', () => {
    expect(so_dien_thoai_zns('0900.000.001, 0900000002')).toBe('84900000001');
    expect(so_dien_thoai_zns('+84 900 000 001')).toBe('84900000001');
    expect(so_dien_thoai_zns('900000001')).toBe('84900000001');
    expect(so_dien_thoai_zns('12345678')).toBe('');
    expect(so_dien_thoai_zns(null)).toBe('');
    expect(ma_theo_doi_zns('KH0001', NOW)).toBe(`KH0001_${NOW.getTime()}`);
  });

  it('Z42: email=1 gửi song song, "Chỉ Zalo" chỉ nhận khi Zalo lỗi hoặc chưa liên kết (ZaloKH.js:zlkh_notify_)', () => {
    const dv = dau_vao({
      lien_he: [
        nguoi('a', { nhan_thong_bao: true, kenh_tin: 'Chỉ Zalo', ...zalo_mo('1') }),
        nguoi('b', { nhan_thong_bao: true, kenh_tin: 'Chỉ Zalo' }),
        nguoi('c', { nhan_thong_bao: true, email: 'B@vidu.test' }),
        nguoi('d', { nhan_thong_bao: true, email: 'b@vidu.test' }),
        nguoi('e', { nhan_thong_bao: true, email: 'sai' }),
      ],
      loai: 'gioiThieu',
    });
    const kh = ke_hoach_gui(dv);
    expect(kh.email_khi).toBe('ngay');
    expect(email_theo_ket_qua(dv, kh, KHONG_ZALO)).toEqual({
      den: ['b@vidu.test'],
      che_do: 'ca_nhom',
    });
    expect(email_theo_ket_qua(dv, kh, { ...KHONG_ZALO, lien_he_loi: ['a'] })?.den).toEqual([
      'a@vidu.test',
      'b@vidu.test',
    ]);
  });

  it('Z42: email=loi chờ Zalo; Zalo được thì chỉ bù người "Chỉ Email" / ưu tiên email (ZaloKH.js:zlkh_notify_)', () => {
    const dv = dau_vao({
      loai: 'khac',
      lien_he: [
        nguoi('a', { nhan_thong_bao: true, ...zalo_mo('1') }),
        nguoi('b', { nhan_thong_bao: true, zalo_uu_tien_email: true, ...zalo_mo('2') }),
      ],
    });
    const kh = ke_hoach_gui(dv);
    expect(kh.email_khi).toBe('sau_zalo');
    expect(email_theo_ket_qua(dv, kh, { ...KHONG_ZALO, so_tin_ok: 1 })).toEqual({
      den: ['b@vidu.test'],
      che_do: 'chi_nguoi_email',
    });
    expect(email_theo_ket_qua(dv, kh, KHONG_ZALO)).toEqual({
      den: ['a@vidu.test', 'b@vidu.test'],
      che_do: 'ca_nhom',
    });
    const chi_a = dau_vao({ loai: 'khac' });
    expect(
      email_theo_ket_qua(chi_a, ke_hoach_gui(chi_a), { ...KHONG_ZALO, zns_ok: true }),
    ).toBeNull();
    expect(ke_hoach_gui(dau_vao({ loai: 'khac', zalo_bat: false })).email_khi).toBe('ngay');
  });

  it('Z42: đã tự gửi email, không cho dự phòng hoặc loại tắt email thì thôi (ZaloKH.js:zlkh_notify_)', () => {
    for (const ghi_de of [
      { da_gui_email: true },
      { cho_phep_email: false },
      { bang: bang_kenh({ thanhToan: { email: 0 } }) },
    ]) {
      const dv = dau_vao(ghi_de);
      const kh = ke_hoach_gui(dv);
      expect(kh.email_khi).toBe('khong');
      expect(email_theo_ket_qua(dv, kh, KHONG_ZALO)).toBeNull();
    }
  });

  it('Z42: người nhận không có email → email của doanh nghiệp (Leads.js:kh_mailTo_)', () => {
    const dv = dau_vao({ lien_he: [nguoi('a', { chinh: true, email: null })] });
    expect(email_theo_ket_qua(dv, ke_hoach_gui(dv), KHONG_ZALO)?.den).toEqual(['kt@vidu.test']);
    expect(
      email_nhan_cua_khach(
        [nguoi('a', { nhan_thong_bao: true, email: 'A@vidu.test' }), nguoi('b', { chinh: true })],
        'kt@vidu.test',
      ),
    ).toEqual(['a@vidu.test']);
    expect(email_nhan_cua_khach([], 'x@vidu.test, sai, y@vidu.test')).toEqual([
      'x@vidu.test',
      'y@vidu.test',
    ]);
    expect(email_nhan_cua_khach([nguoi('b', { chinh: true })], ' ')).toEqual(['b@vidu.test']);
    expect(email_nhan_cua_khach([nguoi('b', { chinh: true, email: null })], null)).toEqual([]);
  });

  it('Z43: tin không gấp cũng gửi ngay (Q15 bỏ gộp) (ZaloKH.js:zlkh_notify_)', () => {
    expect(BANG_KENH_MAC_DINH.daNop.gap).toBe(false);
    expect(ke_hoach_gui(dau_vao({ loai: 'daNop' })).email_khi).toBe('ngay');
  });

  it('Z44: tóm tắt kênh, ok khi có ít nhất một kênh (ZaloKH.js:zlkh_notify_)', () => {
    expect(tom_tat_ket_qua({ so_tin_ok: 2, zns_ok: true, email_ok: true, loi: [] })).toEqual({
      kenh: 'Zalo tư vấn (2 người) + ZNS + Email',
      ok: true,
      loi: '',
      zalo: 2,
    });
    expect(tom_tat_ket_qua({ so_tin_ok: 1, zns_ok: false, email_ok: false, loi: ['L'] })).toEqual({
      kenh: 'Zalo tư vấn',
      ok: true,
      loi: 'L',
      zalo: 1,
    });
    expect(tom_tat_ket_qua({ so_tin_ok: 0, zns_ok: false, email_ok: false, loi: [] }).loi).toBe(
      'Khách chưa liên kết Zalo, chưa có ZNS/email',
    );
    expect(
      tom_tat_ket_qua({ so_tin_ok: 0, zns_ok: false, email_ok: false, thieu_email: true, loi: [] })
        .loi,
    ).toBe('Khách chưa có email');
  });

  it('Z45: kế hoạch không có bước gộp hay hẹn giờ (ZaloKH.js:zlkh_digest_)', () => {
    expect(Object.keys(ke_hoach_gui(dau_vao({ loai: 'chungTu' }))).sort()).toEqual([
      'email_khi',
      'khong_gui_zalo',
      'loai',
      'nguoi_nhan',
      'tin_zalo',
      'zns',
    ]);
  });

  it('Z46: báo nhân viên phụ trách tối đa một lần mỗi 10 phút (Zalo.js:zl_sync_)', () => {
    expect(nen_bao_tin_zalo(null, NOW)).toBe(true);
    expect(nen_bao_tin_zalo(new Date(NOW.getTime() - 599_000), NOW)).toBe(false);
    expect(nen_bao_tin_zalo(new Date(NOW.getTime() - 600_000), NOW)).toBe(true);
  });
});

describe('giữ kết nối (ZaloKH.js:zlkh_keepAlive_)', () => {
  it('Z50: chỉ khách đang hợp tác có việc cần phản hồi (ZaloKH.js:zlkh_keepAlive_)', () => {
    const viec = {
      trang_thai: 'dang_hop_tac',
      chung_tu_chua_du: 2,
      bao_cao_cho_duyet: 1,
      cong_no: [
        { con_lai: 1_000_000, han: '2026-12-18' },
        { con_lai: 500_000, han: '2026-12-01' },
        { con_lai: 700_000, han: '2026-12-19' },
        { con_lai: 0, han: '2026-12-01' },
        { con_lai: 9, han: null },
      ],
    };
    expect(viec_can_phan_hoi(viec, '2026-12-15')).toEqual([
      '• 2 chứng từ chưa nhận',
      '• 1 báo cáo đang chờ Quý khách duyệt',
      '• Phí dịch vụ đến hạn: 1.500.000 đ',
    ]);
    expect(viec_can_phan_hoi({ ...viec, trang_thai: 'tam_dung' }, '2026-12-15')).toEqual([]);
    expect(
      viec_can_phan_hoi(
        { trang_thai: 'dang_hop_tac', chung_tu_chua_du: 0, bao_cao_cho_duyet: 0, cong_no: [] },
        '2026-12-15',
      ),
    ).toEqual([]);
  });

  it('Z51: gom theo uid, liên kết cũ chỉ khi không người liên hệ nào có uid (ZaloKH.js:zlkh_keepAlive_)', () => {
    const lh = (id: string, uid: string | null, kenh_tin = '') => ({
      id,
      kenh_tin,
      zalo_uid: uid,
      zalo_tuong_tac_cuoi: truoc(5),
      nhac_luc: null,
    });
    const cu = { zalo_uid: '9', zalo_tuong_tac_cuoi: truoc(5), nhac_luc: null };
    const nhom = gom_giu_ket_noi([
      { ten: 'DN 1', viec: ['• a'], lien_he: [lh('x', '1'), lh('y', null)], lien_ket_cu: cu },
      { ten: 'DN 2', viec: ['• b'], lien_he: [lh('x', '1')], lien_ket_cu: null },
      { ten: 'DN 3', viec: ['• c'], lien_he: [lh('z', '2', 'Chỉ Email')], lien_ket_cu: cu },
      { ten: 'DN 4', viec: ['• d'], lien_he: [], lien_ket_cu: cu },
      { ten: 'DN 5', viec: [], lien_he: [lh('t', '3')], lien_ket_cu: null },
    ]);
    expect(
      nhom.map((n) => [n.uid, n.lien_he?.id ?? null, n.doanh_nghiep.map((d) => d.ten)]),
    ).toEqual([
      ['1', 'x', ['DN 1', 'DN 2']],
      ['9', null, ['DN 4']],
    ]);
  });

  it('Z51: chỉ gửi 08:00–20:00 giờ Việt Nam (ZaloKH.js:zlkh_keepAlive_)', () => {
    const luc = (hm: string) => new Date(`2026-12-15T${hm}:00+07:00`);
    expect(trong_gio_gui(luc('07:59'))).toBe(false);
    expect(trong_gio_gui(luc('08:00'))).toBe(true);
    expect(trong_gio_gui(luc('19:59'))).toBe(true);
    expect(trong_gio_gui(luc('20:00'))).toBe(false);
    expect(trong_gio_gui(luc('07:00'), '06:30', '09:00')).toBe(true);
    expect(trong_gio_gui(luc('08:30'), 'sai', '25:00')).toBe(true);
  });

  const nguoi_gkn = (tuoi: number, nhac: number | null = null) => ({
    zalo_uid: UID,
    zalo_tuong_tac_cuoi: truoc(tuoi),
    nhac_luc: nhac === null ? null : truoc(nhac),
  });
  const lh = (khong_ph: number | null = 0, uu_tien_email = false) => ({ khong_ph, uu_tien_email });

  it('Z52: mốc 4 / 5 / 6 ngày, mỗi mốc một tin, mỗi ngày một tin (ZaloKH.js:zlkh_keepAlive_)', () => {
    const q = (tuoi: number, nhac: number | null, kp: number | null) =>
      quyet_dinh_giu_ket_noi(nguoi_gkn(tuoi, nhac), lh(kp), NOW);
    expect(q(3.9, null, 0)).toEqual({ gui: false, ly_do: 'chua_toi_moc' });
    expect(q(4, null, 0)).toEqual({ gui: true, da_gui: 0 });
    expect(q(5, 1, 1)).toEqual({ gui: true, da_gui: 1 });
    expect(q(6.2, 1, 2)).toEqual({ gui: true, da_gui: 2 });
    expect(q(5, 1, 2)).toEqual({ gui: false, ly_do: 'chua_toi_moc' });
    expect(q(5, 0, 1)).toEqual({ gui: false, ly_do: 'da_gui_hom_nay' });
    // nhắc từ cửa sổ trước (trước lần khách nhắn) thì đếm lại từ 0
    expect(q(4, 8, 3)).toEqual({ gui: true, da_gui: 0 });
    expect(q(5, 1, null)).toEqual({ gui: true, da_gui: 0 });
    expect(q(8, null, 0)).toEqual({ gui: false, ly_do: 'ngoai_cua_so' });
    expect(quyet_dinh_giu_ket_noi(nguoi_gkn(5), lh(0, true), NOW)).toEqual({
      gui: false,
      ly_do: 'uu_tien_email',
    });
  });

  it('Z52: lời mở đầu theo lần, tên doanh nghiệp chỉ hiện khi nhiều hơn một (ZaloKH.js:zlkh_keepAlive_)', () => {
    const chung = { ten_viet_tat: null, so_ngay: 7, url: 'https://vidu.test' };
    const mot = [{ ten: 'DN 1', viec: ['• a'] }];
    const lan_1 = noi_dung_giu_ket_noi({ ...chung, da_gui: 0, doanh_nghiep: mot });
    expect(lan_1.startsWith('Công ty xin thông báo các việc cần Quý khách phản hồi:\n• a\n')).toBe(
      true,
    );
    expect(lan_1.endsWith('Xem chi tiết: https://vidu.test')).toBe(true);
    expect(noi_dung_giu_ket_noi({ ...chung, da_gui: 1, doanh_nghiep: mot })).toContain('Nhắc lại:');
    const lan_3 = noi_dung_giu_ket_noi({
      ...chung,
      ten_viet_tat: 'DNL',
      da_gui: 2,
      doanh_nghiep: [...mot, { ten: 'DN 2', viec: ['• b'] }],
    });
    expect(lan_3).toContain('quá 7 ngày chưa nhắn OA');
    expect(lan_3).toContain('DN 1:\n• a\nDN 2:\n• b');
  });

  it('Z53: đủ 3 tin không phản hồi → ưu tiên email; khách nhắn lại → đặt lại (ZaloKH.js:zlkh_keepAlive_, zlkh_onMsg_)', () => {
    expect(sau_khi_gui_giu_ket_noi(1, NOW)).toEqual({
      nhac_luc: NOW,
      khong_ph: 2,
      uu_tien_email: false,
    });
    expect(sau_khi_gui_giu_ket_noi(2, NOW).uu_tien_email).toBe(true);
    expect(sau_khi_gui_giu_ket_noi(1, NOW, 2).uu_tien_email).toBe(true);
    expect(sau_khi_gui_giu_ket_noi(1, NOW, 0).uu_tien_email).toBe(false);
    expect(khi_khach_nhan_lai()).toEqual({ khong_ph: 0, uu_tien_email: false });
  });

  it('Z54: liên kết kiểu cũ một tin mỗi cửa sổ khi còn ≤ 30 giờ (ZaloKH.js:zlkh_keepAlive_)', () => {
    // còn 7×24 − 12 − 5×24 = 36 giờ
    expect(quyet_dinh_giu_ket_noi(nguoi_gkn(5), null, NOW)).toEqual({
      gui: false,
      ly_do: 'con_nhieu_gio',
    });
    expect(quyet_dinh_giu_ket_noi(nguoi_gkn(5.5), null, NOW)).toEqual({ gui: true, da_gui: 0 });
    expect(quyet_dinh_giu_ket_noi(nguoi_gkn(5.5, 1), null, NOW)).toEqual({
      gui: false,
      ly_do: 'da_nhac_trong_cua_so',
    });
  });
});

describe('mã liên kết (ZaloKH.js:zlkh_onMsg_, Zalo.js:zl_sync_)', () => {
  it('Z60: mã người liên hệ / đối tác / người giới thiệu và mã doanh nghiệp cũ (ZaloKH.js:zlkh_onMsg_)', () => {
    expect(doc_ma_lien_ket('Chào anh, DNL-LH-012345 ạ', 'DNL')).toEqual({
      loai: 'LH',
      ma: '012345',
    });
    expect(doc_ma_lien_ket('dnl dt 111111', 'DNL')).toEqual({ loai: 'DT', ma: '111111' });
    expect(doc_ma_lien_ket('DNL:GT:222222', 'DNL')).toEqual({ loai: 'GT', ma: '222222' });
    expect(doc_ma_lien_ket('DNL 333333', 'DNL')).toEqual({ loai: 'KH', ma: '333333' });
    expect(doc_ma_lien_ket('DNL-NV-444444', 'DNL')).toBeNull();
    expect(doc_ma_lien_ket('DNL 12345', 'DNL')).toBeNull();
    expect(doc_ma_lien_ket(null, 'DNL')).toBeNull();
  });

  it('Z61: tiền tố viết hoa, chỉ chữ và số, mặc định DNL (Zalo.js:zl_prefix_)', () => {
    expect(tien_to_zalo('a.b.c 1')).toBe('ABC1');
    expect(tien_to_zalo('')).toBe('DNL');
    expect(tien_to_zalo(null)).toBe('DNL');
    expect(doc_ma_lien_ket('abc-lh-555555', 'A.B.C')).toEqual({ loai: 'LH', ma: '555555' });
  });

  it('Z61, Q17: tối đa 5 lần nhắn mã sai trong 24 giờ (Zalo.js:zl_prefix_)', () => {
    expect(duoc_thu_ma(4)).toBe(true);
    expect(duoc_thu_ma(5)).toBe(false);
  });
});
