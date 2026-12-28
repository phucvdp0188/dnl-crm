import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ENUM_NGHIEP_VU,
  NHAN_BO_SUNG,
  ma_enum,
  ma_khong_dau,
  nhan_enum,
  type TenEnum,
} from './enum-nghiep-vu.js';

// Danh sách nhãn của Config.js:E đã ghi trong schema-legacy.md (sinh từ mã cũ, không có dữ liệu khách).
const SCHEMA = readFileSync(
  fileURLToPath(new URL('../../../docs/schema-legacy.md', import.meta.url)),
  'utf8',
);

function nhan_trong_tai_lieu(ten: string): string[] | undefined {
  const m = SCHEMA.match(new RegExp('^- `E\\.' + ten + '`: (.*)$', 'm'));
  return m?.[1]?.split(' · ').map((s) => s.trim());
}

const TEN_KHAI_BAO_TAI_CHO = new Set<TenEnum>([
  'KY_KET_XUAT',
  'KY_KIEM_KE',
  'HAN_NOP_BH',
  'MAU_VB_BAO_GIA',
  'CAM_KET_HOAN',
  'MAU_VB_HOP_DONG',
  'BEN_THANH_TOAN',
  'CACH_THANH_TOAN',
  // S7-CN: khai báo tại chỗ trong `Billing.js`/`Finance.js`, hoặc mới ở hệ mới (ADR-007).
  'NGUON_CN',
  'LOAI_GIAM_TRU',
  'KENH_DC',
  'LOAI_NHAC_NO',
  'KENH_NHAC',
  'CAP_DUYET_GH',
  'TT_GH',
  'TT_RR',
  // S7-M2: mới ở hệ mới (ADR-008).
  'HANH_DONG_BC',
  'LOAI_KHOAN_NO',
  'HANH_DONG_KHOA_SO',
  // S55: văn bản sinh từ mẫu, mới ở hệ mới.
  'TT_VB',
  // Menu 14: hai danh sách khai báo tại chỗ trong `Manage.js:ks_*`.
  'LOAI_KS',
  'KENH_KS',
  // 3.16.30 đổi danh sách, schema-legacy.md còn là 3.16.26: ghim ở khối `TT_GTD` cuối file.
  'TT_GTD',
  // Menu 07: mã và danh sách của `ZaloZNS.js` (3.16.30), không nằm trong `Config.js:E`.
  'TT_ZNS_CD',
  'LICH_ZNS',
  'NGUON_ZNS',
  'TT_ZNS_GUI',
  'TAG_ZNS',
]);

describe('ENUM_NGHIEP_VU', () => {
  const ten_tu_e = (Object.keys(ENUM_NGHIEP_VU) as TenEnum[]).filter(
    (t) => !TEN_KHAI_BAO_TAI_CHO.has(t),
  );

  it.each(ten_tu_e)('%s khớp nhãn Config.js:E trong schema-legacy.md', (ten) => {
    const tai_lieu = nhan_trong_tai_lieu(ten);
    expect(tai_lieu, `không thấy E.${ten}`).toBeDefined();
    const khong_rong = (tai_lieu ?? []).filter((n) => n !== '');
    const bo_sung: readonly string[] =
      (NHAN_BO_SUNG as Record<string, readonly string[]>)[ten] ?? [];
    expect(Object.values(ENUM_NGHIEP_VU[ten].nhan_cua_ma)).toEqual([...khong_rong, ...bo_sung]);
  });

  it('mọi mã là snake_case và ổn định', () => {
    for (const e of Object.values(ENUM_NGHIEP_VU)) {
      for (const m of e.ma) expect(m).toMatch(/^[a-z][a-z0-9_]*$/);
    }
    expect(ENUM_NGHIEP_VU.GD_CH.ma).toEqual([
      'moi',
      'tu_van',
      'bao_gia',
      'dam_phan',
      'thang',
      'thua',
    ]);
    expect(ENUM_NGHIEP_VU.VAT.ma).toEqual(['vat_0', 'vat_5', 'vat_8', 'vat_10', 'kct', 'kkknt']);
    expect(ENUM_NGHIEP_VU.TT_KH.ma_cua_nhan['Đang hợp tác']).toBe('dang_hop_tac');
    expect(ENUM_NGHIEP_VU.LOAI_HD.ma_cua_nhan['Dịch vụ pháp lý - ĐKKD']).toBe(
      'dich_vu_phap_ly_dkkd',
    );
  });

  it('ma_enum: rỗng → null, nhãn lạ → undefined, chấp nhận chuỗi NFD', () => {
    expect(ma_enum('TT_DON', '')).toBeNull();
    expect(ma_enum('TT_DON', '  ')).toBeNull();
    expect(ma_enum('TT_DON', 'Không có')).toBeUndefined();
    expect(ma_enum('TT_DON', 'Hủy'.normalize('NFD'))).toBe('huy');
    expect(nhan_enum('TT_DON', 'huy')).toBe('Hủy');
  });

  it('ma_khong_dau', () => {
    expect(ma_khong_dau('Đối soát cuối tháng')).toBe('doi_soat_cuoi_thang');
    expect(ma_khong_dau('Giới thiệu – NCC thu trực tiếp')).toBe('gioi_thieu_ncc_thu_truc_tiep');
  });
});

describe('TT_GTD (Config.js:E.TT_GTD, 3.16.30)', () => {
  it('đủ 10 trạng thái theo đúng thứ tự hệ cũ', () => {
    expect(ENUM_NGHIEP_VU.TT_GTD.ma).toEqual([
      'da_gui',
      'doi_tac_da_nhan',
      'can_bo_sung_ho_so',
      'doi_tac_da_lien_he_khach',
      'da_gui_bao_gia',
      'khach_dong_y_dung',
      'da_ban_giao',
      'vuong_mac',
      'khach_khong_dung',
      'khong_nhan_duoc',
    ]);
    expect(Object.values(ENUM_NGHIEP_VU.TT_GTD.nhan_cua_ma)).toEqual([
      'Đã gửi',
      'Đối tác đã nhận',
      'Cần bổ sung hồ sơ',
      'Đối tác đã liên hệ khách',
      'Đã gửi báo giá',
      'Khách đồng ý dùng',
      'Đã bàn giao',
      'Vướng mắc',
      'Khách không dùng',
      'Không nhận được',
    ]);
  });
});
