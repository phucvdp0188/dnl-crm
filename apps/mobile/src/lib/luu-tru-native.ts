/** Kho file trong thư mục tài liệu của app. Chỉ file này import `expo-file-system`. */
import { File, Paths } from 'expo-file-system';
import type { KhoHangDoi } from './hang-doi';

export function khoFile(ten: string): KhoHangDoi {
  const f = new File(Paths.document, ten);
  return {
    doc: async () => (f.exists ? await f.text() : null),
    ghi: async (s) => {
      if (!f.exists) f.create();
      f.write(s);
    },
  };
}
