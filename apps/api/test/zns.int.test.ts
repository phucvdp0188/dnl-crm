// K35b: ngân sách ZNS ở đường tự động, chiến dịch, vòng gửi, mẫu (menu 07). Không gọi Zalo thật.
import { randomBytes } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { khachHang, tinDi, znsGui, znsMau } from '../src/db/schema/index.js';
import { guiChoKhach } from '../src/tich-hop/gui-khach/thong-bao-khach.js';
import { HopThuGia } from '../src/tich-hop/email/email-sender.js';
import { guiTinZaloCho } from '../src/tich-hop/zalo/tin-zalo.js';
import { LoiZalo } from '../src/tich-hop/zalo/zalo-client.js';
import type { ZaloGia } from '../src/tich-hop/zalo/zalo-gia.js';
import { ZALO_CTX, type ZaloCtx } from '../src/tich-hop/zalo/zalo-ctx.js';
import { xepTinChienDich } from '../src/tich-hop/zns/vong-chien-dich.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { createKhachHang } from './support/factory.js';
import { expectSchema } from './support/openapi.js';

const PHUT = 60_000;

let w: CrmWorld;
let ctx: ZaloCtx;
let gia: ZaloGia;

beforeAll(async () => {
  w = await createCrmWorld({
    ZALO_CHE_DO: 'gia',
    ZALO_APP_ID: '360846524940903967',
    ZALO_OA_SECRET: 'oa-secret-gia-chi-de-test',
    TICH_HOP_KHOA: randomBytes(32).toString('base64'),
    EMAIL_CHE_DO: 'gia',
  });
  ctx = w.app.get<ZaloCtx>(ZALO_CTX);
  gia = ctx.client as ZaloGia;
  await ctx.tokens.luuSauOAuth(await gia.doiMa('code', 'verifier'), '388613280878808645', 'test');
});
afterAll(async () => {
  await w.close();
});

const db = () => w.tdb.db;

async function caiDat(ten: string, giaTri: string) {
  await db()
    .execute(sql`insert into sys.cai_dat (code, ten, gia_tri) values (${ten}, ${ten}, ${giaTri})
    on conflict (code) do update set gia_tri = excluded.gia_tri`);
}

beforeEach(async () => {
  await db().execute(
    sql`truncate sys.tin_di, sys.nhom_tin, sys.thong_bao, crm.zns_gui, crm.zns_nguoi_nhan,
      crm.zns_chien_dich, crm.zns_mau cascade`,
  );
  await db().execute(sql`delete from sys.cai_dat where ten like 'ZNS%' or ten like 'Zalo%'`);
  // Test chạy bất kỳ giờ nào trong ngày.
  await caiDat('ZNS_GioTu', '00:00');
  await caiDat('ZNS_GioDen', '23:59');
  // Mặc định bốn ô tiền là 0 (không chi): đặt ngân sách rõ ràng.
  await caiDat('ZNS_NganSach', '1000000');
  await caiDat('ZNS_TuDong', '300000');
  await caiDat('ZNS_ChienDich', '700000');
  await caiDat('ZNS_TranNgay', '100000');
  await caiDat('ZaloZNS_Template', '12345');
  await db()
    .update(khachHang)
    .set({ sdt: null, email: null, trangThai: 'dang_hop_tac', znsTuChoi: false });
  for (const [i, k] of [w.kh.K1!, w.kh.K2!, w.kh.K3!].entries()) {
    await db()
      .update(khachHang)
      .set({ sdt: `090000000${i + 1}`, email: `k${i + 1}@example.net` })
      .where(eq(khachHang.id, k));
  }
  await db()
    .insert(znsMau)
    .values({
      code: 'ZM9001',
      templateId: '12345',
      ten: 'Mẫu thử',
      tag: 'giao_dich',
      donGia: '200',
      thamSo: ['ten_kh'],
      ghepTruong: { ten_kh: '{TenKH}' },
      daDuyet: true,
    });
});

const bao = (khachId = w.kh.K1!) =>
  db().transaction((tx) =>
    guiChoKhach(tx, {
      khachId,
      // `khac`: ZNS đi trước, email chỉ khi ZNS không đi (`thanhToan` gửi email song song).
      loai: 'khac',
      noiDung: 'Thông báo phí',
      tieuDeThu: 'Thông báo phí',
      zalo: true,
      email: new HopThuGia(),
    }),
  );
const tin = () => db().select().from(tinDi).orderBy(tinDi.createdAt, tinDi.code);
const so = () => db().select().from(znsGui).orderBy(znsGui.code);
const vong = () => guiTinZaloCho(ctx);
const zns = async () => (await tin()).filter((t) => t.kenh === 'zns');

describe('ZNS tự động: ngân sách', () => {
  it('hết ngân sách thì không xếp ZNS, chuyển email, ghi dòng chặn', async () => {
    await caiDat('ZNS_TuDong', '100');
    const r = await bao();
    expect(r).toMatchObject({ zns: false, email: 1 });
    expect(await zns()).toHaveLength(0);
    expect(await so()).toMatchObject([{ trangThai: 'chan', chiPhi: '0' }]);
  });

  it('tin đang chờ tính như đã chi; gửi xong đổi thành công', async () => {
    await caiDat('ZNS_TuDong', '300');
    expect((await bao()).zns).toBe(true);
    expect((await bao(w.kh.K2!)).zns).toBe(false);
    expect((await so()).map((x) => [x.code.slice(0, 2), x.trangThai])).toEqual([
      ['ZG', 'dang_cho'],
      ['ZG', 'chan'],
    ]);
    await vong();
    expect((await so())[0]).toMatchObject({ trangThai: 'thanh_cong', chiPhi: '200' });
    expect(gia.daGuiZns.at(-1)).toMatchObject({ sdt: '84900000001', templateId: '12345' });
  });

  it('hai tiến trình cùng lúc không vượt ngân sách', async () => {
    await caiDat('ZNS_TuDong', '300');
    const kq = await Promise.all([bao(w.kh.K1!), bao(w.kh.K2!), bao(w.kh.K3!)]);
    expect(kq.filter((r) => r.zns)).toHaveLength(1);
    expect(await zns()).toHaveLength(1);
  });

  it('Zalo từ chối: không tính tiền; mẫu chưa có giá thì chặn', async () => {
    await bao();
    gia.datLoi('guiZns', new LoiZalo('tu_choi', 'zns_loi'));
    await vong();
    expect(await so()).toMatchObject([{ trangThai: 'loi', chiPhi: '0', maLoi: 'zns_loi' }]);
    await db().update(znsMau).set({ donGia: '0' });
    expect((await bao(w.kh.K2!)).zns).toBe(false);
  });

  it('ngoài giờ gửi lúc vòng Zalo chạy thì tin nằm chờ, không mất lần thử', async () => {
    await bao();
    await caiDat('ZNS_GioDen', '00:00');
    await vong();
    const [t] = await zns();
    expect(t).toMatchObject({ trangThai: 'cho', soLan: 0 });
    expect(t!.guiSau.getTime()).toBeGreaterThan(Date.now());
  });
});

async function taoChienDich(body: Record<string, unknown> = {}) {
  const r = await w.call('QL', 'POST', '/v1/zns/campaigns', {
    body: { ten: 'Chúc Tết', template_id: '12345', bo_loc: {}, ...body },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  expectSchema('ZnsCampaign', r, 201);
  return r.body as { id: string; code: string; version: number; uoc_tinh: number };
}

const hanhDong = (who: string, id: string, act: string, version?: number) =>
  w.call(who, 'POST', `/v1/zns/campaigns/${id}:${act}`, {
    ...(version === undefined ? {} : { version }),
  });

async function daDuyet(body: Record<string, unknown> = {}) {
  const cd = await taoChienDich(body);
  const s = await hanhDong('QL', cd.id, 'submit', cd.version);
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  const a = await hanhDong('AD', cd.id, 'approve', s.body.version);
  expect(a.status, JSON.stringify(a.body)).toBe(200);
  return cd;
}

const cdHienTai = async (id: string) => (await w.call('QL', 'GET', `/v1/zns/campaigns/${id}`)).body;

describe('chiến dịch ZNS', () => {
  it('nhân viên không có quyền; người tạo không tự duyệt', async () => {
    expect((await w.call('NV1', 'GET', '/v1/zns/campaigns')).status).toBe(403);
    expect((await w.call('NV1', 'GET', '/v1/zns/settings')).status).toBe(403);
    const cd = await taoChienDich();
    expect(cd.code).toMatch(/^CD\d{4}$/);
    expect(cd.uoc_tinh).toBe(3);
    const s = await hanhDong('QL', cd.id, 'submit', cd.version);
    const a = await hanhDong('QL', cd.id, 'approve', s.body.version);
    expect(a.body.code).toBe('tu_duyet');
  });

  it('không sửa được bản nháp của người khác (để rồi tự duyệt)', async () => {
    const r = await w.call('AD', 'POST', '/v1/zns/campaigns', {
      body: { ten: 'Của Admin', template_id: '12345', bo_loc: {} },
    });
    const u = await w.call('QL', 'PATCH', `/v1/zns/campaigns/${r.body.id}`, {
      body: { ten: 'Bị sửa' },
      version: r.body.version,
    });
    expect([u.status, u.body.code]).toEqual([403, 'chi_nguoi_tao_sua']);
  });

  it('xem trước, danh sách, sửa, xóa', async () => {
    const p = await w.call('QL', 'POST', '/v1/zns/campaigns:preview', {
      body: { template_id: '12345', bo_loc: {} },
    });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    expectSchema('ZnsCampaignPreview', p, 200);
    expect(p.body).toMatchObject({ chi_phi: 600, thieu: [], thong_ke: { zns: 3 } });
    const cd = await taoChienDich();
    const u = await w.call('QL', 'PATCH', `/v1/zns/campaigns/${cd.id}`, {
      body: { ten: 'Tên mới' },
      version: cd.version,
    });
    expect(u.body).toMatchObject({ ten: 'Tên mới', trang_thai: 'nhap' });
    expectSchema('ZnsCampaignList', await w.call('QL', 'GET', '/v1/zns/campaigns'), 200);
    expect((await w.call('QL', 'DELETE', `/v1/zns/campaigns/${cd.id}`)).status).toBe(204);
    expect((await w.call('QL', 'GET', `/v1/zns/campaigns/${cd.id}`)).status).toBe(404);
  });

  it('vòng gửi tắt mặc định; bật thì xếp, gửi và xong', async () => {
    const cd = await daDuyet();
    expect(await xepTinChienDich(ctx)).toBe(0);
    await caiDat('ZNS_VongGui', 'true');
    expect(await xepTinChienDich(ctx)).toBe(3);
    expect(await xepTinChienDich(ctx)).toBe(0);
    expect((await cdHienTai(cd.id)).trang_thai).toBe('dang_gui');
    await vong();
    await xepTinChienDich(ctx);
    expect(await cdHienTai(cd.id)).toMatchObject({
      trang_thai: 'xong',
      tong_ket: { da_gui: 3, thanh_cong: 3, chi_phi: 600 },
    });
    const bc = await w.call('AD', 'GET', '/v1/zns/report');
    expectSchema('ZnsReport', bc, 200);
    expect(bc.body.chien_dich[0]).toMatchObject({ code: cd.code, phan_hoi: 0, don_hang: 0 });
  });

  it('từ chối sau khi duyệt hoặc sau khi đã xếp thì không nhận', async () => {
    await caiDat('ZNS_VongGui', 'true');
    const cd = await daDuyet();
    const [k1] = await db().select().from(khachHang).where(eq(khachHang.id, w.kh.K1!));
    const r = await w.call('QL', 'PATCH', `/v1/customers/${w.kh.K1}`, {
      body: { zns_tu_choi: true },
      version: k1!.version,
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.zns_tu_choi).toBe(true);
    expect(await xepTinChienDich(ctx)).toBe(2);
    await db().update(khachHang).set({ znsTuChoi: true }).where(eq(khachHang.id, w.kh.K2!));
    const truoc = gia.daGuiZns.length;
    await vong();
    expect(gia.daGuiZns.length - truoc).toBe(1);
    await xepTinChienDich(ctx);
    expect((await cdHienTai(cd.id)).tong_ket).toMatchObject({ thanh_cong: 1, chan: 2 });
  });

  it('dừng hủy tin chưa gửi; tiếp tục thì xếp lại', async () => {
    await caiDat('ZNS_VongGui', 'true');
    const cd = await daDuyet();
    await xepTinChienDich(ctx);
    expect((await hanhDong('QL', cd.id, 'stop')).body.trang_thai).toBe('dung');
    const truoc = gia.daGuiZns.length;
    await vong();
    expect(gia.daGuiZns.length).toBe(truoc);
    expect((await hanhDong('QL', cd.id, 'resume')).body.trang_thai).toBe('dang_gui');
    expect(await xepTinChienDich(ctx, new Date(Date.now() + 11 * PHUT))).toBe(3);
  });

  it('hết ngân sách giữa chừng thì tạm dừng, ghi lý do', async () => {
    await caiDat('ZNS_VongGui', 'true');
    const cd = await daDuyet();
    await caiDat('ZNS_ChienDich', '400');
    expect(await xepTinChienDich(ctx)).toBe(2);
    expect((await cdHienTai(cd.id)).ly_do).toContain('Tạm dừng');
  });

  it('tối đa 60 tin mỗi nhịp', async () => {
    for (let i = 0; i < 62; i++) {
      const id = await createKhachHang(db(), { code: `KH7${String(i).padStart(3, '0')}` });
      await db()
        .update(khachHang)
        .set({ sdt: `0911${String(i).padStart(6, '0')}`, trangThai: 'dang_hop_tac' })
        .where(eq(khachHang.id, id));
    }
    for (const t of ['ZNS_NganSach', 'ZNS_ChienDich', 'ZNS_TranNgay']) await caiDat(t, '999999');
    await caiDat('ZNS_VongGui', 'true');
    await daDuyet();
    expect(await xepTinChienDich(ctx)).toBe(60);
    expect(await xepTinChienDich(ctx)).toBe(0);
    expect(await xepTinChienDich(ctx, new Date(Date.now() + 11 * PHUT))).toBe(5);
    await db().execute(sql`update crm.khach_hang set deleted_at = now() where code like 'KH7%'`);
  });

  it('gửi thử tính tiền, không gắn khách, không gửi lại được', async () => {
    const cd = await taoChienDich();
    const r = await w.call('QL', 'POST', `/v1/zns/campaigns/${cd.id}:test`, {
      body: { sdt: '0900000009' },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expectSchema('ZnsTestResult', r, 200);
    expect(await so()).toMatchObject([{ khachHangId: null, chiPhi: '200', loaiTin: 'thu' }]);
    const [t] = await db()
      .select()
      .from(tinDi)
      .where(and(eq(tinDi.kenh, 'zns'), eq(tinDi.loai, 'zns_thu')));
    await db().update(tinDi).set({ trangThai: 'khong_ro' }).where(eq(tinDi.id, t!.id));
    const g = await w.call('AD', 'POST', `/v1/outbox/${t!.id}:retry`);
    expect([g.status, g.body.code]).toEqual([409, 'tin_khong_gui_lai_duoc']);
  });
});

describe('cài đặt và mẫu', () => {
  it('lưu ngân sách, kiểm tổng; chỉ CAIDAT sửa', async () => {
    const r = await w.call('AD', 'PATCH', '/v1/zns/settings', {
      body: {
        ngan_sach: 500_000,
        tu_dong: 100_000,
        chien_dich: 200_000,
        vong_gui: true,
        loai_mau: [{ loai: 'thanhToan', mau: '12345', toi_da: 2 }],
      },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expectSchema('ZnsSettings', r, 200);
    expect(r.body).toMatchObject({ ngan_sach: 500_000, vong_gui: true });
    const sai = await w.call('AD', 'PATCH', '/v1/zns/settings', { body: { tu_dong: 400_000 } });
    expect(sai.body.code).toBe('cau_hinh_zns_khong_hop_le');
    expect((await w.call('QL', 'PATCH', '/v1/zns/settings', { body: {} })).status).toBe(403);
  });

  it('đồng bộ không ghi đè đơn giá sửa tay', async () => {
    const ds = await w.call('AD', 'GET', '/v1/zns/templates');
    expectSchema('ZnsTemplateList', ds, 200);
    const m = ds.body.data[0];
    const s = await w.call('AD', 'PATCH', `/v1/zns/templates/${m.id}`, {
      body: { don_gia: 350 },
      version: m.version,
    });
    expectSchema('ZnsTemplate', s, 200);
    const mau = { trangThai: 'ENABLE', thamSo: ['ten_kh', 'ma_kh'], donGia: 900 };
    gia.mauZns = [
      { ...mau, templateId: '12345', ten: 'Đổi tên', tag: 'TRANSACTION' },
      { ...mau, templateId: '777', ten: 'Quảng bá', tag: 'PROMOTION' },
    ];
    const r = await w.call('AD', 'POST', '/v1/zns/templates:sync');
    expect(r.body).toEqual({ so_mau: 2 });
    const sau = (await w.call('AD', 'GET', '/v1/zns/templates')).body.data;
    const theoId = (id: string) => sau.find((x: { template_id: string }) => x.template_id === id);
    expect(theoId('12345')).toMatchObject({ don_gia: 350, gia_tay: true, ten: 'Đổi tên' });
    expect(theoId('12345').ghep_truong).toEqual({ ten_kh: '{TenKH}', ma_kh: '{MaKH}' });
    const moi = theoId('777');
    expect(moi).toMatchObject({ don_gia: 900, tag: 'quang_ba', chi_chien_dich: true });
    expect(moi.code).toMatch(/^ZM\d{4}$/);
  });
});

describe('nhật ký, hạn mức, xem số liệu lúc duyệt', () => {
  it('nhật ký không trả khách, số điện thoại hay mã tin Zalo', async () => {
    const cd = await daDuyet();
    await caiDat('ZNS_VongGui', 'true');
    await db().update(khachHang).set({ znsTuChoi: true }).where(eq(khachHang.id, w.kh.K3!));
    await xepTinChienDich(ctx);
    await vong();

    const r = await w.call('QL', 'GET', `/v1/zns/campaigns/${cd.id}/messages`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expectSchema('ZnsMessageList', r, 200);
    expect(r.body.data).toHaveLength(3);
    for (const d of r.body.data) {
      expect(Object.keys(d).sort()).toEqual(
        ['chi_phi', 'ghi_chu', 'id', 'kenh', 'luc', 'ma_loi', 'trang_thai'].sort(),
      );
    }
    const chu = JSON.stringify(r.body);
    for (const x of ['0900000', '8490000', 'gia-zns', w.kh.K1!, w.kh.K3!]) {
      expect(chu).not.toContain(x);
    }

    const chan = await w.call(
      'QL',
      'GET',
      `/v1/zns/campaigns/${cd.id}/messages?trang_thai=chan&limit=1`,
    );
    expect(chan.body.data).toMatchObject([{ kenh: 'zns', ghi_chu: 'tu_choi', chi_phi: 0 }]);
    const trang1 = await w.call('QL', 'GET', `/v1/zns/campaigns/${cd.id}/messages?limit=2`);
    const trang2 = await w.call(
      'QL',
      'GET',
      `/v1/zns/campaigns/${cd.id}/messages?limit=2&cursor=${trang1.body.next_cursor}`,
    );
    expect(trang2.body.data).toHaveLength(1);
    expect((await w.call('NV1', 'GET', `/v1/zns/campaigns/${cd.id}/messages`)).status).toBe(403);
  });

  it('estimate tính lại trên chiến dịch đã lưu, không trả khách mẫu', async () => {
    const cd = await taoChienDich();
    await db().update(khachHang).set({ znsTuChoi: true }).where(eq(khachHang.id, w.kh.K3!));
    const r = await w.call('AD', 'GET', `/v1/zns/campaigns/${cd.id}/estimate`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expectSchema('ZnsCampaignEstimate', r, 200);
    expect(r.body).toMatchObject({ chi_phi: 400, thong_ke: { zns: 2, loai_tru: 1 } });
    expect(r.body.xem_truoc).toBeUndefined();
    expect((await w.call('NV1', 'GET', `/v1/zns/campaigns/${cd.id}/estimate`)).status).toBe(403);
  });

  it('hạn mức Zalo: lỗi thì null, lấy được thì nhớ tạm', async () => {
    const hoi = () => w.call('QL', 'GET', '/v1/zns/quota');
    expect((await w.call('NV1', 'GET', '/v1/zns/quota')).status).toBe(403);
    gia.datLoi('hanMucZns', new LoiZalo('tam', 'zalo_mang'));
    expect((await hoi()).body).toEqual({ han_muc: null });
    const r = await hoi();
    expectSchema('ZnsQuota', r, 200);
    expect(r.body).toEqual({ han_muc: { tong: 500, con: 480 } });
    gia.hanMuc = { tong: 500, con: 1 };
    expect((await hoi()).body.han_muc.con).toBe(480);
  });
});
