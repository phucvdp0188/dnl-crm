import { bangThanhBanGhi, docCsv, taoCsv } from './csv';
import type { KetQuaDong } from './quy-tac';

export const TOI_DA_DONG_NHAP = 500;
export const TOI_DA_BYTE_NHAP = 1_000_000;

export interface DongNhap<B> {
  /** Số dòng trong file (dòng tiêu đề là 1). */
  so: number;
  ket: KetQuaDong<B>;
}

export type PhanTich<B> = { loi: string } | { loi: null; dong: DongNhap<B>[]; maKhach: string[] };

/** Đọc cả file: kiểm cột bắt buộc, cỡ file, số dòng; mỗi dòng kèm danh sách lỗi riêng. */
export function phanTichFile<B>(
  van: string,
  batBuoc: string[],
  doc: (r: Record<string, string>) => KetQuaDong<B>,
): PhanTich<B> {
  const { cot, dong } = bangThanhBanGhi(docCsv(van));
  if (!cot.length) return { loi: 'File trống.' };
  const thieu = batBuoc.filter((c) => !cot.includes(c));
  if (thieu.length)
    return { loi: `File thiếu cột: ${thieu.join(', ')}. Tải file mẫu để lấy đúng tiêu đề.` };
  if (!dong.length) return { loi: 'File chỉ có dòng tiêu đề, chưa có dữ liệu.' };
  if (dong.length > TOI_DA_DONG_NHAP)
    return {
      loi: `File có ${dong.length} dòng, tối đa ${TOI_DA_DONG_NHAP} dòng mỗi lần. Hãy chia nhỏ file.`,
    };
  const ds = dong.map((r, i) => ({ so: i + 2, ket: doc(r) }));
  return {
    loi: null,
    dong: ds,
    maKhach: [...new Set(ds.map((d) => d.ket.ma_khach).filter(Boolean))],
  };
}

export type KetQuaGui = 'ok' | 'trung' | 'loi';

/** 409 `ho_so_da_co` là dòng trùng (khách, loại, kỳ đã có), không phải lỗi hệ thống. */
export const phanLoaiLoi = (e: { status?: number; code?: string }): KetQuaGui =>
  e.status === 409 && e.code === 'ho_so_da_co' ? 'trung' : 'loi';

/** File CSV tóm tắt các dòng không nhập được, để người dùng sửa rồi nhập lại. */
export function csvDongLoi(rows: { so: number; ma_khach: string; ly_do: string }[]): string {
  return taoCsv([
    ['dong', 'ma_khach', 'ly_do'],
    ...rows.map((r) => [String(r.so), r.ma_khach, r.ly_do]),
  ]);
}
