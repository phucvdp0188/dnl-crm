import type { Trang } from './hooks';
import { homNay } from './dinh-dang';
import { KIEU_XLSX, type O, type TrangTinh } from './xlsx';

/** Trần số dòng mỗi lần xuất; chạm trần thì báo lỗi, không xuất cụt âm thầm. */
export const TOI_DA_DONG_XUAT = 5000;

export class XuatQuaLon extends Error {
  constructor() {
    super(
      `Có hơn ${TOI_DA_DONG_XUAT.toLocaleString('vi-VN')} dòng, quá nhiều để xuất một lần. Thu hẹp bộ lọc rồi xuất lại.`,
    );
  }
}

/**
 * Lấy mọi trang của một danh sách bằng cùng lệnh gọi (cùng bộ lọc, cùng quyền) mà màn hình dùng;
 * máy chủ đã lọc phạm vi khách và ẩn cột. Không dùng `rows` đang hiện vì có thể mới tải một vài trang.
 */
export async function layHetTrang<T>(
  tai: (cursor?: string) => Promise<Trang<T>>,
  toiDa = TOI_DA_DONG_XUAT,
): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | undefined;
  const daGap = new Set<string>();
  do {
    const t = await tai(cursor);
    rows.push(...t.rows);
    if (rows.length > toiDa) throw new XuatQuaLon();
    cursor = t.next_cursor ?? undefined;
    // Con trỏ lặp là lỗi máy chủ: dừng thay vì gọi mãi.
    if (cursor && daGap.has(cursor)) throw new Error('Danh sách phân trang bị lặp, thử lại sau.');
    if (cursor) daGap.add(cursor);
  } while (cursor);
  return rows;
}

/** `Tên màn` + ngày hôm nay; không đưa tên khách, tên người hay bộ lọc vào tên file. */
export const tenTepXuat = (man: string) => `${man}-${homNay()}.xlsx`;

export function taiXuong(du_lieu: Uint8Array, tenTep: string): void {
  const url = URL.createObjectURL(new Blob([du_lieu as BlobPart], { type: KIEU_XLSX }));
  const a = document.createElement('a');
  a.href = url;
  a.download = tenTep;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Bảng phẳng: dòng tiêu đề đậm (cố định khi cuộn), các dòng dữ liệu, rồi dòng tổng nếu có. */
export function bangPhang(ten: string, cot: string[], dong: O[][], tong?: O[]): TrangTinh {
  return {
    ten,
    hang: [cot.map((v) => ({ v, dam: true })), ...dong, ...(tong ? [tong] : [])],
    coDinhHang: 1,
  };
}
