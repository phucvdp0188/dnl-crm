/** Hiển thị trước các thay đổi còn trong hàng đợi (chưa lên máy chủ) và tóm tắt chúng bằng tiếng Việt. */
import { doiTuong, type KetQuaDau, type Muc, type ThaoTac } from './hang-doi';
import { nhan } from './dinh-dang';

interface MucChecklist {
  id: string;
  xong: boolean;
}

/** Việc đã áp các thay đổi đang chờ (tick, trạng thái), theo thứ tự xếp hàng. Không sửa bản gốc. */
export function apDungViec<
  C extends MucChecklist,
  T extends { id: string; trang_thai: string | null; checklist: C[] },
>(viec: T, muc: readonly Muc[]): T {
  let checklist = viec.checklist;
  let trang_thai = viec.trang_thai;
  for (const m of muc) {
    const t = m.thao_tac;
    if (t.loai === 'tick_checklist' && t.id === viec.id) {
      checklist = checklist.map((x) => (x.id === t.item_id ? { ...x, xong: t.xong } : x));
    } else if (t.loai === 'doi_trang_thai_viec' && t.id === viec.id) {
      trang_thai = t.trang_thai;
    }
  }
  return { ...viec, checklist, trang_thai };
}

/** Các id thông báo đã đánh dấu đọc nhưng chưa lên máy chủ, hoặc 'tat_ca'. */
export function daDocCho(muc: readonly Muc[]): { tat_ca: boolean; ids: ReadonlySet<string> } {
  const ids = new Set<string>();
  let tat_ca = false;
  for (const m of muc) {
    if (m.thao_tac.loai === 'doc_thong_bao') ids.add(m.thao_tac.id);
    if (m.thao_tac.loai === 'doc_tat_ca') tat_ca = true;
  }
  return { tat_ca, ids };
}

/** Mục chờ của một việc hoặc một cơ hội. */
export function mucCuaDoiTuong(muc: readonly Muc[], dt: string): Muc[] {
  return muc.filter((m) => doiTuong(m.thao_tac) === dt);
}

const HINH_THUC: Record<string, string> = {
  goi_dien: 'Gọi điện',
  zalo: 'Zalo',
  gap_truc_tiep: 'Gặp trực tiếp',
  email: 'Email',
  ghi_chu: 'Ghi chú',
};

export const DANH_SACH_HINH_THUC = Object.entries(HINH_THUC).map(([ma, ten]) => ({ ma, ten }));

/** Câu mô tả một thao tác, cho dải chờ đồng bộ và màn xử lý lỗi. */
export function moTaThaoTac(t: ThaoTac): string {
  switch (t.loai) {
    case 'doc_thong_bao':
      return 'Đánh dấu đã đọc một thông báo';
    case 'doc_tat_ca':
      return 'Đánh dấu đã đọc tất cả thông báo';
    case 'doi_trang_thai_viec':
      return `Đổi trạng thái việc sang "${nhan('TT_CV', t.trang_thai)}"`;
    case 'tick_checklist':
      return `${t.xong ? 'Tick' : 'Bỏ tick'} một đầu mục checklist`;
    case 'ghi_hoat_dong':
      return `Ghi hoạt động "${HINH_THUC[t.hinh_thuc] ?? t.hinh_thuc}": ${t.noi_dung.slice(0, 60)}`;
    case 'doi_giai_doan':
      return `Đổi giai đoạn cơ hội sang "${nhan('GD_CH', t.giai_doan)}"`;
  }
}

/** Dòng tóm tắt cho dải ở đầu màn hình; null khi không có gì. */
export function tomTatChoDongBo(muc: readonly Muc[]): string | null {
  const cho = muc.filter((m) => m.trang_thai === 'cho').length;
  const can_xem = muc.length - cho;
  if (muc.length === 0) return null;
  const phan: string[] = [];
  if (cho > 0) phan.push(`${cho} thay đổi chờ đồng bộ`);
  if (can_xem > 0) phan.push(`${can_xem} cần xem lại`);
  return phan.join(' · ');
}

/** Câu báo sau lần gửi đầu; null khi đã xong (không cần báo). */
export function thongDiepKetQua(kq: KetQuaDau): { chu: string; loi: boolean } | null {
  switch (kq.kq) {
    case 'xong':
      return null;
    case 'cho':
      return {
        chu: 'Chưa gửi được (mất mạng?). Đã lưu trên máy, sẽ tự gửi khi có mạng.',
        loi: false,
      };
    case 'loi':
      return {
        chu: kq.xung_dot
          ? `${kq.thong_diep} Dữ liệu đã được tải lại, hãy kiểm tra rồi thao tác lại.`
          : kq.thong_diep,
        loi: true,
      };
    case 'khong_luu':
      return { chu: kq.thong_diep, loi: true };
  }
}
