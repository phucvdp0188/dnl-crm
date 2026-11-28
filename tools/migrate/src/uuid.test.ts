import { describe, expect, it } from 'vitest';
import { id_cua_con, id_cua_ma, uuidv5 } from './uuid.js';

describe('uuidv5', () => {
  it('khớp vector chuẩn (namespace DNS, "www.example.com")', () => {
    expect(uuidv5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe(
      '2ed6657d-e927-568b-95e1-2665a8aea6a2',
    );
  });

  it('tất định và khác nhau theo bảng', () => {
    expect(id_cua_ma('crm.khach_hang', 'KH0001')).toBe(id_cua_ma('crm.khach_hang', 'KH0001'));
    expect(id_cua_ma('crm.khach_hang', 'KH0001')).not.toBe(id_cua_ma('crm.lien_he', 'KH0001'));
    expect(id_cua_con('ops.cong_viec_checklist', 'CV000001', 1)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
