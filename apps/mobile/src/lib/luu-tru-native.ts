/**
 * Kho file trong thư mục tài liệu của app, nội dung được mã hóa (`ma-hoa.ts`) bằng khóa ngẫu nhiên giữ trong SecureStore.
 * Chỉ file này import `expo-file-system`, `expo-crypto`, `expo-secure-store` cho kho file.
 */
import { getRandomBytes } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import type { KhoHangDoi } from './hang-doi';
import { DO_DAI_KHOA, khoMaHoa, taoMaHoa } from './ma-hoa';

const KHOA_FILE = 'dnl.khoa_file';
const TUY_CHON_KHOA = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const tuHex = (s: string) =>
  new Uint8Array((s.match(/../g) ?? []).map((x) => Number.parseInt(x, 16)));

let khoaDangCo: Promise<Uint8Array> | null = null;

/** Khóa 32 byte: đọc từ SecureStore, chưa có thì sinh và lưu. Lỗi lưu thì ném (ghi file sẽ báo không lưu được). */
function layKhoa(): Promise<Uint8Array> {
  khoaDangCo ??= (async () => {
    const cu = await SecureStore.getItemAsync(KHOA_FILE, TUY_CHON_KHOA);
    if (cu && /^[0-9a-f]{64}$/.test(cu)) return tuHex(cu);
    const moi = getRandomBytes(DO_DAI_KHOA);
    await SecureStore.setItemAsync(KHOA_FILE, hex(moi), TUY_CHON_KHOA);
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
