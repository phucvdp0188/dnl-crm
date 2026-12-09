/**
 * Kho file trong thư mục tài liệu của app, nội dung được mã hóa (`ma-hoa.ts`) bằng khóa ngẫu nhiên giữ trong SecureStore.
 * Chỉ file này import `expo-file-system`, `expo-crypto`, `expo-secure-store` cho kho file.
 */
import { getRandomBytes } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { CAU_MAT_KHOA } from './canh-bao';
import { canhBao } from './canh-bao-chung';
import type { KhoHangDoi } from './hang-doi';
import { DO_DAI_KHOA, khoMaHoa, taoMaHoa } from './ma-hoa';

const KHOA_FILE = 'dnl.khoa_file';
const TUY_CHON_KHOA = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const tuHex = (s: string) =>
  new Uint8Array((s.match(/../g) ?? []).map((x) => Number.parseInt(x, 16)));

/** Các file mã hóa của app: nếu có file khác rỗng mà không có khóa thì khóa đã mất (sao lưu khôi phục sang máy khác, xóa Keystore). */
const FILE_MA_HOA = ['dnl-hang-doi.json', 'dnl-cache.json', 'dnl-me.json'];
const coFileMaHoa = () =>
  FILE_MA_HOA.some((t) => {
    const f = new File(Paths.document, t);
    return f.exists && f.size > 0;
  });

let khoaDangCo: Promise<Uint8Array> | null = null;

/**
 * Khóa 32 byte từ SecureStore. Quy tắc:
 * - SecureStore ném lỗi (tạm thời không đọc được): ném tiếp, KHÔNG sinh khóa mới (sinh mới sẽ đè khóa thật và biến file thành rác).
 * - Không có khóa nhưng chưa có file mã hóa nào: lần chạy đầu, sinh và lưu.
 * - Không có khóa mà vẫn có file mã hóa: khóa đã mất, dữ liệu cũ không đọc được nữa. Sinh khóa mới để app dùng tiếp
 *   nhưng báo người dùng rõ ràng (`canhBao`), không làm âm thầm.
 * Lỗi lưu khóa mới thì ném (ghi file sẽ báo không lưu được).
 */
function layKhoa(): Promise<Uint8Array> {
  khoaDangCo ??= (async () => {
    const cu = await SecureStore.getItemAsync(KHOA_FILE, TUY_CHON_KHOA);
    if (cu && /^[0-9a-f]{64}$/.test(cu)) return tuHex(cu);
    const moi = getRandomBytes(DO_DAI_KHOA);
    await SecureStore.setItemAsync(KHOA_FILE, hex(moi), TUY_CHON_KHOA);
    if (coFileMaHoa()) canhBao.them(CAU_MAT_KHOA);
    return moi;
  })().catch((e: unknown) => {
    khoaDangCo = null;
    throw e;
  });
  return khoaDangCo;
}

const maHoa = taoMaHoa({ layKhoa, ngauNhien: getRandomBytes });

export function khoFile(ten: string): KhoHangDoi {
  const f = new File(Paths.document, ten);
  return khoMaHoa(
    {
      doc: async () => (f.exists ? await f.text() : null),
      ghi: async (s) => {
        if (!f.exists) f.create();
        f.write(s);
      },
    },
    maHoa,
  );
}
