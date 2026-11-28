import { createHash } from 'node:crypto';

/** Namespace cố định của dnl-crm cho UUID v5 (sinh một lần, không đổi). */
export const NAMESPACE_DNL = '6f1c2a8e-3b7d-4c55-9e0a-2d4b8f61a7c3';

function uuid_thanh_bytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ''), 'hex');
}

/** UUID v5 (RFC 9562, SHA-1). Cùng tên → cùng UUID: nạp lại nhiều lần ra cùng khóa. */
export function uuidv5(ten: string, namespace: string = NAMESPACE_DNL): string {
  const hash = createHash('sha1')
    .update(uuid_thanh_bytes(namespace))
    .update(Buffer.from(ten, 'utf8'))
    .digest();
  const b = hash.subarray(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x50;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Khóa tất định của dòng bảng nghiệp vụ theo mã cũ. */
export const id_cua_ma = (bang: string, code: string) => uuidv5(`${bang}:${code}`);

/** Khóa tất định của dòng bảng con. */
export const id_cua_con = (bang: string, code_cha: string, stt: number) =>
  uuidv5(`${bang}:${code_cha}:${stt}`);
