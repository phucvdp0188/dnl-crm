import { describe, expect, it } from 'vitest';
import { API_MAC_DINH, diaChiApi } from './ung-dung';

describe('diaChiApi', () => {
  it('mặc định là địa chỉ máy chủ dev nhìn từ Android emulator', () => {
    expect(diaChiApi({})).toBe(API_MAC_DINH);
    expect(diaChiApi({ EXPO_PUBLIC_API_URL: '  ' })).toBe(API_MAC_DINH);
  });
  it('bỏ dấu / ở cuối', () => {
    expect(diaChiApi({ EXPO_PUBLIC_API_URL: 'https://crm.example.test//' })).toBe(
      'https://crm.example.test',
    );
  });
});
