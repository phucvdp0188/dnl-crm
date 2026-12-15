/**
 * Vector viết tay từ `Web.js`, mỗi quy tắc W20–W27 ít nhất một. Dữ liệu giả.
 */
import { describe, expect, it } from 'vitest';
import {
  bo_dau,
  bo_sung_lien_he,
  cat_chuoi,
  chon_khach_web,
  chuan_lien_lac_web,
  chuoi_tim_dich_vu,
  doan_dich_vu_web,
  ghi_chu_web,
  gia_tri_du_kien_web,
  lien_he_moi_tu_web,
  tach_the_ref_web,
  tach_tu_web,
  ten_co_hoi_web,
  the_ref_web,
  tim_lien_he_web,
} from './web-lead.js';

describe('chuỗi từ website', () => {
  it('W20: bỏ ký tự điều khiển, trim, cắt (Web.js:web_clip_)', () => {
    expect(cat_chuoi('  a\u0000b\u001fc\td\ne  ')).toBe('abc\td\ne');
    expect(cat_chuoi('x'.repeat(300))).toHaveLength(200);
    expect(cat_chuoi('abcdef', 3)).toBe('abc');
    expect(cat_chuoi(null)).toBe('');
    expect(cat_chuoi(undefined)).toBe('');
    expect(cat_chuoi(0)).toBe('0');
  });

  it('W21: thẻ chống trùng [WEB:ref] (Web.js:web_lead_)', () => {
    expect(the_ref_web(' wp-123 ')).toBe('[WEB:wp-123]');
    expect(the_ref_web('r'.repeat(100))).toBe(`[WEB:${'r'.repeat(80)}]`);
    expect(the_ref_web('')).toBe('');
    expect(tach_the_ref_web('Nguồn: Website\nLời nhắn: x\n[WEB:wp-1]')).toEqual({
      ref: ['wp-1'],
      ghi_chu: 'Nguồn: Website\nLời nhắn: x',
    });
    expect(tach_the_ref_web(null)).toEqual({ ref: [], ghi_chu: '' });
  });

  it('W22: SĐT, email hợp lệ; thiếu cả hai thì lỗi (Web.js:web_lead_)', () => {
    expect(chuan_lien_lac_web('0900 000 001', ' A@Vidu.TEST ')).toEqual({
      sdt: '0900 000 001',
      email: 'a@vidu.test',
    });
    expect(chuan_lien_lac_web('123', 'a@vidu.test').sdt).toBe('');
    expect(chuan_lien_lac_web('0900000001', 'sai@x.y').email).toBe('');
    expect(() => chuan_lien_lac_web('', 'khong-phai-email')).toThrow(
      'Khách chưa để lại số điện thoại hoặc email hợp lệ.',
    );
  });

  const DS = [
    { id: '1', sdt: null, email: 'x@vidu.test; A@vidu.test' },
    { id: '2', sdt: '+84 900 000 001', email: null },
  ];

  it('W23: tìm theo SĐT rồi theo email (Web.js:web_lead_)', () => {
    expect(tim_lien_he_web(DS, { sdt: '0900000001', email: 'a@vidu.test' })?.id).toBe('2');
    expect(tim_lien_he_web(DS, { sdt: '0900000009', email: 'a@vidu.test' })?.id).toBe('1');
    expect(tim_lien_he_web(DS, { sdt: '', email: 'khac@vidu.test' })).toBeNull();
    expect(tim_lien_he_web(DS, { sdt: '0900000009', email: '' })).toBeNull();
  });

  it('W23: người đã có chỉ bổ sung ô trống; người mới có tên dự phòng (Web.js:web_lead_)', () => {
    const ll = { sdt: '0900000001', email: 'a@vidu.test' };
    expect(bo_sung_lien_he({ sdt: '', email: null }, ll)).toEqual(ll);
    expect(bo_sung_lien_he({ sdt: '0911', email: 'c@vidu.test' }, ll)).toEqual({});
    expect(lien_he_moi_tu_web('', ll, 'form')).toEqual({
      ho_ten: '0900000001',
      sdt: '0900000001',
      email: 'a@vidu.test',
      ghi_chu: 'Từ website (form)',
    });
    expect(lien_he_moi_tu_web('', { sdt: '', email: 'a@vidu.test' }, '')).toMatchObject({
      ho_ten: 'a@vidu.test',
      ghi_chu: 'Từ website',
    });
    expect(lien_he_moi_tu_web('Khách A', ll, '').ho_ten).toBe('Khách A');
  });

  it('W25: doanh nghiệp đầu tiên chưa ngừng, chưa thanh lý (Web.js:web_lead_)', () => {
    const ds = [
      { id: 'a', lien_he_id: 'lh', trang_thai: 'ngung' },
      { id: 'b', lien_he_id: 'lh', trang_thai: 'da_thanh_ly' },
      { id: 'c', lien_he_id: 'khac', trang_thai: 'dang_hop_tac' },
      { id: 'd', lien_he_id: 'lh', trang_thai: null },
    ];
    expect(chon_khach_web(ds, 'lh')?.id).toBe('d');
    expect(chon_khach_web(ds, 'khong-co')).toBeNull();
  });
});

describe('đoán dịch vụ (Web.js:web_tokens_, web_matchDV_)', () => {
  const DM = [
    { ma: 'DV01', ten: 'Thành lập doanh nghiệp' },
    { ma: 'DV02', ten: 'Đăng ký kinh doanh hộ cá thể' },
    { ma: 'DV03', ten: 'Chữ ký số' },
    { ma: 'DV04', ten: 'Hóa đơn điện tử' },
    { ma: 'DV05', ten: 'Bảo hiểm xã hội' },
    { ma: 'DV06', ten: 'Báo cáo tài chính' },
    { ma: 'DV07', ten: 'Đăng ký kinh doanh' },
    { ma: 'DV08', ten: 'Kế toán trọn gói', kich_hoat: false },
  ];

  it('W24: bỏ dấu, phân cách nghìn, từ dừng, chữ đơn (Web.js:web_matchDV_)', () => {
    expect(bo_dau('Đăng Ký Thuế')).toBe('dang ky thue');
    expect(tach_tu_web('Gói dịch vụ kế toán 1.000.000 đ, 5 & x')).toEqual([
      'ke',
      'toan',
      '1000000',
      '5',
    ]);
    expect(tach_tu_web('Tư vấn và dịch vụ khác')).toEqual([]);
  });

  it.each([
    ['Thành lập công ty', ['thanh', 'lap', 'doanh', 'nghiep'], 'DV01'],
    ['Xin giấy phép kinh doanh', ['xin', 'dang', 'ky', 'kinh', 'doanh'], 'DV07'],
    ['GPKD', ['dang', 'ky', 'kinh', 'doanh'], 'DV07'],
    ['ĐKKD', ['dang', 'ky', 'kinh', 'doanh'], 'DV07'],
    ['HKD', ['ho', 'kinh', 'doanh'], 'DV02'],
    ['CKS', ['chu', 'ky', 'so'], 'DV03'],
    ['HĐĐT', ['hoa', 'don', 'dien', 'tu'].filter((w) => w !== 'tu'), 'DV04'],
    ['BHXH', ['bao', 'hiem', 'xa', 'hoi'], 'DV05'],
    ['BCTC', ['bao', 'cao', 'tai', 'chinh'], 'DV06'],
  ])('W24: từ đồng nghĩa "%s" (Web.js:web_matchDV_)', (chuoi, tu, ma) => {
    expect(tach_tu_web(chuoi)).toEqual(tu);
    expect(doan_dich_vu_web([chuoi], DM)).toEqual([ma]);
  });

  it('W24: trùng mã dịch vụ thì chọn luôn, không xét điểm (Web.js:web_matchDV_)', () => {
    expect(doan_dich_vu_web([' dv03 '], DM)).toEqual(['DV03']);
    // tên dịch vụ đứng sau chứa đúng chuỗi mã vẫn không thắng được trùng mã
    const dm = [
      { ma: 'CKS1', ten: 'Gia hạn' },
      { ma: 'X', ten: 'CKS1' },
    ];
    expect(doan_dich_vu_web(['CKS1'], dm)).toEqual(['CKS1']);
  });

  it('W24: ngưỡng tỉ lệ 0,6 (Web.js:web_matchDV_)', () => {
    const dm = [{ ma: 'A', ten: 'alpha beta gamma delta epsilon' }];
    // 3/5 = 0,6: đạt
    expect(doan_dich_vu_web(['alpha beta gamma kappa sigma'], dm)).toEqual(['A']);
    // 2/4 = 0,5 và 2/5 = 0,4: không đạt
    expect(doan_dich_vu_web(['alpha beta kappa sigma'], dm)).toEqual([]);
  });

  it('W24: chuỗi một từ chỉ cần 1 từ chung; chuỗi nhiều từ cần ≥ 2 (Web.js:web_matchDV_)', () => {
    const dm = [
      { ma: 'A', ten: 'logo' },
      { ma: 'B', ten: 'Thiết kế logo công ty' },
    ];
    expect(doan_dich_vu_web(['logo'], dm)).toEqual(['A']);
    expect(doan_dich_vu_web(['logo'], [dm[1]!])).toEqual(['B']);
    expect(doan_dich_vu_web(['logo đẹp'], dm)).toEqual([]);
  });

  it('W24: bằng điểm lấy dịch vụ đứng trước, không lặp mã, bỏ dịch vụ tắt và chuỗi rỗng (Web.js:web_matchDV_)', () => {
    const dm = [
      { ma: 'A', ten: 'Chữ ký số' },
      { ma: 'B', ten: 'Chữ ký số' },
      { ma: 'C', ten: '' },
    ];
    expect(doan_dich_vu_web(['chữ ký số', 'CKS', 'và', ''], dm)).toEqual(['A']);
    expect(doan_dich_vu_web(['Kế toán trọn gói', 'DV08'], DM)).toEqual([]);
  });

  it('W24: chuỗi đem đoán gồm dịch vụ tách ,; và tối đa 20 tên sản phẩm (Web.js:web_matchDV_)', () => {
    const sp = Array.from({ length: 25 }, (_, i) => ({ ten: `SP ${i}` }));
    const ds = chuoi_tim_dich_vu('CKS ; Hóa đơn,, ', sp);
    expect(ds.slice(0, 3)).toEqual(['CKS', 'Hóa đơn', 'SP 0']);
    expect(ds).toHaveLength(22);
    expect(chuoi_tim_dich_vu(undefined, [null, { ten: null }])).toEqual([]);
    expect(chuoi_tim_dich_vu('', null)).toEqual([]);
  });
});

describe('cơ hội từ website (Web.js:web_lead_)', () => {
  it('W26: giá khách gửi nếu > 0, không thì tổng đơn giá (Web.js:web_lead_)', () => {
    expect(gia_tri_du_kien_web('2500000', [1, 2])).toBe(2_500_000);
    expect(gia_tri_du_kien_web('', [1_000_000, null, 500_000])).toBe(1_500_000);
    expect(gia_tri_du_kien_web(-5, [10])).toBe(10);
    expect(gia_tri_du_kien_web(undefined, [])).toBe(0);
  });

  it('W27: tên cơ hội theo thứ tự dự phòng (Web.js:web_lead_)', () => {
    expect(ten_co_hoi_web({}, ['CKS', 'HĐĐT'], 'Công ty Giả', 'A')).toBe(
      'CKS + HĐĐT – Công ty Giả',
    );
    expect(ten_co_hoi_web({ dich_vu: 'Kế toán', cong_ty: 'Cty B' }, [], null, 'A')).toBe(
      'Kế toán – Cty B',
    );
    expect(ten_co_hoi_web({ san_pham: [{ ten: 'Gói 1' }] }, [], null, 'A')).toBe('Gói 1 – A');
    expect(ten_co_hoi_web({}, [], null, 'A')).toBe('Khách hỏi từ website – A');
  });

  it('W27: ghi chú nhiều dòng, bỏ dòng trống, không có thẻ ref (Web.js:web_lead_)', () => {
    expect(
      ghi_chu_web({
        nguon: 'Form liên hệ',
        dich_vu: 'CKS',
        san_pham: [{ ten: 'Gói 1', sl: 2, gia: '1500000' }, { ten: 'Gói 2', sl: 1 }, null],
        cong_ty: 'Cty B',
        noi_dung: 'Gọi buổi sáng',
        trang: '/bang-gia',
      }),
    ).toBe(
      [
        'Nguồn: Form liên hệ',
        'Dịch vụ khách chọn: CKS',
        'Sản phẩm: Gói 1 ×2 (1.500.000 đ); Gói 2; ',
        'Doanh nghiệp: Cty B',
        'Lời nhắn: Gọi buổi sáng',
        'Trang: /bang-gia',
      ].join('\n'),
    );
    expect(ghi_chu_web({})).toBe('Nguồn: Website');
  });
});
