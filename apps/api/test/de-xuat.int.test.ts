import { LOAI_DE_XUAT_MAC_DINH, ngay_viet_nam, TRU_TAM_UNG } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { congNo, thanhToan, thongBao } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

/** Đề xuất nội bộ (K22). NV1 → TN1 → QL; chỉ QL có `DX_CHI`. */
let w: CrmWorld;
const homNay = ngay_viet_nam();

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const hopLe = (ten: string, r: Res, status = 200) => {
  expectSchema(ten, r, status);
  return r.body;
};

interface DeXuat {
  id: string;
  code: string;
  version: number;
  trang_thai: string;
  tieu_de: string;
  nguoi_duyet: string[];
  cong_no: { code: string; so_tien: number } | null;
  phieu_chi: { id: string; code: string; so_tien: number } | null;
  phieu_thu: { id: string; so_tien: number } | null;
  so_tru_tam_ung: number | null;
  con_du_tam_ung: number | null;
  quyen: Record<'duyet' | 'sua' | 'rut' | 'chi' | 'huy_da_duyet' | 'dao', boolean>;
}

const loai: Record<string, string> = {};

const gui = async (who: string, ma: string, du_lieu: object, them: object = {}) =>
  hopLe(
    'InternalRequest',
    await w.call(who, 'POST', '/v1/requests', { body: { loai_id: loai[ma], du_lieu, ...them } }),
    201,
  ) as DeXuat;
const lenh = async (who: string, d: DeXuat, act: string, body: object = {}) =>
  w.call(who, 'POST', `/v1/requests/${d.id}:${act}`, { body, version: d.version });
const lam = async (who: string, d: DeXuat, act: string, body: object = {}) =>
  hopLe('InternalRequest', await lenh(who, d, act, body)) as DeXuat;
const xem = async (who: string, id: string) =>
  hopLe('InternalRequest', await w.call(who, 'GET', `/v1/requests/${id}`)) as DeXuat;
/** NV1 gửi, TN1 và QL duyệt. */
const duyetDu = async (d: DeXuat) => lam('QL', await lam('TN1', d, 'approve'), 'approve');

const phieuSong = () => w.tdb.db.select().from(thanhToan).where(isNull(thanhToan.deletedAt));
const noSong = () => w.tdb.db.select().from(congNo).where(isNull(congNo.deletedAt));
const laiLo = async () =>
  hopLe('ProfitLoss', await w.call('QL', 'GET', `/v1/profit-loss?thang=${homNay.slice(0, 7)}`))
    .tong as { dt: number; cp: number };

const chiHo = (soTien: number, thuLai = 'Có') => ({
  MaKH: w.kh.K1,
  LoaiPhi: 'Lệ phí môn bài',
  SoTien: soTien,
  NoiDung: 'Hồ sơ thử',
  ThuLai: thuLai,
});
const tamUng = (soTien: number) => ({
  SoTien: soTien,
  MucDich: 'Đi nộp hồ sơ',
  HinhThuc: 'Tiền mặt',
});
const hoanUng = (soTien: number) => ({
  SoTien: soTien,
  NoiDung: 'Chi phí đã chi',
  HinhThuc: TRU_TAM_UNG,
});

beforeAll(async () => {
  w = await createCrmWorld();
  const ds = hopLe('RequestTypeList', await w.call('NV1', 'GET', '/v1/request-types'));
  for (const l of ds.rows as { id: string; code: string }[]) loai[l.code] = l.id;
});
afterAll(async () => {
  await w.close();
});

describe('loại đề xuất', () => {
  it('seed đủ 8 loại; chỉ người có CAIDAT sửa', async () => {
    expect(Object.keys(loai).sort()).toEqual(LOAI_DE_XUAT_MAC_DINH.map((l) => l.code).sort());
    const body = {
      ten_loai: 'Xin văn phòng phẩm',
      nhom: 'hanh_chinh',
      truong: [{ k: 'NoiDung', t: 'Nội dung', type: 'textarea', req: true }],
      luong_duyet: [{ ten: '', ai: 'QLTT' }],
    };
    expect((await w.call('NV1', 'POST', '/v1/request-types', { body })).status).toBe(403);
    const moi = hopLe(
      'RequestType',
      await w.call('AD', 'POST', '/v1/request-types', { body }),
      201,
    );
    expect(moi.code).toBe('LDX009');
    const sai = await w.call('AD', 'PATCH', `/v1/request-types/${moi.id as string}`, {
      body: { chi_ho: true },
      version: moi.version as number,
    });
    expect(sai.status).toBe(400);
    hopLe(
      'RequestType',
      await w.call('AD', 'PATCH', `/v1/request-types/${moi.id as string}`, {
        body: { kich_hoat: false },
        version: moi.version as number,
      }),
    );
    const cua = ok(await w.call('NV1', 'GET', '/v1/request-types'));
    expect(cua.rows).toHaveLength(8);
    const gui = await w.call('NV1', 'POST', '/v1/requests', {
      body: { loai_id: moi.id, du_lieu: { NoiDung: 'x' } },
    });
    expect(gui.status).toBe(400);
  });

  it('cả 8 loại gửi được; thiếu trường bắt buộc bị chặn', async () => {
    const du: Record<string, object> = {
      LDX001: {
        LoaiNghi: 'Phép năm',
        TuNgay: '2030-01-02',
        DenNgay: '2030-01-03',
        SoNgay: 2,
        LyDo: 'Việc nhà',
      },
      LDX002: tamUng(100_000),
      LDX003: chiHo(100_000),
      LDX004: { SoTien: 50_000, NoiDung: 'Xăng', HinhThuc: 'Tiền mặt' },
      LDX005: { HangMuc: 'Máy in', SoTien: 3_000_000 },
      LDX006: { NoiDen: 'Sở Tài chính', TuNgay: '2030-02-01', MucDich: 'Nộp hồ sơ' },
      LDX007: { NoiDung: 'Góp ý' },
      LDX008: { Ky: '2026-11', NoiDung: 'Sửa bút toán', LyDo: 'Nhập sai' },
    };
    for (const l of LOAI_DE_XUAT_MAC_DINH) {
      const thieu = await w.call('NV1', 'POST', '/v1/requests', {
        body: { loai_id: loai[l.code], du_lieu: {} },
      });
      expect(thieu.status, l.code).toBe(400);
      expect(thieu.body.code, l.code).toBe('thieu_truong');
      const d = await gui('NV1', l.code, du[l.code]!);
      expect(d.trang_thai, l.code).toBe('cho_duyet');
      expect(d.nguoi_duyet, l.code).toEqual([w.id.TN1]);
      // Rút khi chưa ai duyệt.
      expect((await lam('NV1', d, 'cancel')).trang_thai).toBe('da_huy');
    }
  });

  it('khách ngoài phạm vi bị từ chối', async () => {
    const r = await w.call('NV2', 'POST', '/v1/requests', {
      body: { loai_id: loai.LDX003, du_lieu: chiHo(1000) },
    });
    expect(r.status).toBe(403);
  });
});

describe('duyệt', () => {
  it('nối tiếp đủ cấp; duyệt lặp và song song không ghi hai lần', async () => {
    const d = await gui('NV1', 'LDX001', {
      LoaiNghi: 'Phép năm',
      TuNgay: '2030-03-01',
      DenNgay: '2030-03-01',
      SoNgay: 1,
      LyDo: 'Nghỉ',
    });
    // Chưa tới lượt QL; người ngoài không thấy.
    expect((await lenh('QL', d, 'approve')).status).toBe(400);
    for (const who of ['NV2', 'TN2']) {
      expect((await w.call(who, 'GET', `/v1/requests/${d.id}`)).status, who).toBe(404);
    }
    expect((await w.call('KHA', 'GET', '/v1/requests')).status).toBe(403);
    const url = `/v1/requests/${d.id}:approve`;
    const hai = await Promise.all([
      w.call('TN1', 'POST', url, { body: {}, version: d.version }),
      w.call('TN1', 'POST', url, { body: {}, version: d.version }),
    ]);
    expect(hai.map((r) => r.status).sort()).toEqual([200, 409]);
    const cap1 = hai.find((r) => r.status === 200)!.body as DeXuat;
    expect(cap1).toMatchObject({ trang_thai: 'cho_duyet', nguoi_duyet: [w.id.QL] });
    // Đã có một cấp duyệt thì không rút được.
    expect((await lenh('NV1', cap1, 'cancel')).status).toBe(409);
    expect((await lam('QL', cap1, 'approve')).trang_thai).toBe('da_duyet');
  });

  it('chuyển tiếp, trả về, bổ sung gửi lại', async () => {
    let d = await gui('NV1', 'LDX007', { NoiDung: 'Đề xuất' });
    const chon = hopLe(
      'RequestForwardTargets',
      await w.call('TN1', 'GET', `/v1/requests/${d.id}/forward-targets`),
    );
    expect((chon.rows as { id: string }[]).map((u) => u.id)).toContain(w.id.TN2);
    d = await lam('TN1', d, 'forward', { den: w.id.TN2 });
    expect(d.nguoi_duyet).toEqual([w.id.TN2]);
    expect((await lenh('TN2', d, 'return')).status).toBe(400);
    d = await lam('TN2', d, 'return', { ghi_chu: 'Ghi rõ hơn' });
    expect(d.trang_thai).toBe('can_bo_sung');
    const sua = await w.call('TN1', 'PATCH', `/v1/requests/${d.id}`, {
      body: { du_lieu: { NoiDung: 'x' } },
      version: d.version,
      headers: { 'idempotency-key': 'dx-sua-khac-01' },
    });
    expect(sua.status).toBe(409);
    d = hopLe(
      'InternalRequest',
      await w.call('NV1', 'PATCH', `/v1/requests/${d.id}`, {
        body: { du_lieu: { NoiDung: 'Đề xuất rõ hơn' } },
        version: d.version,
        headers: { 'idempotency-key': 'dx-gui-lai-0001' },
      }),
    ) as DeXuat;
    expect(d).toMatchObject({ trang_thai: 'cho_duyet', nguoi_duyet: [w.id.TN1] });
    const td = hopLe('CommentList', await w.call('NV1', 'GET', `/v1/requests/${d.id}/comments`));
    expect(td.rows.length).toBeGreaterThanOrEqual(3);
    hopLe(
      'Comment',
      await w.call('NV1', 'POST', `/v1/requests/${d.id}/comments`, {
        body: { noi_dung: 'Nhờ xem', nhac_ten: [w.id.TN1] },
      }),
      201,
    );
    expect((await lam('TN1', d, 'reject', { ghi_chu: 'Không' })).trang_thai).toBe('tu_choi');
    const tb = await w.tdb.db
      .select()
      .from(thongBao)
      .where(and(eq(thongBao.userId, w.id.NV1!), eq(thongBao.loai, 'dx')));
    expect(tb.length).toBeGreaterThan(0);
  });

  it('danh sách theo hộp, tra cứu', async () => {
    const d = await gui('NV1', 'LDX007', { NoiDung: 'Trong hộp' });
    const cho = hopLe('InternalRequestList', await w.call('TN1', 'GET', '/v1/requests'));
    expect(cho.hop).toBe('cho');
    expect((cho.rows as DeXuat[]).map((r) => r.id)).toContain(d.id);
    const loc = hopLe(
      'InternalRequestList',
      await w.call('TN1', 'GET', `/v1/requests?hop=tat&q=${d.code}&limit=1`),
    );
    expect(loc.tong).toEqual({ so_de_xuat: 1, so_tien: 0 });
    const cuaNv2 = hopLe('InternalRequestList', await w.call('NV2', 'GET', '/v1/requests?hop=tat'));
    expect(cuaNv2.rows).toEqual([]);
    const trang1 = ok(await w.call('NV1', 'GET', '/v1/requests?hop=gui&limit=2'));
    const trang2 = ok(
      await w.call(
        'NV1',
        'GET',
        `/v1/requests?hop=gui&limit=2&cursor=${trang1.next_cursor as string}`,
      ),
    );
    expect((trang2.rows as DeXuat[])[0]!.code < (trang1.rows as DeXuat[])[1]!.code).toBe(true);
    await lam('NV1', d, 'cancel');
  });
});

describe('chi hộ', () => {
  it('ghi nợ khi đã chi, không ghi hai lần; đảo phiếu gỡ cả nợ', async () => {
    const truoc = { phieu: (await phieuSong()).length, no: (await noSong()).length };
    let d = await duyetNhanVien(await gui('NV1', 'LDX003', chiHo(500_000)));
    expect(d.cong_no).toBeNull();
    expect((await noSong()).length).toBe(truoc.no);
    expect((await lenh('NV1', d, 'pay')).status).toBe(403);
    const tuongLai = await lenh('QL', d, 'pay', { ngay: '2999-01-01' });
    expect(tuongLai.status).toBe(400);

    const url = `/v1/requests/${d.id}:pay`;
    const hai = await Promise.all([
      w.call('QL', 'POST', url, { body: {}, version: d.version }),
      w.call('QL', 'POST', url, { body: {}, version: d.version }),
    ]);
    expect(hai.map((r) => r.status).sort()).toEqual([200, 409]);
    d = hai.find((r) => r.status === 200)!.body as DeXuat;
    expect(d).toMatchObject({
      trang_thai: 'da_chi',
      phieu_chi: { so_tien: 500_000 },
      cong_no: { so_tien: 500_000 },
    });
    expect((await lenh('QL', d, 'pay')).status).toBe(409);
    expect((await phieuSong()).length).toBe(truoc.phieu + 1);
    expect((await noSong()).length).toBe(truoc.no + 1);

    // Sổ thu chi: phiếu trỏ về đề xuất, không sửa hay hủy trực tiếp.
    const p = hopLe('CashEntry', await w.call('QL', 'GET', `/v1/cash-entries/${d.phieu_chi!.id}`));
    expect(p).toMatchObject({
      nguon: 'de_xuat',
      duoc_huy: false,
      de_xuat: { id: d.id, code: d.code },
    });

    expect((await lenh('QL', d, 'reverse-payment', { ly_do: '' })).status).toBe(400);
    d = await lam('QL', d, 'reverse-payment', { ly_do: 'Chi nhầm' });
    expect(d).toMatchObject({ trang_thai: 'da_duyet', phieu_chi: null, cong_no: null });
    expect((await phieuSong()).length).toBe(truoc.phieu);
    expect((await noSong()).length).toBe(truoc.no);
    d = await lam('QL', d, 'cancel', { ghi_chu: 'Khách tự nộp' });
    expect(d.trang_thai).toBe('da_huy');
  });

  it('khoản nợ đã thu thì không đảo được', async () => {
    let d = await duyetNhanVien(await gui('NV1', 'LDX003', chiHo(200_000)));
    d = await lam('QL', d, 'pay');
    await w.tdb.db.update(congNo).set({ daThu: '100000' }).where(eq(congNo.code, d.cong_no!.code));
    const r = await lenh('QL', d, 'reverse-payment', { ly_do: 'Thử' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('no_da_thu');
    expect((await xem('QL', d.id)).trang_thai).toBe('da_chi');
  });

  it('"Thu lại = Không" không tạo nợ', async () => {
    const truoc = (await noSong()).length;
    let d = await duyetNhanVien(await gui('NV1', 'LDX003', chiHo(70_000, 'Không')));
    d = await lam('QL', d, 'pay');
    expect(d.cong_no).toBeNull();
    expect((await noSong()).length).toBe(truoc);
  });
});

/** Chi hộ chỉ có cấp quản lý trực tiếp. */
async function duyetNhanVien(d: DeXuat) {
  return lam('TN1', d, 'approve');
}

describe('tạm ứng, hoàn ứng', () => {
  it('nối đúng sổ thu chi và lãi lỗ', async () => {
    const truoc = await laiLo();
    let ung = await lam('QL', await duyetDu(await gui('NV1', 'LDX002', tamUng(1_000_000))), 'pay');
    expect(ung).toMatchObject({ con_du_tam_ung: 1_000_000 });
    expect((await laiLo()).cp - truoc.cp).toBe(1_000_000);

    const thieu = await w.call('NV1', 'POST', '/v1/requests', {
      body: { loai_id: loai.LDX004, du_lieu: hoanUng(100_000) },
    });
    expect(thieu.status).toBe(400);
    const cua = hopLe('AdvanceList', await w.call('NV1', 'GET', '/v1/requests/advances'));
    expect(cua.rows).toMatchObject([{ id: ung.id, con_du: 1_000_000 }]);

    // Chi 300k: trừ hết vào tạm ứng, không lập phiếu.
    const soPhieu = (await phieuSong()).length;
    let h1 = await gui('NV1', 'LDX004', hoanUng(300_000), { tam_ung_id: ung.id });
    h1 = await lam('QL', await duyetDu(h1), 'pay');
    expect(h1).toMatchObject({ phieu_chi: null, phieu_thu: null, so_tru_tam_ung: 300_000 });
    expect((await phieuSong()).length).toBe(soPhieu);
    expect((await xem('QL', ung.id)).con_du_tam_ung).toBe(700_000);
    // Tạm ứng đã bị trừ thì không đảo được.
    expect(
      (await lenh('QL', await xem('QL', ung.id), 'reverse-payment', { ly_do: 'x' })).status,
    ).toBe(409);

    // Chi 500k, quyết toán hết: thu lại 200k thừa, trừ chi phí.
    let h2 = await gui('NV1', 'LDX004', hoanUng(500_000), { tam_ung_id: ung.id });
    h2 = await lam('QL', await duyetDu(h2), 'pay', { quyet_toan_het: true });
    expect(h2).toMatchObject({ phieu_thu: { so_tien: 200_000 }, so_tru_tam_ung: 500_000 });
    ung = await xem('QL', ung.id);
    expect(ung.con_du_tam_ung).toBe(0);
    const sau = await laiLo();
    expect(sau.cp - truoc.cp).toBe(800_000);
    expect(sau.dt).toBe(truoc.dt);

    // Đảo phiếu hoàn ứng thì số dư trở lại.
    await lam('QL', h2, 'reverse-payment', { ly_do: 'Nhập sai' });
    expect((await xem('QL', ung.id)).con_du_tam_ung).toBe(700_000);
  });

  it('chi vượt tạm ứng thì lập phiếu phần vượt; hai hoàn ứng cùng lúc không trừ trùng', async () => {
    const ung = await lam('QL', await duyetDu(await gui('NV1', 'LDX002', tamUng(400_000))), 'pay');
    const lap = async () =>
      duyetDu(await gui('NV1', 'LDX004', hoanUng(600_000), { tam_ung_id: ung.id }));
    const a = await lap();
    const b = await lap();
    const hai = await Promise.all([lenh('QL', a, 'pay'), lenh('QL', b, 'pay')]);
    expect(hai.map((r) => r.status).sort()).toEqual([200, 400]);
    const thang = hai.find((r) => r.status === 200)!.body as DeXuat;
    expect(thang).toMatchObject({ phieu_chi: { so_tien: 200_000 }, so_tru_tam_ung: 400_000 });
    expect(hai.find((r) => r.status !== 200)!.body.code).toBe('tam_ung_het');
  });

  it('không tự xác nhận chi; gửi lại cùng Idempotency-Key chỉ tạo một phiếu', async () => {
    // Khác hệ cũ: Quản lý duy nhất tự gửi thì Admin duyệt, không tự duyệt.
    const choAd = await gui('QL', 'LDX002', tamUng(10_000));
    expect(choAd).toMatchObject({ trang_thai: 'cho_duyet', nguoi_duyet: [w.id.AD] });
    expect((await lenh('QL', choAd, 'approve')).status).toBe(400);
    const cuaQl = await lam('AD', choAd, 'approve');
    expect(cuaQl.trang_thai).toBe('da_duyet');
    const r = await lenh('QL', cuaQl, 'pay');
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('tu_xac_nhan_chi');

    const body = { loai_id: loai.LDX007, du_lieu: { NoiDung: 'Một lần' } };
    const key = 'dx-mot-lan-000001';
    const a = ok(await w.call('NV1', 'POST', '/v1/requests', { body, key }), 201);
    const b = ok(await w.call('NV1', 'POST', '/v1/requests', { body, key }), 201);
    expect(b.id).toBe(a.id);
  });
});
