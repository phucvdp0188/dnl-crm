import { describe, expect, it } from 'vitest';
import { apDungViec, daDocCho, moTaThaoTac, tomTatChoDongBo } from './cho-dong-bo';
import type { Muc, ThaoTac } from './hang-doi';
import { NGUONG_LOI_TUC_THI_MS, phanLoaiTraLoi, taoGui } from './ghi-gui';

const muc = (thao_tac: ThaoTac, trang_thai: Muc['trang_thai'] = 'cho'): Muc => ({
  id: Math.random().toString(),
  khoa: 'khoa-xxxxxxxx',
  user_id: 'u1',
  thao_tac,
  if_match: null,
  trang_thai,
  tao_luc: 0,
});

const viec = {
  id: 'v1',
  trang_thai: 'chua_bat_dau',
  checklist: [
    { id: 'a', xong: false },
    { id: 'b', xong: true },
  ],
};

describe('hiển thị thay đổi đang chờ', () => {
  it('áp tick và trạng thái theo thứ tự, không sửa bản gốc', () => {
    const kq = apDungViec(viec, [
      muc({ loai: 'tick_checklist', id: 'v1', item_id: 'a', xong: true }),
      muc({ loai: 'tick_checklist', id: 'v1', item_id: 'b', xong: false }),
      muc({ loai: 'doi_trang_thai_viec', id: 'v1', trang_thai: 'dang_lam' }),
      muc({ loai: 'tick_checklist', id: 'khac', item_id: 'a', xong: false }),
    ]);
    expect(kq.checklist).toEqual([
      { id: 'a', xong: true },
      { id: 'b', xong: false },
    ]);
    expect(kq.trang_thai).toBe('dang_lam');
    expect(viec.checklist[0]!.xong).toBe(false);
  });

  it('thông báo đã đọc chờ gửi', () => {
    const d = daDocCho([muc({ loai: 'doc_thong_bao', id: 'n1' }), muc({ loai: 'doc_tat_ca' })]);
    expect(d.tat_ca).toBe(true);
    expect(d.ids.has('n1')).toBe(true);
  });

  it('tóm tắt và mô tả bằng tiếng Việt', () => {
    expect(tomTatChoDongBo([])).toBeNull();
    expect(
      tomTatChoDongBo([
        muc({ loai: 'doc_tat_ca' }),
        muc({ loai: 'doc_tat_ca' }, 'xung_dot'),
        muc({ loai: 'doc_tat_ca' }, 'loi'),
      ]),
    ).toBe('1 thay đổi chờ đồng bộ · 2 cần xem lại');
    expect(moTaThaoTac({ loai: 'tick_checklist', id: 'v', item_id: 'i', xong: false })).toContain(
      'Bỏ tick',
    );
  });
});

describe('phân loại trả lời máy chủ', () => {
  it('5xx, 429, 408, 401 giữ mục để thử lại', () => {
    for (const s of [500, 502, 503, 429, 408, 401]) {
      expect(phanLoaiTraLoi(s, null).kq).toBe('mang');
    }
  });
  it('4xx khác là lỗi kèm câu tiếng Việt của máy chủ', () => {
    expect(phanLoaiTraLoi(422, { detail: 'Cần xong checklist.' })).toEqual({
      kq: 'loi',
      status: 422,
      thong_diep: 'Cần xong checklist.',
    });
    expect(phanLoaiTraLoi(409, { code: 'x' }).kq).toBe('loi');
  });
});

describe('phân biệt lỗi mạng tức thì với lỗi sau khi có thể đã gửi', () => {
  const api = (loi: () => never) => ({ POST: async () => loi(), GET: async () => loi() }) as never;
  const m = muc({ loai: 'tick_checklist', id: 'v1', item_id: 'i1', xong: true });

  it('fetch ném ngay (offline) → chua_ra_may', async () => {
    let t = 0;
    const gui = taoGui(
      api(() => {
        t += 20;
        throw new TypeError('Network request failed');
      }),
      () => t,
    );
    expect(await gui(m)).toEqual({ kq: 'mang', chua_ra_may: true });
  });

  it('ném sau lâu (hết giờ, ngắt kết nối) → có thể đã tới máy chủ', async () => {
    let t = 0;
    const gui = taoGui(
      api(() => {
        t += NGUONG_LOI_TUC_THI_MS + 1;
        throw new TypeError('timeout');
      }),
      () => t,
    );
    expect(await gui(m)).toEqual({ kq: 'mang', chua_ra_may: false });
  });
});
