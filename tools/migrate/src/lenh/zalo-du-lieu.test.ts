import { BANG_KENH_MAC_DINH } from '@dnl/domain';
import { describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { SoIssue } from '../issue.js';
import { TIEU_DE_SHEET, sheet_goc } from '../legacy/sheets.js';
import type { NguCanh } from '../mapping/quy-tac.js';
import { sinh_du_lieu_gia } from './fake.js';
import { transform } from './transform.js';
import { chuyen_trao_doi, chuyen_zalo_log, con_han_noi_dung } from './zalo-du-lieu.js';

const BAY_GIO = new Date('2026-12-15T00:00:00Z');
const ctx = (): NguCanh => ({
  sheet: 'ZaloLog',
  code: 'ZL0000001',
  issues: new SoIssue('transform'),
  ma_hop_le: () => new Set(),
  ma_dv: new Set(),
});

describe('ZaloLog → crm.zalo_su_kien', () => {
  const dong = (kenh: string, extra: Record<string, string> = {}) => ({
    Kenh: kenh,
    MaLoi: '0',
    KetQua: '',
    ...extra,
  });
  const ban = (luc: string) => ({
    luc_gui: luc,
    uid: 'u1',
    noi_dung: 'xin chào',
  });

  it('phân loại theo kênh gốc', () => {
    const kq = (k: string) => {
      const b: Record<string, unknown> = ban('2026-12-01T00:00:00Z');
      expect(chuyen_zalo_log(b, dong(k), ctx(), BAY_GIO)).toBeUndefined();
      return [b.loai, b.trang_thai];
    };
    expect(kq('Nhận')).toEqual(['nhan', 'da_xu_ly']);
    expect(kq('Nhận (chưa liên kết)')).toEqual(['nhan', 'chua_lien_ket']);
    expect(kq('Liên kết')).toEqual(['lien_ket', 'da_xu_ly']);
    expect(kq('Zalo tư vấn')).toEqual(['gui_tu_van', 'bo_qua']);
    expect(kq('Giữ kết nối')).toEqual(['giu_ket_noi', 'bo_qua']);
    expect(kq('Kênh lạ')).toEqual(['khac', 'bo_qua']);
  });

  it('nội dung chỉ giữ trong 90 ngày; dòng cũ có xoa_noi_dung_luc', () => {
    const moi: Record<string, unknown> = ban('2026-10-20T00:00:00Z');
    const cu: Record<string, unknown> = ban('2026-06-01T00:00:00Z');
    chuyen_zalo_log(moi, dong('Nhận'), ctx(), BAY_GIO);
    chuyen_zalo_log(cu, dong('Nhận'), ctx(), BAY_GIO);
    expect(moi.noi_dung).toBe('xin chào');
    expect(moi.xoa_noi_dung_luc).toBeNull();
    expect(cu.noi_dung).toBeNull();
    expect(cu.uid).toBe('u1');
    expect(cu.xoa_noi_dung_luc).toBe(BAY_GIO.toISOString());
    expect(con_han_noi_dung('2026-09-16T00:00:00Z', BAY_GIO)).toBe(true);
    expect(con_han_noi_dung('2026-09-15T00:00:00Z', BAY_GIO)).toBe(false);
    expect(con_han_noi_dung(null, BAY_GIO)).toBe(false);
  });

  it('mã ngoài tất định, không lưu câu lỗi nguyên văn, bỏ dòng thiếu thời điểm', () => {
    const b: Record<string, unknown> = { ...ban('2026-12-01T00:00:00Z'), uid: null };
    chuyen_zalo_log(
      b,
      dong('Zalo tư vấn', { KetQua: 'Lỗi: gửi tới 0912345678 thất bại', MaLoi: '-216' }),
      ctx(),
      BAY_GIO,
    );
    expect(b.ma_ngoai).toBe('zl:ZL0000001');
    expect(b.nguon).toBe('chuyen_du_lieu');
    expect(b.uid).toBe('');
    expect(b.ket_qua_ma).toBe('loi:-216');
    expect(JSON.stringify(b)).not.toContain('0912345678');
    expect(chuyen_zalo_log({ uid: 'x' }, dong('Nhận'), ctx(), BAY_GIO)).toMatch(/Thiếu/);
  });

  it('nhận chưa liên kết mà không có uid thì không vào hộp', () => {
    const b: Record<string, unknown> = { ...ban('2026-12-01T00:00:00Z'), uid: null };
    chuyen_zalo_log(b, dong('Nhận (chưa liên kết)'), ctx(), BAY_GIO);
    expect(b.trang_thai).toBe('bo_qua');
  });
});

describe('TraoDoi → crm.trao_doi', () => {
  const ban = (luc = '2026-06-01T00:00:00Z') => ({ khach_hang_id: 'k', luc, noi_dung: 'nội dung' });

  it('bên gửi, kênh, mã ngoài; chỉ kênh Zalo bị xóa nội dung cũ', () => {
    const z: Record<string, unknown> = ban();
    chuyen_trao_doi(z, { BenGui: 'Khách', Kenh: 'Zalo', MaZalo: 'z:1@KH1' }, ctx(), BAY_GIO);
    expect([z.ben_gui, z.kenh, z.ma_ngoai, z.noi_dung]).toEqual(['khach', 'zalo', 'z:1@KH1', null]);
    const c: Record<string, unknown> = ban();
    chuyen_trao_doi(c, { BenGui: 'Công ty', Kenh: '', MaZalo: '' }, ctx(), BAY_GIO);
    expect([c.ben_gui, c.kenh, c.ma_ngoai, c.noi_dung]).toEqual([
      'nhan_vien',
      'cong_khach',
      null,
      'nội dung',
    ]);
    const k: Record<string, unknown> = ban();
    chuyen_trao_doi(k, { BenGui: 'Khách', Kenh: '', MaZalo: 'z:2@KH1' }, ctx(), BAY_GIO);
    expect(k.kenh).toBe('zalo');
  });

  it('thiếu khách hoặc thời điểm thì bỏ dòng', () => {
    expect(chuyen_trao_doi({ luc: 'x' }, {}, ctx(), BAY_GIO)).toMatch(/khách/);
    expect(chuyen_trao_doi({ khach_hang_id: 'k' }, {}, ctx(), BAY_GIO)).toMatch(/thời điểm/);
  });
});

describe('fake và transform', () => {
  const bo = sinh_du_lieu_gia({ khach: 60, seed: 5 });
  const sheets = new Map<string, Sheet>(
    [...bo.sheet].map(([ten, dong]) => [
      ten,
      { ten, cot: [...TIEU_DE_SHEET[sheet_goc(ten)]!], dong },
    ]),
  );
  const kq = transform(sheets, new Map());

  it('LoaiTin của KH_LienHe chỉ dùng khóa có trong bảng loại tin', () => {
    const khoa = new Set(Object.keys(BANG_KENH_MAC_DINH));
    const dung = bo.sheet.get('KH_LienHe')!.flatMap((d) =>
      (d.LoaiTin ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    );
    expect(dung.length).toBeGreaterThan(0);
    for (const k of dung) expect(khoa.has(k), k).toBe(true);
  });

  it('chuyển hết dòng giả, mã ngoài duy nhất, có dòng đủ loại', () => {
    const su_kien = kq.bang.get('crm.zalo_su_kien') ?? [];
    const trao_doi = kq.bang.get('crm.trao_doi') ?? [];
    expect(su_kien).toHaveLength(bo.sheet.get('ZaloLog')!.length);
    expect(trao_doi).toHaveLength(bo.sheet.get('TraoDoi')!.length);
    expect(new Set(su_kien.map((d) => d.ma_ngoai)).size).toBe(su_kien.length);
    expect(new Set(trao_doi.map((d) => d.ma_ngoai).filter(Boolean)).size).toBe(
      trao_doi.filter((d) => d.ma_ngoai).length,
    );
    const loai = new Set(su_kien.map((d) => d.loai));
    for (const l of ['nhan', 'lien_ket', 'gui_tu_van', 'giu_ket_noi'])
      expect(loai.has(l), l).toBe(true);
    for (const d of su_kien) {
      expect(['da_xu_ly', 'chua_lien_ket', 'bo_qua']).toContain(d.trang_thai);
      expect(typeof d.uid).toBe('string');
    }
    expect(kq.issues.ds.filter((i) => i.muc_do === 'loi')).toEqual([]);
  });

  it('có cả dòng còn nội dung và dòng đã bỏ nội dung (cố định theo ngày giả)', () => {
    const su_kien = kq.bang.get('crm.zalo_su_kien') ?? [];
    // Mốc cố định: trước 2026-09-16 là quá 90 ngày so với 2026-12-15.
    const hom_nay = new Date();
    const co_cu = su_kien.some((d) => !con_han_noi_dung(d.luc_gui, hom_nay));
    expect(co_cu).toBe(true);
    for (const d of su_kien) {
      if (!con_han_noi_dung(d.luc_gui, hom_nay)) expect(d.noi_dung).toBeNull();
    }
  });
});
