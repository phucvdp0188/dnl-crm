/**
 * VietQR (chuẩn EMVCo / NAPAS 247) cho đề nghị thanh toán (`Qr.js:vqr_payload_`, `vqr_ascii_`, `vqr_make_`).
 * Thuần: chỉ dựng chuỗi nội dung QR. Vẽ ảnh làm ở `apps/api` (cần thư viện QR).
 *
 * Khác hệ cũ có chủ đích: số tài khoản chỉ nhận chữ số (hệ cũ nhận cả chữ cái) vì tài khoản
 * ngân hàng nội địa là số; nội dung chuyển khoản vẫn ≤ 50 ký tự `A-Z 0-9 khoảng trắng`.
 */
import { LoiNghiepVu } from './loi.js';

/** `[BIN, tên ngắn, tên đầy đủ]` – ngân hàng hỗ trợ VietQR (`Qr.js:VQR_BANKS`). */
export const NGAN_HANG_VIETQR: readonly (readonly [string, string, string])[] = [
  ['970436', 'Vietcombank', 'Ngân hàng TMCP Ngoại thương Việt Nam'],
  ['970415', 'VietinBank', 'Ngân hàng TMCP Công thương Việt Nam'],
  ['970418', 'BIDV', 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam'],
  ['970405', 'Agribank', 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam'],
  ['970416', 'ACB', 'Ngân hàng TMCP Á Châu'],
  ['970407', 'Techcombank', 'Ngân hàng TMCP Kỹ thương Việt Nam'],
  ['970422', 'MB', 'Ngân hàng TMCP Quân đội'],
  ['970432', 'VPBank', 'Ngân hàng TMCP Việt Nam Thịnh Vượng'],
  ['970423', 'TPBank', 'Ngân hàng TMCP Tiên Phong'],
  ['970403', 'Sacombank', 'Ngân hàng TMCP Sài Gòn Thương Tín'],
  ['970437', 'HDBank', 'Ngân hàng TMCP Phát triển TP.HCM'],
  ['970441', 'VIB', 'Ngân hàng TMCP Quốc tế Việt Nam'],
  ['970443', 'SHB', 'Ngân hàng TMCP Sài Gòn – Hà Nội'],
  ['970431', 'Eximbank', 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam'],
  ['970426', 'MSB', 'Ngân hàng TMCP Hàng Hải'],
  ['970448', 'OCB', 'Ngân hàng TMCP Phương Đông'],
  ['970440', 'SeABank', 'Ngân hàng TMCP Đông Nam Á'],
  ['970449', 'LPBank', 'Ngân hàng TMCP Lộc Phát Việt Nam'],
  ['970428', 'Nam A Bank', 'Ngân hàng TMCP Nam Á'],
  ['970409', 'BacABank', 'Ngân hàng TMCP Bắc Á'],
  ['970425', 'ABBANK', 'Ngân hàng TMCP An Bình'],
  ['970427', 'VietABank', 'Ngân hàng TMCP Việt Á'],
  ['970412', 'PVcomBank', 'Ngân hàng TMCP Đại chúng Việt Nam'],
  ['970452', 'KienlongBank', 'Ngân hàng TMCP Kiên Long'],
  ['970438', 'BaoVietBank', 'Ngân hàng TMCP Bảo Việt'],
  ['970429', 'SCB', 'Ngân hàng TMCP Sài Gòn'],
  ['970454', 'BVBank', 'Ngân hàng TMCP Bản Việt'],
  ['970419', 'NCB', 'Ngân hàng TMCP Quốc Dân'],
  ['970400', 'Saigonbank', 'Ngân hàng TMCP Sài Gòn Công Thương'],
  ['970406', 'DongA Bank', 'Ngân hàng TMCP Đông Á'],
  ['970430', 'PGBank', 'Ngân hàng TMCP Thịnh vượng và Phát triển'],
  ['970408', 'GPBank', 'Ngân hàng Thương mại TNHH MTV Dầu Khí Toàn Cầu'],
  ['970424', 'Shinhan Bank', 'Ngân hàng TNHH MTV Shinhan Việt Nam'],
  ['970457', 'Woori Bank', 'Ngân hàng TNHH MTV Woori Việt Nam'],
  ['970458', 'UOB', 'Ngân hàng TNHH MTV United Overseas Bank Việt Nam'],
  ['970410', 'Standard Chartered', 'Ngân hàng TNHH MTV Standard Chartered Việt Nam'],
  ['970439', 'Public Bank', 'Ngân hàng TNHH MTV Public Việt Nam'],
  ['970442', 'Hong Leong', 'Ngân hàng TNHH MTV Hong Leong Việt Nam'],
  ['970434', 'Indovina Bank', 'Ngân hàng TNHH Indovina'],
  ['970421', 'VRB', 'Ngân hàng Liên doanh Việt – Nga'],
  ['970446', 'Co-opBank', 'Ngân hàng Hợp tác xã Việt Nam'],
  ['546034', 'CAKE', 'CAKE by VPBank'],
  ['546035', 'Ubank', 'Ubank by VPBank'],
  ['963388', 'Timo', 'Timo by Bản Việt'],
  ['422589', 'CIMB', 'Ngân hàng TNHH MTV CIMB Việt Nam'],
  ['668888', 'KBank', 'Ngân hàng Đại chúng TNHH Kasikornbank'],
];

export function tim_ngan_hang(
  bin: string,
): { bin: string; ten: string; ten_day_du: string } | null {
  const b = NGAN_HANG_VIETQR.find((x) => x[0] === bin);
  return b ? { bin: b[0], ten: b[1], ten_day_du: b[2] } : null;
}

/** `vqr_ascii_`: bỏ dấu, hoa, chỉ giữ `A-Z 0-9` và khoảng trắng (an toàn cho mọi ngân hàng). */
export function noi_dung_ck_ascii(s: unknown, toi_da = 0): string {
  const t = String(s ?? '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return toi_da ? t.slice(0, toi_da).trim() : t;
}

function tlv(id: string, v: string): string {
  return id + String(v.length).padStart(2, '0') + v;
}

/** CRC-16/CCITT-FALSE (đa thức 0x1021, khởi tạo 0xFFFF) của EMVCo. */
export function crc16_emv(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= (s.charCodeAt(i) & 0xff) << 8;
    for (let j = 0; j < 8; j++)
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Nội dung chuyển khoản mặc định: `<MST hoặc mã khách> TT cong no` (`Finance.js:fin_dcHtml_`, `fin_nnMail_`). */
export function noi_dung_ck_mac_dinh(mst_hoac_ma: string): string {
  return noi_dung_ck_ascii(`${mst_hoac_ma} TT cong no`, 50);
}

export interface DauVaoVietQr {
  /** Mã ngân hàng 6 số. */
  readonly bin: string;
  readonly so_tai_khoan: string;
  /** Đồng; 0 hoặc thiếu = QR tĩnh (khách tự nhập số tiền). */
  readonly so_tien: number;
  readonly noi_dung: string;
}

/**
 * `vqr_payload_`: chuỗi nội dung QR. Số tiền > 0 → QR động (`01 = 12`), ngược lại tĩnh (`11`).
 * Nội dung bị rút về ≤ 50 ký tự ASCII như hệ cũ.
 */
export function vietqr_payload(p: DauVaoVietQr): string {
  const bin = p.bin.replace(/\D/g, '');
  const tk = p.so_tai_khoan.replace(/\D/g, '');
  if (!/^\d{6}$/.test(bin)) {
    throw new LoiNghiepVu('ngan_hang_khong_hop_le', 'Mã ngân hàng (BIN) phải gồm 6 chữ số.');
  }
  if (!tk || tk.length > 19) {
    throw new LoiNghiepVu('so_tai_khoan_khong_hop_le', 'Số tài khoản nhận tiền không hợp lệ.');
  }
  const tien = Math.round(Number(p.so_tien) || 0);
  if (tien < 0 || tien > 9_999_999_999_999) {
    throw new LoiNghiepVu('so_tien_khong_hop_le', 'Số tiền QR không hợp lệ.');
  }
  const nd = noi_dung_ck_ascii(p.noi_dung, 50);
  const mai =
    tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', tk)) + tlv('02', 'QRIBFTTA');
  const s =
    tlv('00', '01') +
    tlv('01', tien > 0 ? '12' : '11') +
    tlv('38', mai) +
    tlv('53', '704') +
    (tien > 0 ? tlv('54', String(tien)) : '') +
    tlv('58', 'VN') +
    (nd ? tlv('62', tlv('08', nd)) : '') +
    '6304';
  return s + crc16_emv(s);
}

/** Kiểm CRC của một chuỗi VietQR (dùng trong test và khi nhận chuỗi từ nơi khác). */
export function vietqr_crc_hop_le(payload: string): boolean {
  return payload.length > 4 && crc16_emv(payload.slice(0, -4)) === payload.slice(-4);
}

/** Tách TLV mức một; dùng để test và để đọc lại số tiền, nội dung từ chuỗi đã dựng. */
export function doc_tlv(s: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i + 4 <= s.length) {
    const id = s.slice(i, i + 2);
    const n = Number(s.slice(i + 2, i + 4));
    if (!Number.isInteger(n)) break;
    out.set(id, s.slice(i + 4, i + 4 + n));
    i += 4 + n;
  }
  return out;
}
