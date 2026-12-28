/**
 * Quy tắc file tải lên (ADR-003). Danh sách đuôi và cỡ tối đa theo `AppHoso.html:ACCEPT`, `MAXB` của hệ cũ;
 * ảnh liệt kê rõ thay cho `image/*` để không nhận `svg`.
 */
import { LoiNghiepVu } from './loi.js';

export const LOAI_TEP = [
  'chung_tu',
  'bao_cao',
  'hop_dong',
  'cong_viec',
  'du_an',
  'goi_hddt',
  'no_bao_hiem',
  'thu_chi',
  'de_xuat',
  'ban_giao_nv',
  'ban_giao_kh',
] as const;
export type LoaiTep = (typeof LOAI_TEP)[number];

export const KICH_THUOC_TEP_TOI_DA = 20 * 1024 * 1024;
const TEN_TEP_TOI_DA = 200;

const OFFICE = 'application/vnd.openxmlformats-officedocument';

/** Đuôi file được nhận → Content-Type do máy chủ đặt (không tin loại client khai). */
export const DUOI_TEP: Readonly<Record<string, string>> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: `${OFFICE}.wordprocessingml.document`,
  xls: 'application/vnd.ms-excel',
  xlsx: `${OFFICE}.spreadsheetml.sheet`,
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: `${OFFICE}.presentationml.presentation`,
  csv: 'text/csv',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
};

/** Trình duyệt mở được an toàn ngay; còn lại luôn tải về. */
const XEM_TRUC_TIEP = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif']);

export interface TepHopLe {
  ten_file: string;
  duoi: string;
  content_type: string;
  /** Header lưu cùng object, quyết định mở trên trình duyệt hay tải về. */
  content_disposition: string;
}

/** Bỏ đường dẫn và ký tự điều khiển (gồm ký tự đảo chiều chữ dùng để giả đuôi file). */
function lam_sach_ten(ten: string): string {
  const cuoi = ten.split(/[\\/]/).pop() ?? '';
  return cuoi.replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, '').trim();
}

function content_disposition(ten: string, duoi: string): string {
  const kieu = XEM_TRUC_TIEP.has(duoi) ? 'inline' : 'attachment';
  const ascii = ten.replace(/[^\x20-\x7e]|["\\%;]/g, '_');
  const utf8 = encodeURIComponent(ten).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${kieu}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

export function kiem_tep(input: { ten_file: string; kich_thuoc: number }): TepHopLe {
  const ten = lam_sach_ten(input.ten_file);
  if (!ten || [...ten].length > TEN_TEP_TOI_DA) {
    throw new LoiNghiepVu('ten_tep', `Tên file phải có từ 1 đến ${TEN_TEP_TOI_DA} ký tự.`);
  }
  const cham = ten.lastIndexOf('.');
  const duoi = cham > 0 ? ten.slice(cham + 1).toLowerCase() : '';
  const content_type = Object.hasOwn(DUOI_TEP, duoi) ? DUOI_TEP[duoi] : undefined;
  if (!content_type) {
    throw new LoiNghiepVu(
      'loai_tep',
      `Không nhận loại file này. Chỉ nhận: ${Object.keys(DUOI_TEP).join(', ')}.`,
    );
  }
  if (!Number.isInteger(input.kich_thuoc) || input.kich_thuoc < 1) {
    throw new LoiNghiepVu('kich_thuoc_tep', 'File rỗng hoặc kích thước không hợp lệ.');
  }
  if (input.kich_thuoc > KICH_THUOC_TEP_TOI_DA) {
    throw new LoiNghiepVu(
      'kich_thuoc_tep',
      `File tối đa ${KICH_THUOC_TEP_TOI_DA / 1024 / 1024} MB.`,
    );
  }
  return {
    ten_file: ten,
    duoi,
    content_type,
    content_disposition: content_disposition(ten, duoi),
  };
}

/** Giá trị đặt vào các trường link sẵn có để trỏ tới file đã tải lên. */
const TIEN_TO_TEP = 'tep:';
export const THAM_CHIEU_TEP = /^tep:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const tham_chieu_tep = (id: string): string => `${TIEN_TO_TEP}${id}`;

/**
 * Id file trong các giá trị trường link (mỗi giá trị có thể nhiều dòng). Dòng link thường bỏ qua;
 * dòng bắt đầu `tep:` mà sai dạng thì báo lỗi.
 */
export function id_tep_trong(gia_tri: readonly (string | null | undefined)[]): string[] {
  const ids = new Set<string>();
  for (const dong of gia_tri.flatMap((v) => v?.split('\n') ?? [])) {
    const d = dong.trim();
    if (!d.toLowerCase().startsWith(TIEN_TO_TEP)) continue;
    if (!THAM_CHIEU_TEP.test(d)) {
      throw new LoiNghiepVu('tep_khong_hop_le', 'Tham chiếu file không hợp lệ.');
    }
    ids.add(d.slice(TIEN_TO_TEP.length));
  }
  return [...ids];
}
