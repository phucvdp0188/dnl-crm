import { describe, expect, it } from 'vitest';
import type { Dong, Sheet } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';
import { BO_DONG } from '../issue.js';
import { sinh_du_lieu_gia } from './fake.js';
import { transform, type BanGhi } from './transform.js';

const bo = sinh_du_lieu_gia({ khach: 20, seed: 42 });
const sheets = (): Map<string, Sheet> =>
  new Map(
    [...bo.sheet].map(([ten, dong]) => [
      ten,
      {
        ten,
        cot: [...(TIEU_DE_SHEET[ten.replace(/_LT$/, '')] ?? [])],
        dong: structuredClone(dong),
      },
    ]),
  );
const trong = (gia_tri: Dong): Dong => ({
  ...(Object.fromEntries(TIEU_DE_SHEET.CH_MangNghiepVu!.map((c) => [c, ''])) as Dong),
  ...gia_tri,
});
const bang = (kq: ReturnType<typeof transform>): BanGhi[] => kq.bang.get('sys.mang_nghiep_vu')!;

describe('CH_MangNghiepVu', () => {
  it('đổi nhãn mảng, tách giá trị, NhomDV/LoaiHD sang mã enum, bỏ giá trị lạ', () => {
    const kq = transform(sheets(), new Map());
    const ds = bang(kq);
    const nhom_kt = ds.find((b) => b.mang === 'ke_toan' && b.loai_du_lieu === 'NhomDV')!;
    expect(nhom_kt.gia_tri).toEqual(['ke_toan', 'thue', 'bao_hiem']);
    const hd_pl = ds.find((b) => b.mang === 'phap_ly' && b.loai_du_lieu === 'LoaiHD')!;
    expect(hd_pl.gia_tri).toEqual(['dich_vu_phap_ly_dkkd']);
    expect(kq.issues.ds.some((i) => i.ma_loi === 'gia_tri_la')).toBe(true);
    const cv = ds.find((b) => b.mang === 'ke_toan' && b.loai_du_lieu === 'DanhMucCV')!;
    expect(cv.gia_tri).toEqual(['Thuế', 'Kế toán', 'Hóa đơn', 'Bảo hiểm']);
  });

  it('mảng lạ, loại lạ bị bỏ; dòng trùng gộp giá trị vào dòng mã nhỏ nhất', () => {
    const s = sheets();
    const dong = s.get('CH_MangNghiepVu')!.dong;
    dong.push(
      trong({ ID: 'MNV900', Mang: 'Nhân sự', LoaiDuLieu: 'NhomDV', GiaTri: 'Thuế' }),
      trong({ ID: 'MNV901', Mang: 'Kế toán', LoaiDuLieu: 'Khác', GiaTri: 'x' }),
      trong({
        ID: 'MNV902',
        Mang: 'Kế toán',
        LoaiDuLieu: 'NhomDV',
        GiaTri: 'Sản phẩm số; Kế toán',
      }),
    );
    const kq = transform(s, new Map());
    const ds = bang(kq);
    expect(ds.some((b) => ['MNV900', 'MNV901', 'MNV902'].includes(String(b.code)))).toBe(false);
    const kt = ds.find((b) => b.mang === 'ke_toan' && b.loai_du_lieu === 'NhomDV')!;
    expect(kt.gia_tri).toEqual(['ke_toan', 'thue', 'bao_hiem', 'san_pham_so']);
    const bo_dong = kq.issues.ds.filter(
      (i) => i.bang === 'CH_MangNghiepVu' && i.ma_loi === BO_DONG,
    );
    expect(bo_dong.map((i) => i.code).sort()).toEqual(['MNV900', 'MNV901', 'MNV902']);
    expect(kq.thong_ke.CH_MangNghiepVu!.so_bo).toBe(3);
  });
});
