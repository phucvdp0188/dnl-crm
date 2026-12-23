/** Đối chiếu với mã cũ (vector sinh bởi `tools/legacy/golden-van-ban/sinh.mjs`). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  khoang_ngay,
  khoi_tien_do,
  lap_tien_do,
  moc_mac_dinh,
  thoi_gian_cua,
  type KeHoachTienDo,
} from './tien-do-thuc-hien.js';
import {
  cam_ket,
  de_xuat_theo_dich_vu,
  luu_y_theo_dich_vu,
  pham_vi_cong_viec,
  so_bao_gia_day_du,
  xet_rang_tu_dong,
  type DichVuVanBan,
} from './van-ban-bien.js';

const goc = new URL('../../../docs/input/golden/van-ban/', import.meta.url);
const doc = <T>(ten: string): T[] =>
  readFileSync(new URL(`${ten}.jsonl`, goc), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T);

const DON_VI: Record<string, string> = {
  'Ngày làm việc': 'ngay_lam_viec',
  Ngày: 'ngay',
  Tháng: 'thang',
};
const CHU_KY: Record<string, string> = { Tháng: 'thang', Quý: 'quy', Năm: 'nam' };
const CACH: Record<string, string> = { 'Song song': 'song_song', 'Lần lượt': 'lan_luot' };
const HIEN: Record<string, string> = {
  'Theo từng dịch vụ': 'theo_tung_dich_vu',
  'Hiện ngày cụ thể': 'hien_ngay_cu_the',
  'Chỉ ghi thời gian': 'chi_ghi_thoi_gian',
};

interface VecTienDo {
  dong: Record<string, string | number>[];
  ngay: string;
  cach: string;
  hien: string;
  moc: string;
  ngay_le: string[];
  plan: {
    rows: { ten: string; text: string; tuNgay?: string; denNgay?: string; show?: boolean }[];
    timed: number;
    total: Record<string, unknown> | null;
  };
  block: Record<string, string>;
}

/** Dựng lại HTML như `tg_block_` để so cả câu chữ lẫn lựa chọn hiển thị. */
function html(p: KeHoachTienDo, ben: 'Bên A' | 'Quý khách'): string {
  const k = khoi_tien_do(p, ben);
  if (!k) return '';
  if (k.gon) return `<p><b>${k.gon.nhan}</b> ${k.gon.noi_dung}</p>`;
  let s =
    '<table class="dvit"><tr><th style="width:7%">STT</th><th>Dịch vụ</th><th style="width:28%">Thời gian dự kiến</th><th style="width:28%">Ghi chú</th></tr>' +
    k.dong
      .map(
        (r, i) =>
          `<tr><td class="ct">${i + 1}</td><td>${r.ten}</td><td>${r.thoi_gian}${r.du_kien ? `<div class="ds">${r.du_kien}</div>` : ''}</td><td>${r.ghi_chu}</td></tr>`,
      )
      .join('') +
    '</table>';
  if (k.ket) {
    // Hệ cũ tô đậm khoảng ngày trong câu kết.
    const khoang = p.tong && p.tong.hien ? khoang_ngay(p.tong.tu_ngay, p.tong.den_ngay) : '';
    const nd = khoang ? k.ket.noi_dung.replace(khoang, `<b>${khoang}</b>`) : k.ket.noi_dung;
    s += `<p style="margin-top:6pt"><b>${k.ket.nhan}</b> ${nd}</p>`;
  }
  return s;
}

describe('tiến độ thực hiện khớp Docs.js:tg_plan_, tg_block_', () => {
  it.each(doc<VecTienDo>('tien-do').map((v, i) => [i, v] as const))('vector %i', (_i, v) => {
    const le = new Set(v.ngay_le);
    expect(moc_mac_dinh(v.ngay, le)).toBe(v.moc);
    const p = lap_tien_do(
      v.dong.map((d, j) => ({
        ten: `Dịch vụ ${j + 1}`,
        tg: thoi_gian_cua(null, {
          tg_tu: d.TG_Tu as number,
          tg_den: d.TG_Den as number,
          tg_don_vi: DON_VI[d.TG_DonVi as string],
          tg_hien_ngay: d.TG_HienNgay as string,
          tg_ghi_chu: d.TG_GhiChu as string,
          chu_ky_thu: CHU_KY[d.ChuKyThu as string],
        }),
      })),
      { cach: CACH[v.cach]!, hien: HIEN[v.hien]!, moc: v.moc },
      le,
    );
    expect(p.so_co_han).toBe(v.plan.timed);
    expect(p.dong.map((r) => [r.ten, r.text, r.tu_ngay, r.den_ngay, r.hien])).toEqual(
      v.plan.rows.map((r) => [r.ten, r.text, r.tuNgay ?? null, r.denNgay ?? null, r.show ?? false]),
    );
    const t = v.plan.total;
    expect(p.tong && [p.tong.tu_ngay, p.tong.den_ngay, p.tong.text, p.tong.hien]).toEqual(
      t && [t.tuNgay, t.denNgay, t.text, t.show],
    );
    expect(html(p, 'Bên A')).toBe(v.block['Bên A']);
    expect(html(p, 'Quý khách')).toBe(v.block['Quý khách']);
  });
});

const { dv, ten } = JSON.parse(readFileSync(new URL('dich-vu.json', goc), 'utf8')) as {
  dv: Record<string, Record<string, string>>;
  ten: Record<string, string>;
};
const dich_vu = (bo: string[]): DichVuVanBan[] =>
  bo.map((k) => ({
    ma_dv: k,
    ten_dv: ten[k]!,
    nhom: dv[k]!.NhomDV ?? '',
    hd_xet_rang: dv[k]!.HD_XetRang ?? null,
    tv_de_xuat: dv[k]!.TV_DeXuat ?? null,
    tv_luu_y: dv[k]!.TV_LuuY ?? null,
    tv_cong_viec: dv[k]!.TV_CongViec ?? null,
    tv_noi_nop: dv[k]!.TV_NoiNop ?? null,
    tv_cam_ket_hoan: dv[k]!.TV_CamKetHoan ?? null,
  }));

it('số báo giá đầy đủ khớp doc_soBG_', () => {
  for (const v of doc<{ ma: string; mau: string; tat: string; ngay: string; kq: string }>(
    'so-bao-gia',
  )) {
    expect(so_bao_gia_day_du({ ma: v.ma, mau: v.mau, ten_viet_tat: v.tat, ngay_lap: v.ngay })).toBe(
      v.kq,
    );
  }
});

it('đoạn "Xét rằng" khớp doc_xetRangAuto_', () => {
  for (const v of doc<{ bo: string[]; hien_trang: string; mau: string; kq: string }>('xet-rang')) {
    expect(
      xet_rang_tu_dong({
        hien_trang: v.hien_trang,
        dich_vu: dich_vu(v.bo),
        mau_cai_dat: v.mau,
      }),
    ).toBe(v.kq);
  }
});

it('biến thư đề xuất khớp doc_tvVars_', () => {
  for (const v of doc<{
    bo: string[];
    bg: Record<string, string>;
    mau: string | null;
    tat: string;
    kq: {
      TV_DeXuat: string;
      TV_LuuY: string;
      TV_CamKet: string;
      pham_vi: { nd: string; tg: string; kq: string; nn?: string }[];
    };
  }>('thu-de-xuat')) {
    const ds = dich_vu(v.bo);
    expect(de_xuat_theo_dich_vu(v.bg.TV_DeXuat!, ds)).toBe(v.kq.TV_DeXuat);
    expect(luu_y_theo_dich_vu(v.bg.TV_LuuY!, ds)).toBe(v.kq.TV_LuuY);
    expect(
      cam_ket({
        mau_cai_dat: v.mau,
        hoan_bao_gia: v.bg.TV_CamKetHoan!,
        dich_vu: ds,
        ten_viet_tat: v.tat,
      }),
    ).toBe(v.kq.TV_CamKet);
    expect(pham_vi_cong_viec(ds).map((b) => [b.nd, b.tg, b.kq, b.noi_nop])).toEqual(
      v.kq.pham_vi.map((b) => [b.nd, b.tg, b.kq, b.nn ?? '']),
    );
  }
});
