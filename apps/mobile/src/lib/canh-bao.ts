/**
 * Thông báo cho người dùng về việc dữ liệu chưa gửi trên máy bị bỏ ngoài ý muốn (hết phiên, mất khóa mã hóa).
 * Chỉ ở bộ nhớ: sự kiện xảy ra khi app đang mở, nên người dùng thấy ngay ở màn đăng nhập hoặc sau khi đăng nhập lại.
 */
export function taoCanhBao() {
  let ds: readonly string[] = [];
  const nguoiNghe = new Set<() => void>();
  const dat = (moi: readonly string[]) => {
    ds = moi;
    for (const f of nguoiNghe) f();
  };
  return {
    them(chu: string) {
      if (!ds.includes(chu)) dat([...ds, chu]);
    },
    boTatCa() {
      if (ds.length > 0) dat([]);
    },
    doc: () => ds,
    theoDoi(f: () => void) {
      nguoiNghe.add(f);
      return () => {
        nguoiNghe.delete(f);
      };
    },
  };
}

export const cauMatHetPhien = (n: number) =>
  `${n} thay đổi chưa gửi đã bị xóa khỏi máy vì phiên đăng nhập hết hạn. Hãy kiểm tra lại dữ liệu và làm lại nếu cần.`;

export const CAU_MAT_KHOA =
  'Không đọc được dữ liệu đã lưu trên máy (khóa mã hóa không còn). Các thay đổi chưa gửi trước đó, nếu có, đã mất. Hãy kiểm tra lại dữ liệu.';
