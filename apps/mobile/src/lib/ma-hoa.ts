/**
 * Mã hóa nội dung file lưu ở máy (hàng đợi, cache, hồ sơ): XChaCha20-Poly1305 (`@noble/ciphers`, JS thuần, đã kiểm toán).
 * Khóa 32 byte sinh ngẫu nhiên một lần, giữ trong `expo-secure-store` (Keychain/Keystore, chỉ trên máy này), nên file
 * nằm trong bản sao lưu iCloud/iTunes/Android vẫn không đọc được. Mất khóa (gỡ app, đổi máy) thì file coi như rỗng.
 * Thuần: khóa và nguồn ngẫu nhiên được tiêm vào để test.
 *
 * Định dạng file (base64 của): [1 byte phiên bản = 1][24 byte nonce ngẫu nhiên][ciphertext + 16 byte thẻ xác thực].
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import type { KhoHangDoi } from './hang-doi';

const PHIEN_BAN = 1;
const DO_DAI_NONCE = 24;
export const DO_DAI_KHOA = 32;

const BANG = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function sangBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += BANG[(n >> 18) & 63]! + BANG[(n >> 12) & 63]!;
    s += i + 1 < b.length ? BANG[(n >> 6) & 63]! : '=';
    s += i + 2 < b.length ? BANG[n & 63]! : '=';
  }
  return s;
}

export function tuBase64(s: string): Uint8Array | null {
  if (s.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) return null;
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((s.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const n =
      (BANG.indexOf(s[i]!) << 18) |
      (BANG.indexOf(s[i + 1]!) << 12) |
      ((s[i + 2] === '=' ? 0 : BANG.indexOf(s[i + 2]!)) << 6) |
      (s[i + 3] === '=' ? 0 : BANG.indexOf(s[i + 3]!));
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

export interface TuyChonMaHoa {
  /** Khóa 32 byte; sinh và lưu lần đầu nếu chưa có. */
  layKhoa: () => Promise<Uint8Array>;
  ngauNhien: (n: number) => Uint8Array;
}

export function taoMaHoa(tc: TuyChonMaHoa) {
  return {
    async ma(chu: string): Promise<string> {
      const khoa = await tc.layKhoa();
      const nonce = tc.ngauNhien(DO_DAI_NONCE);
      const ct = xchacha20poly1305(khoa, nonce).encrypt(new TextEncoder().encode(chu));
      const goi = new Uint8Array(1 + DO_DAI_NONCE + ct.length);
      goi[0] = PHIEN_BAN;
      goi.set(nonce, 1);
      goi.set(ct, 1 + DO_DAI_NONCE);
      return sangBase64(goi);
    },
    /**
     * null khi định dạng sai, sai khóa hoặc file bị sửa/hỏng (không giải được).
     * Lỗi LẤY khóa (ví dụ SecureStore tạm thời không đọc được) được ném ra, KHÔNG biến thành null: nếu không,
     * người gọi tưởng kho trống và ghi đè file thật.
     */
    async giai(b64: string): Promise<string | null> {
      const goi = tuBase64(b64);
      if (!goi || goi[0] !== PHIEN_BAN || goi.length < 1 + DO_DAI_NONCE + 16) return null;
      const khoa = await tc.layKhoa();
      try {
        const nonce = goi.subarray(1, 1 + DO_DAI_NONCE);
        const ro = xchacha20poly1305(khoa, nonce).decrypt(goi.subarray(1 + DO_DAI_NONCE));
        return new TextDecoder().decode(ro);
      } catch {
        return null;
      }
    },
  };
}

/** Nội dung có đúng định dạng file mã hóa của app (base64, byte phiên bản = 1, đủ nonce và thẻ xác thực), chưa kiểm khóa. */
export function laFileMaHoa(noi_dung: string): boolean {
  const goi = tuBase64(noi_dung);
  return goi !== null && goi[0] === PHIEN_BAN && goi.length >= 1 + DO_DAI_NONCE + 16;
}

export type MaHoa = ReturnType<typeof taoMaHoa>;

/**
 * Bọc một kho chuỗi: ghi thì mã hóa, đọc thì giải mã. Chuỗi rỗng (cách xóa nội dung) lưu nguyên là rỗng.
 * Nội dung không giải được (sai khóa, file cũ chưa mã hóa, hỏng) đọc ra `null`, như kho trống; riêng lỗi lấy khóa thì ném.
 */
export function khoMaHoa(kho: KhoHangDoi, mh: MaHoa): KhoHangDoi {
  return {
    async doc() {
      const s = await kho.doc();
      if (s === null || s === '') return s;
      return mh.giai(s);
    },
    async ghi(noi_dung) {
      await kho.ghi(noi_dung === '' ? '' : await mh.ma(noi_dung));
    },
  };
}
