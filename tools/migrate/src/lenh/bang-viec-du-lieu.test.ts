import { describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';
import {
  checklist_nhap_lieu,
  diem_thang,
  doc_cau_hinh,
  dong_cau_hinh,
  dung_nguon,
  gio_vn,
  so_diem_he_cu,
  tom_tat_diem,
  type CacBang,
  type Dong,
} from './bang-viec-du-lieu.js';
import { sinh_du_lieu_gia } from './fake.js';
import { transform } from './transform.js';

const bo = sinh_du_lieu_gia({ khach: 40, seed: 42 });
const kq = transform(
  new Map<string, Sheet>(
    [...bo.sheet].map(([ten, dong]) => [
      ten,
      {
        ten,
        cot: [...(TIEU_DE_SHEET[ten.replace(/_LT$/, '')] ?? [])],
        dong: structuredClone(dong),
      },
    ]),
  ),
  new Map(),
);
const tf: CacBang = kq.bang;

/** Dạng DB trả qua `to_jsonb`: số thành chuỗi, thời điểm về UTC, thứ tự dòng khác. */
function nhu_db(bang: CacBang): CacBang {
  const doi = (v: unknown): unknown => {
    if (typeof v === 'number') return String(v);
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T.*[+-]\d{2}:\d{2}$/.test(v)) {
      return new Date(Date.parse(v)).toISOString();
    }
    return v;
  };
  return new Map(
    [...bang].map(([ten, ds]) => [
      ten,
      [...ds]
        .reverse()
        .map((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, doi(v)]))),
    ]),
  );
}

const HOM_NAY = '2026-12-10';
const thang = [
  ...new Set(
    (tf.get('ops.cong_viec') ?? [])
      .map((v) => String(v.han_xu_ly ?? '').slice(0, 7))
      .filter((k) => /^\d{4}-\d{2}$/.test(k) && k <= HOM_NAY.slice(0, 7)),
  ),
]
  .sort()
  .slice(-6);

describe('bang-viec-du-lieu', () => {
  it('gio_vn đưa mọi offset về giờ Việt Nam, giữ ngày thuần', () => {
    expect(gio_vn('2026-03-01T08:30:00+07:00')).toBe('2026-03-01 08:30:00');
    expect(gio_vn('2026-03-01T01:30:00Z')).toBe('2026-03-01 08:30:00');
    expect(gio_vn('2026-03-01T01:30:00+00:00')).toBe('2026-03-01 08:30:00');
    expect(gio_vn('2026-03-01')).toBe('2026-03-01');
    expect(gio_vn('')).toBeNull();
  });

  it('dong_cau_hinh và doc_cau_hinh là cặp ngược', () => {
    const [d] = tf.get('sys.cau_hinh_bang_viec')!;
    const cfg = doc_cau_hinh(d as Dong);
    expect(cfg.so.w_cl).toBe(15);
    expect(cfg.pmkt_mau).toBe('M04');
    expect(dong_cau_hinh(cfg)).toEqual({
      nhom: d!.nhom,
      cot: d!.cot,
      buoc: d!.buoc,
      duyet_muc: d!.duyet_muc,
      so: d!.so,
    });
  });

  it('cùng dữ liệu ở hai dạng kiểu (transform / DB) cho cùng điểm', () => {
    expect(thang.length).toBeGreaterThan(0);
    const a = dung_nguon(tf);
    const b = dung_nguon(nhu_db(tf));
    let so_nv = 0;
    for (const ky of thang) {
      const x = diem_thang(a, ky, HOM_NAY);
      const y = diem_thang(b, ky, HOM_NAY);
      expect(x).not.toBeNull();
      expect(y!.map((r) => [r.nv, tom_tat_diem(r.diem)])).toEqual(
        x!.map((r) => [r.nv, tom_tat_diem(r.diem)]),
      );
      so_nv += x!.length;
    }
    expect(so_nv).toBeGreaterThan(0);
  });

  it('kỳ trước cấu hình đầu tiên: không tính điểm', () => {
    expect(diem_thang(dung_nguon(tf), '1999-01', HOM_NAY)).toBeNull();
  });

  it('so điểm hệ cũ: thưởng khảo sát không bị báo lệch giả', () => {
    // Một lượt trả về (`hd: 'tl'`) để điểm chất lượng dưới 100, khi đó thưởng khảo sát mới đổi điểm.
    const n0 = dung_nguon(tf);
    const ky = thang[thang.length - 1]!;
    const v = n0.viec.find(
      (x) =>
        x.nguoi_thuc_hien && diem_thang(n0, ky, HOM_NAY)!.some((r) => r.nv === x.nguoi_thuc_hien),
    )!;
    const nv = v.nguoi_thuc_hien!;
    const n = {
      ...n0,
      // Bản export không có sheet KhaoSat.
      khao_sat: new Map<string, number[]>(),
      viec: n0.viec.map((x) =>
        x === v
          ? { ...x, lich_su_duyet: [...x.lich_su_duyet, { hd: 'tl', at: `${ky}-15 10:00:00` }] }
          : x,
      ),
    } as typeof n0;
    const diem = (ks: readonly number[]) =>
      diem_thang(n, ky, HOM_NAY, () => ks)!.find((x) => x.nv === nv)!.diem.diem;
    const goc = diem([]);
    const thuong = diem([4.5]);
    expect(thuong).toBeGreaterThan(goc);
    expect(diem([3])).toBe(goc);
    // Phiếu đã chuyển được tính mà không cần cột KhaoSatTB.
    const co_phieu = { ...n, khao_sat: new Map([[`${ky}|${nv}`, [5]]]) };
    expect(diem_thang(co_phieu, ky, HOM_NAY)!.find((x) => x.nv === nv)!.diem.diem).toBe(thuong);

    const so = (cu: Record<string, string>[], co_cot_ks: boolean) =>
      so_diem_he_cu({ n, cu, co_cot_ks, id_nd: new Map([['ND_X', nv]]), hom_nay: HOM_NAY });
    const dong = (d: number, ks?: string) => ({
      Ky: ky,
      MaND: 'ND_X',
      Diem: String(d).replace('.', ','),
      ...(ks === undefined ? {} : { KhaoSatTB: ks }),
    });
    // Không có cột KhaoSatTB: điểm có thưởng được chấp nhận, đếm riêng.
    const a = so([dong(goc), dong(thuong)], false);
    expect(a.lech).toEqual([]);
    expect(a.nho_thuong).toBe(1);
    expect(a.tom_tat).toContain('1 chỉ khớp khi cộng thưởng khảo sát');
    // Có cột: tính đúng theo khảo sát của dòng.
    expect(so([dong(thuong, '4,5')], true).lech).toEqual([]);
    expect(so([dong(goc, '')], true).lech).toEqual([]);
    expect(so([dong(thuong, '')], true).lech).toHaveLength(1);
    expect(so([dong(goc, '4.2')], true).lech).toHaveLength(1);
    // Lệch thật vẫn báo.
    expect(so([dong(1)], false).lech).toEqual([`Điểm hệ cũ ${ky} ND_X: 1 ≠ hệ mới ${String(goc)}`]);
    expect(so([{ Ky: ky, MaND: 'ND_KHONG_CO', Diem: '50' }], false).lech).toHaveLength(1);
  });

  it('checklist nhập liệu của dữ liệu giả khớp buoc_cua_viec', () => {
    const ds = checklist_nhap_lieu(dung_nguon(tf));
    expect(ds.length).toBeGreaterThan(0);
    for (const x of ds) {
      expect(x.buoc.length, x.code).toBeGreaterThan(0);
      if (x.mong) expect(x.buoc, x.code).toEqual(x.mong);
    }
  });
});
