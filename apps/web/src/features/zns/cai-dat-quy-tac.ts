/** Quy tắc thuần của màn Cài đặt ZNS: ô nhập ↔ thân PATCH, và việc nào phải hỏi lại. */
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { dong } from './quy-tac';

export const O_SO = [
  ['ngan_sach', 'Ngân sách tháng (đ)', 999_999_999_999],
  ['tu_dong', 'Phần cho tin tự động (đ)', 999_999_999_999],
  ['chien_dich', 'Phần cho chiến dịch (đ)', 999_999_999_999],
  ['tran_ngay', 'Trần chi mỗi ngày (đ)', 999_999_999_999],
  ['canh_bao', 'Cảnh báo khi đã dùng (%)', 100],
  ['toi_da_khach', 'Số ZNS tối đa mỗi khách mỗi tháng', 999_999_999_999],
  ['khong_trung', 'Không gửi lại cùng mẫu trong (ngày)', 3650],
] as const;

export type KhoaSo = (typeof O_SO)[number][0];
export type MauLoai = { loai: string; mau: string; toi_da: string };

export type NhapZns = Record<KhoaSo, string> & {
  vuot_gap: boolean;
  vong_gui: boolean;
  gio_tu: string;
  gio_den: string;
  loai_mau: MauLoai[];
};

export const tuCaiDat = (c: S['ZnsSettings']): NhapZns => ({
  ...(Object.fromEntries(O_SO.map(([k]) => [k, String(c[k])])) as Record<KhoaSo, string>),
  vuot_gap: c.vuot_gap,
  vong_gui: c.vong_gui,
  gio_tu: c.gio_tu,
  gio_den: c.gio_den,
  loai_mau: c.loai_mau.map((x) => ({ loai: x.loai, mau: x.mau, toi_da: String(x.toi_da) })),
});

const soHopLe = (s: string, max: number): number | null => {
  const t = s.trim();
  const n = Number(t);
  return /^\d+$/.test(t) && n <= max ? n : null;
};

/** Thân PATCH gồm các ô đã đổi; `loi` khi còn ô sai. */
export function thanCaiDat(
  v: NhapZns,
  goc: NhapZns,
): { patch: S['ZnsSettingsPatch']; loi: string | null } {
  const doi = thayDoi(v, goc);
  const patch: S['ZnsSettingsPatch'] = {};
  const sai = (loi: string) => ({ patch: {}, loi });
  const so = {} as Record<KhoaSo, number>;
  for (const [k, ten, max] of O_SO) {
    const n = soHopLe(v[k], max);
    if (n === null) return sai(`${ten}: nhập số nguyên từ 0 đến ${max}.`);
    so[k] = n;
    if (k in doi) patch[k] = n;
  }
  if (so.tu_dong + so.chien_dich > so.ngan_sach) {
    return sai('Phần tự động cộng phần chiến dịch không được lớn hơn ngân sách tháng.');
  }
  if (doi.vuot_gap !== undefined) patch.vuot_gap = v.vuot_gap;
  if (doi.vong_gui !== undefined) patch.vong_gui = v.vong_gui;
  if (doi.gio_tu !== undefined) patch.gio_tu = v.gio_tu;
  if (doi.gio_den !== undefined) patch.gio_den = v.gio_den;
  if (doi.loai_mau) {
    const ds = [];
    for (const x of v.loai_mau) {
      const toi_da = soHopLe(x.toi_da || '0', 1000);
      if (toi_da === null) return sai('Số tối đa mỗi loại tin: từ 0 đến 1000.');
      ds.push({ loai: x.loai, mau: x.mau, toi_da });
    }
    patch.loai_mau = ds;
  }
  return { patch, loi: null };
}

/** Những thay đổi làm bắt đầu tốn tiền: hỏi lại trước khi lưu. */
export function lyDoXacNhanZns(
  v: NhapZns,
  goc: NhapZns,
  c: Pick<S['ZnsSettings'], 'loai_mau'>,
): string[] {
  const ra: string[] = [];
  if (v.vong_gui && !goc.vong_gui) {
    ra.push('Bật vòng gửi: chiến dịch đã duyệt sẽ bắt đầu gửi tin ZNS có phí tới khách.');
  }
  const ganMoi = v.loai_mau.filter(
    (x) => x.mau && x.mau !== goc.loai_mau.find((y) => y.loai === x.loai)?.mau,
  );
  if (ganMoi.length) {
    const ten = ganMoi.map((x) => c.loai_mau.find((y) => y.loai === x.loai)?.ten ?? x.loai);
    ra.push(
      `Gán mẫu cho ${ten.join(', ')}: tin tự động loại này có thể gửi qua ZNS có phí, ` +
        `nhiều nhất ${dong(Number(v.tu_dong) || 0)} mỗi tháng.`,
    );
  }
  return ra;
}
