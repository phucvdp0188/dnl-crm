import { LOAI_DE_XUAT_MAC_DINH } from '@dnl/domain';
import { describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { id_cua_ma } from '../uuid.js';
import { an_danh } from './anonymize.js';
import { SoIssue } from '../issue.js';
import { sinh_du_lieu_gia } from './fake.js';
import { transform, type BanGhi } from './transform.js';

const bo = sinh_du_lieu_gia({ khach: 20, seed: 3 });
const sheets = new Map<string, Sheet>(
  [...bo.sheet, ...bo.tham_chieu].map(([ten, dong]) => [
    ten,
    { ten, cot: Object.keys(dong[0] ?? {}), dong: dong.map((d) => ({ ...d })) },
  ]),
);
const kq = transform(sheets, new Map());
const loai = kq.bang.get('ops.loai_de_xuat')!;
const phieu = kq.bang.get('ops.de_xuat')!;
const cua = (ds: BanGhi[], code: string) => ds.find((d) => d.code === code)!;

describe('chuyển đề xuất nội bộ', () => {
  it('đổi vai trò, vai tạm ứng của loại', () => {
    expect(loai).toHaveLength(LOAI_DE_XUAT_MAC_DINH.length);
    for (const l of LOAI_DE_XUAT_MAC_DINH) {
      expect(cua(loai, l.code).vai_tam_ung, l.code).toBe(l.vai_tam_ung);
      expect(cua(loai, l.code).luong_duyet, l.code).toEqual(l.luong_duyet);
    }
  });

  it('đổi mã người, khách trong bước duyệt và biểu mẫu sang id', () => {
    const goc = bo.sheet.get('DeXuat')![1]!;
    const p = cua(phieu, goc.MaDX!);
    const nguoi = (JSON.parse(goc.Buoc!) as { nguoi: string[] }[])[0]!.nguoi[0]!;
    const buoc = (p.buoc as { nguoi: string[]; kq: string; at: string; by: string }[])[0]!;
    expect(buoc.nguoi).toEqual([id_cua_ma('sys.users', nguoi)]);
    expect(buoc.by).toBe(id_cua_ma('sys.users', nguoi));
    expect(buoc.kq).toBe('duyet');
    expect(buoc.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
    expect((p.du_lieu as { MaKH: string }).MaKH).toBe(id_cua_ma('crm.khach_hang', goc.MaKH!));
    expect(p.khach_hang_id).toBe(id_cua_ma('crm.khach_hang', goc.MaKH!));
  });

  it('không nối ngược tạm ứng – hoàn ứng cho dữ liệu cũ', () => {
    expect(phieu.every((p) => p.vai_tam_ung === null)).toBe(true);
  });

  it('ẩn danh số tài khoản và ghi chú, giữ lựa chọn của biểu mẫu', () => {
    const an = an_danh(sheets, 'k'.repeat(32), 'mat-khau-thu', new SoIssue('anonymize'));
    const du = JSON.parse(an.get('DeXuat')!.dong[0]!.DuLieu!) as Record<string, unknown>;
    expect(du.HinhThuc).toBe('Chuyển khoản');
    expect(du.STK).not.toBe('0123456789');
    expect(du.MucDich).not.toBe('Đi nộp hồ sơ');
    expect(JSON.stringify(an.get('DeXuat')!.dong)).not.toContain('Chưa cần thiết');
  });
});
