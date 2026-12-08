/** Nối phiên, kho SecureStore và client sinh từ OpenAPI. Chỉ file này import module native. */
import { createApiClient } from '@dnl/contracts';
import * as SecureStore from 'expo-secure-store';
import { KHOA_REFRESH, type KhoToken } from './kho-token';
import { khoFile } from './luu-tru-native';
import { taoPhien, type KhoMe, type Me } from './phien';
import { diaChiApi } from './ung-dung';

// Expo chỉ thay giá trị khi viết đủ `process.env.EXPO_PUBLIC_*`.
export const API_URL = diaChiApi({ EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL });

const kho: KhoToken = {
  doc: () => SecureStore.getItemAsync(KHOA_REFRESH),
  ghi: (t) => SecureStore.setItemAsync(KHOA_REFRESH, t),
  xoa: () => SecureStore.deleteItemAsync(KHOA_REFRESH),
};

const fileMe = khoFile('dnl-me.json');
const khoMe: KhoMe = {
  doc: async () => {
    try {
      const s = await fileMe.doc();
      return s ? (JSON.parse(s) as Me) : null;
    } catch {
      return null;
    }
  },
  ghi: (me) => fileMe.ghi(JSON.stringify(me)),
  xoa: () => fileMe.ghi(''),
};

export const phien = taoPhien({ api: API_URL, kho, khoMe });

export const api = createApiClient({ baseUrl: API_URL, fetch: phien.fetch });
