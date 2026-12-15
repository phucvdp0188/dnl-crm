/**
 * Vector viết tay từ `MailKH.js`, mỗi quy tắc E31–E34 ít nhất một. Dữ liệu giả.
 */
import { describe, expect, it } from 'vitest';
import {
  BIEN_MAU_EMAIL,
  ban_nhap_email,
  dien_mau_email,
  du_lieu_mau_email,
  khoa_chong_trung_email,
  ky_hien_thi,
  lich_su_cung_viec,
  mau_email_sang_html,
  quy_tac_gui_email,
  quyet_dinh_gui_email,
  type LanGuiEmail,
  type NguonDuLieuMau,
} from './mau-email-cong-viec.js';

const NGUON: NguonDuLieuMau = {
  khach: { ten: 'Công ty Giả', mst: '0100000000', nguoi_dai_dien: null },
  cong_viec: {
    tieu_de: 'Thu thập chứng từ – 2026-11',
    ky: '2026-11',
    han_xu_ly: '2026-12-20',
    checklist: [
      { ten: 'Hóa đơn mua vào', xong: false },
      { ten: 'Sao kê', xong: true },
    ],
  },
  chung_tu: [
    { loai: 'Hóa đơn bán ra', trang_thai: 'chua_nhan' },
    { loai: 'Sao kê ngân hàng', trang_thai: 'thieu' },
    { loai: 'Bảng lương', trang_thai: 'da_nhan' },
  ],
  nhan_vien: { ho_ten: 'Nhân viên A', sdt: '0900000001', email: null },
  cong_ty: { ten: 'Dịch vụ Thử', sdt: null },
  link_cong_khach: null,
  hom_nay: '2026-12-15',
  lan: 1,
};

describe('biến và điền mẫu (MailKH.js)', () => {
  it('E31: giá trị biến (MailKH.js:mk_ctx0_)', () => {
    const d = du_lieu_mau_email(NGUON);
    expect(Object.keys(d).sort()).toEqual(BIEN_MAU_EMAIL.map(([k]) => k).sort());
    expect(d).toMatchObject({
      TenViec: 'Thu thập chứng từ',
      Ky: '11/2026',
      Thang: '12/2026',
      HanXuLy: '20/12/2026',
      ChecklistConLai: '- Hóa đơn mua vào',
      ChungTuChuaNhan: '- Hóa đơn bán ra\n- Sao kê ngân hàng (còn thiếu)',
      NguoiDaiDien: '',
      EmailNV: '',
      LanGui: '1',
      TongNo: '',
    });
    const khac = du_lieu_mau_email({
      ...NGUON,
      khach: { ten: null, mst: null, nguoi_dai_dien: null },
      cong_viec: { tieu_de: null, ky: null, han_xu_ly: null, checklist: [] },
      nhan_vien: null,
      cong_ty: { ten: null, sdt: null },
      lan: 0,
      thong_bao_nop: { TongNo: '5.000.000' },
    });
    expect(khac).toMatchObject({
      TenViec: '',
      HanXuLy: '',
      ChungTuChuaNhan: '',
      NVPhuTrach: '',
      TenCongTy: '',
      LanGui: '1',
      TongNo: '5.000.000',
    });
  });

  it('E31: hiển thị kỳ (Handover.js:kyVi_)', () => {
    expect(ky_hien_thi('2026-Q3')).toBe('Q3/2026');
    expect(ky_hien_thi('2026-09-05')).toBe('PS 05/09/2026');
    expect(ky_hien_thi('2026')).toBe('2026');
    expect(ky_hien_thi(null)).toBe('');
  });

  it('E31: dòng điều kiện, đoạn điều kiện, dòng biến trống, gộp dòng trống (MailKH.js:mk_fill_)', () => {
    const mau = [
      'Kính gửi {{TenKH}},',
      '',
      '?{{Co}} Còn thiếu:',
      '?{{Trong}} Không in dòng này',
      '{{Trong}}',
      '',
      '',
      '{{Co}}   ',
      '{{Ten}}?{{Sdt}}[ – ĐT: {{Sdt}}]?{{Trong}}[ (ẩn)]',
      '{{KhongCo}}{{constructor}}',
      'Hết',
    ].join('\r\n');
    expect(
      dien_mau_email(mau, { TenKH: 'Cty', Co: '- x', Trong: ' ', Ten: 'An', Sdt: '090' }),
    ).toBe('Kính gửi Cty,\n\nCòn thiếu:\n\n- x\nAn – ĐT: 090\nHết');
    expect(dien_mau_email(null, {})).toBe('');
  });

  it('E31: chuyển sang HTML, escape, đậm, link, gạch đầu dòng (MailKH.js:mk_html_)', () => {
    const html = mau_email_sang_html(
      '**Kỳ** <b>x</b> "y" & \'z\'\n\n- một\n• hai\nXem https://vidu.test/a',
    );
    expect(html).toContain(
      '<p style="margin:0 0 10px"><b>Kỳ</b> &lt;b&gt;x&lt;/b&gt; &quot;y&quot; &amp; &#39;z&#39;</p>',
    );
    expect(html).toContain(
      '<li style="margin:2px 0">một</li><li style="margin:2px 0">hai</li></ul>',
    );
    expect(html).toContain('<a href="https://vidu.test/a">https://vidu.test/a</a>');
    expect(mau_email_sang_html('- cuối')).toContain('cuối</li></ul></div>');
    expect(mau_email_sang_html(null)).toMatch(/^<div[^>]*><\/div>$/);
  });

  it('E31, E34: bản nháp, tiêu đề mặc định, "Nhắc lại" từ lần 2 (MailKH.js:mk_status_)', () => {
    const d = du_lieu_mau_email(NGUON);
    const mac_dinh = ban_nhap_email(null, d, 1);
    expect(mac_dinh.tieu_de).toBe('Thu thập chứng từ kỳ 11/2026 – Công ty Giả');
    expect(mac_dinh.noi_dung).toContain('Nhân viên A – ĐT: 0900000001\nDịch vụ Thử');
    expect(ban_nhap_email({ tieu_de: 'Đề nghị {{Ky}}', noi_dung: '{{TenKH}}' }, d, 2)).toEqual({
      tieu_de: 'Nhắc lại (lần 2): Đề nghị 11/2026',
      noi_dung: 'Công ty Giả',
    });
    expect(ban_nhap_email(null, { ...d, TenViec: '', Ky: '' }, 1).tieu_de).toBe(
      'Thông báo – Công ty Giả',
    );
  });
});

describe('chống gửi trùng (MailKH.js)', () => {
  const NOW = new Date('2026-12-15T10:00:00+07:00');
  const lan = (ghi_de: Partial<LanGuiEmail> = {}): LanGuiEmail => ({
    cong_viec_id: 'cv1',
    khach_hang_id: 'kh1',
    mau_code: 'M01',
    thang: '2026-12',
    luc: new Date('2026-12-01T09:00:00+07:00'),
    ket_qua: 'Đã gửi',
    ...ghi_de,
  });
  const cv = { id: 'cv2', khach_hang_id: 'kh1', mau_code: 'M01' };

  it('E32: cùng khách + mẫu việc trong tháng, bỏ lần lỗi (MailKH.js:mk_logs_)', () => {
    const sau = lan({ luc: new Date('2026-12-10T09:00:00+07:00'), ket_qua: null });
    const ds = [
      sau,
      lan(),
      lan({ thang: '2026-11' }),
      lan({ mau_code: 'M02' }),
      lan({ khach_hang_id: 'kh2' }),
      lan({ ket_qua: 'Lỗi: hết hạn mức' }),
    ];
    expect(lich_su_cung_viec(ds, cv, '2026-12')).toEqual([lan(), sau]);
    expect(khoa_chong_trung_email(lan({ mau_code: null }))).toBe('CV|cv1');
    expect(
      lich_su_cung_viec([lan({ mau_code: null })], { ...cv, mau_code: null }, '2026-12'),
    ).toEqual([]);
    expect(
      lich_su_cung_viec([lan({ mau_code: null })], { ...cv, id: 'cv1', mau_code: null }, '2026-12'),
    ).toHaveLength(1);
  });

  it('E33: tự động chỉ gửi lần 1 trong tháng (MailKH.js:mk_sendCore_)', () => {
    expect(quyet_dinh_gui_email(quy_tac_gui_email([], NOW, false), 'tu_dong', false)).toBe('gui');
    expect(quyet_dinh_gui_email(quy_tac_gui_email([lan()], NOW, false), 'tu_dong', true)).toBe(
      'bo_qua',
    );
  });

  it('E34: lần 2 cần xác nhận, cảnh báo mạnh khi chưa đủ 3 ngày (MailKH.js:mk_rule_)', () => {
    expect(quy_tac_gui_email([], NOW, false)).toMatchObject({
      da_gui: 0,
      lan_tiep: 1,
      canh_bao: '',
      gan_day: false,
    });
    const xa = quy_tac_gui_email([lan()], NOW, false);
    expect(xa).toMatchObject({ gan_day: false, chan: false });
    expect(xa.canh_bao).toBe('Tháng này đã gửi 1 lần (gần nhất 2026-12-01 09:00).');
    expect(quyet_dinh_gui_email(xa, 'thu_cong', false)).toBe('can_xac_nhan');
    expect(quyet_dinh_gui_email(xa, 'thu_cong', true)).toBe('gui');

    const gan = quy_tac_gui_email(
      [lan({ luc: new Date('2026-12-13T23:30:00+07:00') })],
      NOW,
      false,
    );
    expect(gan.gan_day).toBe(true);
    expect(gan.canh_bao).toBe(
      'Lần gần nhất mới gửi 2 ngày trước (2026-12-13 23:30). Nên chờ khách phản hồi trước khi nhắc lại.',
    );
    expect(quy_tac_gui_email([lan({ luc: NOW })], NOW, false).canh_bao).toContain(
      'mới gửi hôm nay',
    );
    expect(
      quy_tac_gui_email([lan({ luc: new Date('2026-12-12T09:00:00+07:00') })], NOW, false).gan_day,
    ).toBe(false);
  });

  it('E34: đạt 3 lần thì chặn, Quản lý / Admin được xác nhận vượt (MailKH.js:mk_rule_)', () => {
    const ba = [lan(), lan(), lan()];
    const nv = quy_tac_gui_email(ba, NOW, false);
    expect(nv).toMatchObject({ chan: true, vuot: true });
    expect(nv.canh_bao).toBe(
      'Đã gửi 3/3 lần trong tháng – đạt giới hạn. Liên hệ quản lý nếu cần gửi thêm.',
    );
    expect(quyet_dinh_gui_email(nv, 'thu_cong', true)).toBe('chan');
    const ql = quy_tac_gui_email(ba, NOW, true);
    expect(ql.canh_bao).toContain('Quản lý có thể xác nhận gửi vượt.');
    expect(quyet_dinh_gui_email(ql, 'thu_cong', false)).toBe('can_xac_nhan');
    expect(quyet_dinh_gui_email(ql, 'thu_cong', true)).toBe('gui');
    expect(quy_tac_gui_email([lan()], NOW, false, { toi_da_thang: 1, cach_ngay: 0 })).toMatchObject(
      { chan: true, gan_day: false },
    );
  });
});
