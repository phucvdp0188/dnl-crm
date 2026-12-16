/**
 * AES-256-GCM cho bí mật tích hợp (ADR-010 mục 4.2, R5). IV ngẫu nhiên 12 byte mỗi lần mã hóa; AAD là tên dòng,
 * nên không dán được bản mã của dòng này sang dòng khác. Khóa không bao giờ vào log.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const IV = 12;
const TAG = 16;

export interface Khoa {
  /** 32 byte. */
  key: Buffer;
  /** Dấu vân tay ngắn để biết dòng mã hóa bằng khóa nào; không suy ra được khóa. */
  phienBan: string;
}

export function khoaTuBase64(b64: string): Khoa {
  const key = Buffer.from(b64, 'base64');
  if (key.length !== 32) throw new Error('Khóa tích hợp phải dài 32 byte');
  const phienBan = createHash('sha256').update('dnl-khoa-v1').update(key).digest('hex').slice(0, 8);
  return { key, phienBan };
}

export function maHoa(khoa: Khoa, ten: string, ro: string): Buffer {
  const iv = randomBytes(IV);
  const c = createCipheriv('aes-256-gcm', khoa.key, iv);
  c.setAAD(Buffer.from(ten, 'utf8'));
  const ban = Buffer.concat([c.update(ro, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ban]);
}

/** Ném `Error('giai_ma_loi')` (không kèm dữ liệu) khi sai khóa, sai tên hoặc bản mã bị sửa. */
export function giaiMa(khoa: Khoa, ten: string, mat: Buffer): string {
  if (mat.length < IV + TAG) throw new Error('giai_ma_loi');
  try {
    const d = createDecipheriv('aes-256-gcm', khoa.key, mat.subarray(0, IV));
    d.setAAD(Buffer.from(ten, 'utf8'));
    d.setAuthTag(mat.subarray(IV, IV + TAG));
    return Buffer.concat([d.update(mat.subarray(IV + TAG)), d.final()]).toString('utf8');
  } catch {
    throw new Error('giai_ma_loi');
  }
}
