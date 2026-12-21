/**
 * Mẫu dự án (`CH_MauDuAn`, S53): kiểm cột `sau_buoc` ("2,3": các bước phải xong trước, theo `thu_tu` của
 * cùng loại dự án). Hệ cũ (`Projects.js:da_genTasks_`) bỏ qua tham chiếu đến chính nó và tham chiếu lạ; ở hệ
 * mới khi lưu thì từ chối tham chiếu lạ và vòng phụ thuộc, vì việc sinh ra sẽ chờ nhau mãi.
 */
import { LoiNghiepVu } from './loi.js';

export interface BuocSauBuoc {
  thu_tu: number;
  sau_buoc: string | null;
}

export function tach_sau_buoc(s: string | null | undefined): number[] {
  return (s ?? '')
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map((t) => Number(t));
}

/** `buoc` là bước đang lưu; `khac` là các bước khác cùng loại dự án (đã có trong DB). */
export function kiem_sau_buoc(buoc: BuocSauBuoc, khac: readonly BuocSauBuoc[]): void {
  const ds = tach_sau_buoc(buoc.sau_buoc);
  if (ds.some((n) => !Number.isInteger(n) || n < 1)) {
    throw new LoiNghiepVu(
      'sau_buoc_sai',
      'Cột "sau bước" chỉ gồm số thứ tự bước, cách nhau dấu phẩy.',
    );
  }
  const tat_ca = new Map(khac.filter((k) => k.thu_tu !== buoc.thu_tu).map((k) => [k.thu_tu, k]));
  tat_ca.set(buoc.thu_tu, buoc);
  for (const n of ds) {
    if (n === buoc.thu_tu) continue;
    if (!tat_ca.has(n)) {
      throw new LoiNghiepVu('sau_buoc_sai', `Không có bước số ${n} trong loại dự án này.`);
    }
  }
  // Vòng: đi theo đồ thị "chờ" từ bước đang lưu, nếu quay lại chính nó thì lỗi.
  const dang = new Set<number>();
  const xong = new Set<number>();
  const di = (t: number): boolean => {
    if (dang.has(t)) return true;
    if (xong.has(t)) return false;
    dang.add(t);
    const b = tat_ca.get(t);
    for (const n of tach_sau_buoc(b?.sau_buoc)) {
      if (n !== t && tat_ca.has(n) && di(n)) return true;
    }
    dang.delete(t);
    xong.add(t);
    return false;
  };
  if (di(buoc.thu_tu)) {
    throw new LoiNghiepVu('sau_buoc_vong', 'Các bước đang chờ nhau theo vòng tròn.');
  }
}
