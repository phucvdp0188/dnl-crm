/**
 * Golden K33: so bộ đọc tờ khai XML và C12-TS với kết quả do **mã cũ** sinh ra
 * (`tools/legacy/golden-ho-so/sinh.mjs`). File mẫu bịa: chỉ chứng minh giống mã cũ, chưa so với file thật.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- vector golden có nhiều hình dạng */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  dong_chu,
  doc_c12,
  nhan_khach_theo_ten,
  so_vn,
  tinh_c12,
  type ManhChu,
  type SoLieuC12,
} from './c12.js';
import { han_nop_to_khai } from './lich-nghia-vu.js';
import { doc_to_khai, quy_tac_rieng, QUY_TAC_TO_KHAI, type ToKhai } from './to-khai.js';

type Obj = Record<string, any>;
const vectors = readFileSync(
  new URL('../../../docs/input/golden/ho-so/vector.jsonl', import.meta.url),
  'utf8',
)
  .trim()
  .split('\n')
  .slice(1)
  .map((d) => JSON.parse(d) as { ham: string; id: string; dau_vao: any; ket_qua: any });
const theo = (ham: string) => vectors.filter((v) => v.ham === ham);

/** Đổi kết quả mới sang tên trường và giá trị của hệ cũ. */
function to_khai_cu(r: ToKhai): Obj {
  const co_rule = !!r.quy_tac;
  return {
    ok: r.ok,
    docDuoc: r.doc_duoc,
    mau: r.doc_duoc ? r.mau : undefined,
    maTKhai: r.doc_duoc ? r.ma_to_khai : undefined,
    thongTu: r.doc_duoc ? r.thong_tu : undefined,
    boSung: r.doc_duoc ? r.bo_sung : undefined,
    ky: r.doc_duoc ? r.ky : undefined,
    tuNgay: r.doc_duoc ? r.tu_ngay : undefined,
    denNgay: r.doc_duoc ? r.den_ngay : undefined,
    mst: r.doc_duoc ? r.mst : undefined,
    tenNNT: r.doc_duoc ? r.ten_nnt : undefined,
    ct: co_rule ? r.quy_tac!.ct : undefined,
    soPhaiNop: r.so_phai_nop,
    nopThua: r.nop_thua,
    thamKhao: r.tham_khao?.so,
    chiTieu: r.chi_tieu.map((c) => `${c.ma}=${c.so}`),
    canhBao: r.canh_bao,
    hanNop: r.doc_duoc
      ? han_nop_to_khai({ kieu: r.kieu_ky, ky: r.ky, den: r.den_ngay, tu: r.tu_ngay }, new Set())
      : undefined,
  };
}

describe('golden tk_parse_', () => {
  it.each(theo('tk_parse_').map((v) => [v.id, v] as const))('%s', (_id, v) => {
    const rieng = ((v.dau_vao.quy_tac ?? []) as [string, string][]).flatMap(
      ([gt, mo_ta]) => quy_tac_rieng(gt, mo_ta) ?? [],
    );
    const moi = to_khai_cu(doc_to_khai(v.dau_vao.xml, [...rieng, ...QUY_TAC_TO_KHAI]));
    const k = v.ket_qua as Obj;
    expect(moi).toEqual({
      ok: k.ok,
      docDuoc: k.docDuoc,
      mau: k.mau,
      maTKhai: k.maTKhai,
      thongTu: k.thongTu,
      boSung: k.boSung,
      ky: k.ky,
      tuNgay: k.tuNgay,
      denNgay: k.denNgay,
      mst: k.mst,
      tenNNT: k.tenNNT,
      ct: k.quyTac?.ct,
      soPhaiNop: k.soPhaiNop,
      nopThua: k.nopThua,
      thamKhao: k.thamKhao?.so,
      chiTieu: (k.chiTieu as Obj[]).map((c) => `${c.ma}=${c.so}`),
      // Câu chữ của một cảnh báo giữ nguyên như hệ cũ.
      canhBao: k.canhBao,
      hanNop: k.hanNop,
    });
  });
});

/** Tên trường mới → tên của hệ cũ. */
const TEN_CU: Record<string, string> = {
  so_ld: 'soLD',
  quy_luong: 'quyLuong',
  ky_truoc_thieu: 'kyTruocThieu',
  ky_truoc_thua: 'kyTruocThua',
  ky_truoc_lai: 'kyTruocLai',
  phat_sinh: 'phatSinh',
  dieu_chinh: 'dieuChinh',
  lai: 'lai',
  de_lai: 'deLai',
  da_nop: 'daNop',
  ck_thieu: 'ckThieu',
  ck_thua: 'ckThua',
  ck_lai: 'ckLai',
};
const CHU: Record<string, string> = {
  ky: 'ky',
  ten_dv: 'tenDV',
  ma_don_vi: 'maDonVi',
  ngay_tb: 'ngayTB',
  han_doi_chieu: 'hanDoiChieu',
};
const CQ: Record<string, string> = {
  ten: 'ten',
  dia_chi: 'diaChi',
  sdt: 'sdt',
  stk: 'stk',
  nh: 'nh',
  stk_kb: 'stkKB',
  kb: 'kb',
};

describe('golden P.c12', () => {
  it.each(theo('c12').map((v) => [v.id, v] as const))('%s', (_id, v) => {
    const moi = doc_c12(dong_chu(v.dau_vao.trang as ManhChu[][]));
    const k = v.ket_qua as Obj | null;
    if (!k) {
      expect(moi).toBeNull();
      return;
    }
    expect(moi).not.toBeNull();
    const m = moi as SoLieuC12;
    for (const [a, b] of Object.entries(TEN_CU)) {
      expect([a, m[a as keyof SoLieuC12]]).toEqual([a, k[b] ?? 0]);
    }
    for (const [a, b] of Object.entries(CHU)) {
      expect([a, m[a as keyof SoLieuC12]]).toEqual([a, k[b] ?? '']);
    }
    expect(m.cq).toEqual(
      Object.fromEntries(
        Object.entries(CQ).flatMap(([a, b]) => (k.cq[b] !== undefined ? [[a, k.cq[b]]] : [])),
      ),
    );
    expect(m.ket_qua).toEqual(k.ketQua);
    expect(m.canh_bao).toEqual(k.canhBao);
  });

  it.each(theo('nb_calc_').map((v) => [v.id, v] as const))('nb_calc_ %s', (_id, v) => {
    const vao = v.dau_vao as Obj;
    const so = Object.fromEntries(Object.entries(TEN_CU).map(([a, b]) => [a, vao[b] ?? 0]));
    const r = tinh_c12(so as unknown as SoLieuC12);
    const k = v.ket_qua as Obj;
    expect(r).toEqual({
      ky_truoc_no: k.kyTruoc,
      phat_sinh: k.phatSinh,
      tien_lai: k.lai,
      so_da_nop: k.daNop,
      con_no: k.conNo,
      so_thua: k.thua,
      so_phai_nop: k.phaiNop,
      lech: k.lech,
    });
  });

  it.each(theo('P.num').map((v) => [v.id, v] as const))('%s', (_id, v) => {
    expect(so_vn(v.dau_vao as string)).toBe(v.ket_qua);
  });
});

describe('golden nb_findKH_ (theo tên)', () => {
  it.each(theo('nb_findKH_').map((v) => [v.id, v] as const))('%s', (_id, v) => {
    const ds = (v.dau_vao.khach as Obj[]).map((k) => ({ ma: k.MaKH, ten_dn: k.TenDN as string }));
    const r = nhan_khach_theo_ten(v.dau_vao.ten as string, ds);
    expect({ chon: r.chon?.ma ?? null, goi_y: r.goi_y.map((x) => x.ma) }).toEqual(v.ket_qua);
  });
});
