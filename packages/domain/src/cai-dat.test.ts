import { describe, expect, it } from 'vitest';
import { chuan_hoa_cau_hinh, sua_cau_hinh, type SuaCauHinhBangViec } from './bang-viec.js';
import { doc_quy_trinh_cu, kiem_quy_trinh, QUY_TRINH_MAC_DINH } from './bao-cao-thue.js';
import { khoang_han } from './cong-viec.js';

const MAU = [
  {
    ma: 'M01',
    ten_viec: 'Thu chứng từ hằng tháng',
    loai_bc: null,
    danh_muc: null,
    chu_ky: 'thang',
    kich_hoat: true,
  },
];
const goc = chuan_hoa_cau_hinh({}, MAU);
const MA = new Set(['M01', 'M02']);
const sua = (): SuaCauHinhBangViec & { cot: SuaCauHinhBangViec['cot'][number][] } => ({
  nhom: goc.nhom.map((g) => ({ ...g })),
  cot: goc.cot.map((x) => ({ ...x, mau: [...x.mau] })),
  w_cl: goc.so.w_cl,
});
const them_cot = (mau: string[], id = 'moi') => ({
  id,
  ten: 'Cột mới',
  nhom: 'ps',
  bat: true,
  kpi: true,
  duyet: true,
  mau,
});
const loi = (p: SuaCauHinhBangViec) => {
  try {
    sua_cau_hinh(goc, p, MA);
    return null;
  } catch (e) {
    return (e as { ma: string }).ma;
  }
};

describe('sua_cau_hinh', () => {
  it('lưu nguyên cấu hình đang dùng thì không đổi gì', () => {
    expect(sua_cau_hinh(goc, sua(), MA)).toEqual(goc);
  });

  it('thêm cột, đổi tên và tắt cột gốc; phần khác giữ nguyên', () => {
    const p = sua();
    p.cot.push(them_cot(['M02']));
    const phi = p.cot.find((x) => x.id === 'phi')!;
    Object.assign(phi, { ten: '  Phí  ', bat: false, duyet: true });
    const ra = sua_cau_hinh(goc, p, MA);
    expect(ra.cot.at(-1)).toEqual({ ...them_cot(['M02']), loai: 'mau' });
    expect(ra.cot.find((x) => x.id === 'phi')).toMatchObject({
      ten: 'Phí',
      bat: false,
      duyet: false,
      loai: 'phi',
    });
    expect(ra.buoc).toBe(goc.buoc);
    expect(ra.pmkt_mau).toBe(goc.pmkt_mau);
  });

  it.each([
    ['thieu_cot_goc', (p: ReturnType<typeof sua>) => (p.cot = p.cot.filter((x) => x.id !== 'tb'))],
    ['thieu_nhom_goc', (p) => (p.nhom = p.nhom.filter((g) => g.id !== 'bhxh'))],
    ['tong_trong_so', (p) => (p.w_cl += 1)],
    ['trung_ma_cot', (p) => p.cot.push({ ...p.cot[0]! })],
    ['thieu_ten_cot', (p) => (p.cot[0] = { ...p.cot[0]!, ten: ' ' })],
    ['nhom_khong_ton_tai', (p) => (p.cot[0] = { ...p.cot[0]!, nhom: 'khong_co' })],
    ['cot_thieu_mau', (p) => p.cot.push(them_cot([]))],
    ['mau_khong_ton_tai', (p) => p.cot.push(them_cot(['M99']))],
    ['mau_trung_cot', (p) => p.cot.push(them_cot(['M02']), them_cot(['M02'], 'moi2'))],
    ['cot_goc_co_mau', (p) => (p.cot.find((x) => x.id === 'ct')!.mau = ['M02'])],
  ] as [string, (p: ReturnType<typeof sua>) => unknown][])('báo %s', (ma, pha) => {
    const p = sua();
    pha(p);
    expect(loi(p)).toBe(ma);
  });

  it('giữ được mẫu đã xóa đang nằm trong cấu hình', () => {
    expect(() => sua_cau_hinh(goc, sua(), new Set())).not.toThrow();
  });
});

describe('kiem_quy_trinh', () => {
  it('nhận quy trình mặc định và quy trình đọc từ hệ cũ', () => {
    expect(() => kiem_quy_trinh(QUY_TRINH_MAC_DINH)).not.toThrow();
    expect(() => kiem_quy_trinh(doc_quy_trinh_cu({}))).not.toThrow();
  });

  it('bắt buộc cấp trưởng nhóm; chờ chấp nhận thì phải nộp', () => {
    expect(() => kiem_quy_trinh({ ...QUY_TRINH_MAC_DINH, duyet_tn: false })).toThrow(/Trưởng nhóm/);
    expect(() => kiem_quy_trinh({ ...QUY_TRINH_MAC_DINH, cho_chap_nhan: true })).toThrow(/nộp/);
  });
});

describe('khoang_han', () => {
  it('hôm nay và 7 ngày tới, qua cuối tháng', () => {
    expect(khoang_han('hom_nay', '2026-12-28')).toEqual({ tu: '2026-12-28', den: '2026-12-28' });
    expect(khoang_han('7_ngay', '2026-12-28')).toEqual({ tu: '2026-12-28', den: '2027-01-04' });
  });
});
