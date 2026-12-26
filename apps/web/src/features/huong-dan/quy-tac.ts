/** Quy tắc thuần của màn Hướng dẫn: tách cú pháp nội dung và chọn bài cho nút `?`. */

export type Manh = { kieu: 'thuong' | 'dam' | 'nut'; chu: string };

export type Khoi =
  { loai: 'doan' | 'tieu_de'; manh: Manh[] } | { loai: 'gach' | 'buoc'; dong: Manh[][] };

/** `**đậm**` và `` `nút` ``; dấu mở không có dấu đóng giữ nguyên là chữ. */
export function tachDong(s: string): Manh[] {
  return s
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((p): Manh => {
      if (p.length > 4 && p.startsWith('**') && p.endsWith('**')) {
        return { kieu: 'dam', chu: p.slice(2, -2) };
      }
      if (p.length > 2 && p.startsWith('`') && p.endsWith('`')) {
        return { kieu: 'nut', chu: p.slice(1, -1) };
      }
      return { kieu: 'thuong', chu: p };
    });
}

/** Cú pháp ghi ở `@dnl/domain` `huong-dan.ts`. Không phải HTML: mọi thứ khác là chữ thường. */
export function tachNoiDung(noiDung: string): Khoi[] {
  const khoi: Khoi[] = [];
  // Dòng trống ngắt danh sách.
  let dong_truoc_trong = false;
  for (const tho of noiDung.split('\n')) {
    const dong = tho.trim();
    if (!dong) {
      dong_truoc_trong = true;
      continue;
    }
    const ds = /^(?:(-)|\d+\.)\s+(.*)$/.exec(dong);
    if (ds) {
      const loai = ds[1] ? 'gach' : 'buoc';
      const cuoi = khoi.at(-1);
      if (cuoi && cuoi.loai === loai && !dong_truoc_trong && 'dong' in cuoi) {
        cuoi.dong.push(tachDong(ds[2]!));
      } else {
        khoi.push({ loai, dong: [tachDong(ds[2]!)] });
      }
    } else if (dong.startsWith('## ')) {
      khoi.push({ loai: 'tieu_de', manh: tachDong(dong.slice(3)) });
    } else {
      khoi.push({ loai: 'doan', manh: tachDong(dong) });
    }
    dong_truoc_trong = false;
  }
  return khoi;
}

/** Trang chi tiết có bài riêng (mã số ít). */
const BAI_CHI_TIET: Record<string, string> = {
  customers: 'customer',
  projects: 'project',
  orders: 'order',
};

/**
 * Các mã bài có thể của một đường dẫn, ưu tiên trước: bài trang chi tiết, bài theo đoạn đầu, rồi bài của mục
 * menu đại diện cho nhóm trang (`nhom`: href đại diện → các trang trong nhóm).
 */
export function maBaiCuaTrang(
  duong: string,
  nhom: Readonly<Record<string, readonly string[]>>,
): string[] {
  const [dau, sau] = duong.split('/').filter(Boolean);
  if (!dau) return ['dashboard'];
  const ma: string[] = [];
  if (sau && BAI_CHI_TIET[dau]) ma.push(BAI_CHI_TIET[dau]);
  ma.push(dau);
  for (const [dai_dien, trang] of Object.entries(nhom)) {
    if (trang.includes(`/${dau}`)) ma.push(dai_dien.slice(1));
  }
  return [...new Set(ma)];
}
