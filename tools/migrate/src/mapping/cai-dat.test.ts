import { describe, expect, it } from 'vitest';
import { duoc_chuyen } from './cai-dat.js';

describe('cài đặt ZNS được chuyển', () => {
  it('bốn ô tiền không chuyển: ngân sách đặt tay trên hệ mới', () => {
    for (const ten of ['ZNS_NganSach', 'ZNS_TuDong', 'ZNS_ChienDich', 'ZNS_TranNgay']) {
      expect(duoc_chuyen(ten), ten).toBe(false);
    }
  });

  it('quy tắc gửi vẫn chuyển', () => {
    for (const ten of ['ZNS_GioTu', 'ZNS_GioDen', 'ZNS_ToiDaKH', 'ZNS_LoaiMau']) {
      expect(duoc_chuyen(ten), ten).toBe(true);
    }
  });
});
