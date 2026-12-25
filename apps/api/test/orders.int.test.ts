import { ngay_viet_nam } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  baoGia,
  dichVu,
  doiTac,
  donHang,
  hopDong,
  khachHang,
  khDichVu,
  thanhToan,
} from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { createKhachHang, createUser, DEFAULT_PASSWORD } from './support/factory.js';
import { login } from './support/http.js';

let w: CrmWorld;
const homNay = ngay_viet_nam();
const nam = homNay.slice(0, 4);

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
  // Quản lý không có ai trong cây: có DT_QL nhưng không thấy khách của nhóm.
  w.id.QL2 = await createUser(w.tdb.db, { username: 'ql2', role: 'QL' });
  const r = await login(w.app, 'ql2', DEFAULT_PASSWORD, { ip: '10.3.9.9' });
  w.token.QL2 = r.json<{ access_token: string }>().access_token;
});
afterAll(async () => {
  await w.close();
});

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};

const DONG = [
  { ma_dv: 'KT01', don_gia: 2_000_000 },
  { ma_dv: 'PL01', don_gia: 3_000_000 },
  { ma_dv: 'CKS01', don_gia: 1_000_000, cach_ban: 'gioi_thieu_ncc_thu' },
  { ma_dv: 'PL01', don_gia: 500_000, tuy_chon: true },
];

async function baoGiaDaGui(body: Record<string, unknown> = {}, who = 'NV1') {
  const bg = ok(
    await w.call(who, 'POST', '/v1/quotes', {
      body: { khach_hang_id: w.kh.K1, dong: DONG, ...body },
    }),
    201,
  );
  const g = ok(await w.call(who, 'POST', `/v1/quotes/${bg.id}:send`, { version: bg.version }));
  return g.bao_gia as { id: string; version: number; code: string };
}

const accept = (who: string, bg: { id: string; version: number }, body = {}) =>
  w.call(who, 'POST', `/v1/quotes/${bg.id}:accept`, { body, version: bg.version });

const dem = async () => ({
  don: (await w.tdb.db.select().from(donHang)).length,
  hd: (await w.tdb.db.select().from(hopDong)).length,
  dv: (await w.tdb.db.select().from(khDichVu)).length,
  kh: (await w.tdb.db.select().from(khachHang)).length,
});

describe(':accept', () => {
  it('cơ hội → báo giá → khách đồng ý → chấp nhận: dịch vụ định kỳ, đơn, hợp đồng Nháp, cơ hội Thắng', async () => {
    const ch = ok(
      await w.call('NV1', 'POST', '/v1/leads', { body: { khach_hang_id: w.kh.K1 } }),
      201,
    );
    const bg = await baoGiaDaGui({ co_hoi_id: ch.id });
    const kq = ok(await accept('NV1', bg));
    expect(kq).toMatchObject({
      khach_hang_id: w.kh.K1,
      khach_moi: false,
      so_dich_vu_dinh_ky: 1,
      du_an_gan: [],
    });
    expect(kq.so_hop_dong).toBe(`001/${nam}/HĐDV-DNL`);
    expect(kq.bao_gia).toMatchObject({
      trang_thai: 'chap_nhan',
      don_hang_id: kq.don_hang_id,
    });

    const [dv] = await w.tdb.db.select().from(khDichVu).where(eq(khDichVu.khachHangId, w.kh.K1!));
    // Giá riêng của K1 là 1.500.000, báo giá 2.000.000 → ghi mức phí riêng.
    expect(dv).toMatchObject({ maDv: 'KT01', mucPhiRieng: '2000000', trangThai: 'dang_dung' });

    const don = ok(await w.call('NV1', 'GET', `/v1/orders/${kq.don_hang_id}`));
    expect(don).toMatchObject({
      trang_thai: 'moi',
      trang_thai_tt: 'chua_thanh_toan',
      tong_tien_hang: 3_000_000,
      tien_vat: 240_000,
      tong_tien: 3_240_000,
      con_lai: 3_240_000,
      gia_tri_gt: 1_100_000,
      bao_gia_id: bg.id,
      hop_dong_id: kq.hop_dong_id,
      nguoi_phu_trach: w.id.NV1,
    });
    expect(don.dong.map((l: { ma_dv: string; cach_ban: string }) => [l.ma_dv, l.cach_ban])).toEqual(
      [
        ['PL01', 'cong_ty_ban'],
        ['CKS01', 'gioi_thieu_ncc_thu'],
      ],
    );
    expect(don).not.toHaveProperty('loi_nhuan');
    expect(don.dong[0]).not.toHaveProperty('don_gia_nhap');
    const ql = ok(await w.call('QL', 'GET', `/v1/orders/${kq.don_hang_id}`));
    expect(ql.dong[1]).toMatchObject({ doi_tac_code: 'DT001', trang_thai_ncc: 'cho_xu_ly' });

    const hd = ok(await w.call('NV1', 'GET', `/v1/contracts/${kq.hop_dong_id}`));
    expect(hd).toMatchObject({
      trang_thai: 'nhap',
      loai_hd: 'dich_vu_ke_toan',
      gia_tri: 5_400_000,
      tu_ngay: homNay,
      don_hang_id: kq.don_hang_id,
      bao_gia_id: bg.id,
    });
    const lead = ok(await w.call('NV1', 'GET', `/v1/leads/${ch.id}`));
    expect(lead.co_hoi).toMatchObject({ giai_doan: 'thang', don_hang_id: kq.don_hang_id });

    const lai = await accept('NV1', { id: bg.id, version: kq.bao_gia.version });
    expect(lai.status).toBe(409);
    expect(lai.body.code).toBe('bao_gia_da_chap_nhan');
  });

  it('báo giá chưa có khách: tạo khách; trùng MST thì không ghi gì', async () => {
    await w.tdb.db.update(khachHang).set({ mst: '0101234567' }).where(eq(khachHang.id, w.kh.K2!));
    const bg = await baoGiaDaGui({
      khach_hang_id: null,
      ten_khach: 'Công ty Mới',
      mst: '0101234567',
      dong: [{ ma_dv: 'PL01', don_gia: 3_000_000 }],
    });
    const truoc = await dem();
    const trung = await accept('NV1', bg);
    expect(trung.status).toBe(409);
    expect(trung.body.code).toBe('trung_mst');
    expect(await dem()).toEqual(truoc);
    const [cu] = await w.tdb.db.select().from(baoGia).where(eq(baoGia.id, bg.id));
    expect(cu!.trangThai).toBe('da_gui');

    const sua = ok(
      await w.call('NV1', 'PATCH', `/v1/quotes/${bg.id}`, {
        body: { mst: '0109999999' },
        version: bg.version,
      }),
    );
    const kq = ok(await accept('NV1', sua));
    expect(kq).toMatchObject({ khach_moi: true, so_dich_vu_dinh_ky: 0 });
    expect(kq.so_hop_dong).toMatch(/\/HĐPL-DNL$/);
    const [kh] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, kq.khach_hang_id));
    expect(kh).toMatchObject({
      tenDn: 'Công ty Mới',
      mst: '0109999999',
      nvPhuTrach: w.id.NV1,
      trangThai: 'dang_hop_tac',
      kyKeKhaiThue: 'quy',
    });
  });

  it('khách mới dùng kế toán: NV kế toán phải hợp lệ', async () => {
    const bg = await baoGiaDaGui({ dong: [{ ma_dv: 'KT01', don_gia: 1_500_000 }] }, 'TN1');
    const pl = await accept('TN1', bg, { nv_phu_trach: w.id.PL });
    expect(pl.body.code).toBe('nv_ke_toan_sai');
    // Nhân viên không có CV_GIAO: không giao khách ra ngoài nhóm (Trưởng nhóm có CV_GIAO thì được).
    const ngoai = await accept('NV1', bg, { nv_phu_trach: w.id.NV3 });
    expect(ngoai.body.code).toBe('out_of_scope');
    const kq = ok(await accept('TN1', bg, { nv_phu_trach: w.id.NV2 }));
    expect(kq.don_hang_id).toBeNull();
    const [kh] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, w.kh.K1!));
    expect(kh).toMatchObject({ nvPhuTrach: w.id.NV2, truongNhom: w.id.TN1 });
    // Trả lại để các test sau giữ phạm vi của NV1.
    await w.tdb.db
      .update(khachHang)
      .set({ nvPhuTrach: w.id.NV1 })
      .where(eq(khachHang.id, w.kh.K1!));
  });

  it('quyền, phạm vi, trạng thái', async () => {
    const bg = await baoGiaDaGui();
    expect((await accept('NV2', bg)).status).toBe(404);
    expect((await accept('KHA', bg)).status).toBe(403);
    expect((await accept('NV1', { ...bg, version: bg.version + 5 })).body.code).toBe(
      'version_conflict',
    );
    const tc = ok(
      await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:reject`, { body: {}, version: bg.version }),
    );
    expect((await accept('NV1', tc)).body.code).toBe('bao_gia_khong_chap_nhan');
  });

  it('hai lần chấp nhận cùng lúc chỉ tạo một bộ', async () => {
    const bg = await baoGiaDaGui();
    const kq = await Promise.all([accept('NV1', bg), accept('TN1', bg)]);
    expect(kq.map((r) => r.status).sort()).toEqual([200, 409]);
    const hd = await w.tdb.db.select().from(hopDong).where(eq(hopDong.baoGiaId, bg.id));
    const don = await w.tdb.db.select().from(donHang).where(eq(donHang.baoGiaId, bg.id));
    expect([hd.length, don.length]).toEqual([1, 1]);
  });
});

async function donMoi(dong: object[] = [{ ma_dv: 'PL01', don_gia: 1_000_000 }]) {
  return ok(
    await w.call('NV1', 'POST', '/v1/orders', { body: { khach_hang_id: w.kh.K1, dong } }),
    201,
  );
}

const thu = (who: string, id: string, body: object = {}, key?: string) =>
  w.call(who, 'POST', `/v1/orders/${id}/payments`, { body, ...(key ? { key } : {}) });

describe('đơn hàng và thu tiền', () => {
  it('tạo, sửa dòng, ẩn giá nhập', async () => {
    const don = await donMoi([
      { ma_dv: 'KT01', don_gia: 1_000_000, so_luong: 2 },
      { ma_dv: 'PL01', don_gia: 3_000_000, thue_vat: 'kct' },
    ]);
    expect(don).toMatchObject({ code: expect.stringMatching(/^DH\d{6}$/), version: 1 });
    expect(don).toMatchObject({ tong_tien_hang: 5_000_000, tien_vat: 160_000 });
    const sua = ok(
      await w.call('NV1', 'PATCH', `/v1/orders/${don.id}`, {
        body: { dong: [{ id: don.dong[0].id, ma_dv: 'KT01', so_luong: 1 }] },
        version: 1,
      }),
    );
    expect(sua).toMatchObject({ tong_tien_hang: 1_000_000, version: 2 });
    expect(sua.dong).toHaveLength(1);
    const ql = ok(await w.call('QL', 'GET', `/v1/orders/${don.id}`));
    // NV1 không có GIA_NHAP: giá nhập lấy từ danh mục.
    expect(ql).toMatchObject({ tong_gia_nhap: 500_000, loi_nhuan: 500_000 });

    const giaNhap = await w.call('NV1', 'PATCH', `/v1/orders/${don.id}`, {
      body: { ty_le_hh: 10 },
      version: 2,
    });
    expect(giaNhap.status).toBe(403);
    expect((await w.call('NV2', 'GET', `/v1/orders/${don.id}`)).status).toBe(404);
    const ngoai = await w.call('NV1', 'POST', '/v1/orders', {
      body: { khach_hang_id: w.kh.K3, dong: [{ ma_dv: 'PL01' }] },
    });
    expect(ngoai.body.code).toBe('out_of_scope');
  });

  it('thu từng phần, thu đủ, không thu vượt, gửi lại cùng key', async () => {
    const don = await donMoi();
    expect(don.con_lai).toBe(1_080_000);
    const p1 = ok(await thu('NV1', don.id, { so_tien: 80_000 }, 'thu-don-lan-1'), 201);
    const p1b = await thu('NV1', don.id, { so_tien: 80_000 }, 'thu-don-lan-1');
    expect(p1b.headers['idempotency-replayed']).toBe('true');
    expect(p1.phieu).toMatchObject({ loai: 'thu', so_tien: 80_000, hinh_thuc: 'chuyen_khoan' });
    expect(p1.don_hang).toMatchObject({ da_thu: 80_000, trang_thai_tt: 'thanh_toan_mot_phan' });

    expect((await thu('NV1', don.id, { so_tien: 2_000_000 })).body.code).toBe('vuot_so_con_lai');
    expect((await thu('NV1', don.id, { so_tien: 1, ngay: '2099-01-01' })).body.code).toBe(
      'ngay_tuong_lai',
    );
    expect((await thu('NV2', don.id)).status).toBe(404);
    expect((await thu('KHA', don.id)).status).toBe(403);

    const het = ok(await thu('NV1', don.id), 201);
    expect(het.don_hang).toMatchObject({ con_lai: 0, trang_thai_tt: 'da_thanh_toan' });
    expect((await thu('NV1', don.id)).body.code).toBe('don_da_thu_du');
  });

  it('hai người cùng thu hết một đơn: chỉ một phiếu', async () => {
    const don = await donMoi();
    const kq = await Promise.all([thu('NV1', don.id), thu('TN1', don.id), thu('QL', don.id)]);
    expect(kq.map((r) => r.status).sort()).toEqual([201, 400, 400]);
    const phieu = await w.tdb.db
      .select()
      .from(thanhToan)
      .where(and(eq(thanhToan.donHangId, don.id), isNull(thanhToan.deletedAt)));
    expect(phieu.map((p) => p.soTien)).toEqual(['1080000']);
  });

  it('hoàn tiền cần DT_QL và phạm vi khách; hủy đơn đã thu phải hoàn trước', async () => {
    const don = await donMoi();
    ok(await thu('NV1', don.id, { so_tien: 500_000 }), 201);
    const xem = ok(await w.call('NV1', 'GET', `/v1/orders/${don.id}`));
    const huy = await w.call('NV1', 'POST', `/v1/orders/${don.id}:move-status`, {
      body: { trang_thai: 'huy' },
      version: xem.version,
    });
    expect(huy.body.code).toBe('don_da_thu_tien');

    const hoan = (who: string, so_tien: number) =>
      w.call(who, 'POST', `/v1/orders/${don.id}:refund`, { body: { so_tien } });
    expect((await hoan('NV1', 500_000)).status).toBe(403);
    expect((await hoan('QL2', 500_000)).status).toBe(404);
    expect((await hoan('QL', 500_001)).body.code).toBe('so_tien_hoan_khong_hop_le');
    const h = ok(await hoan('QL', 500_000), 201);
    expect(h.phieu).toMatchObject({ loai: 'chi', so_tien: 500_000 });
    expect(h.don_hang).toMatchObject({ da_thu: 0, trang_thai_tt: 'chua_thanh_toan' });

    const hd = ok(
      await w.call('NV1', 'POST', `/v1/orders/${don.id}:create-contract`, { body: {} }),
    );
    expect(hd).toMatchObject({ trang_thai: 'nhap', da_co: false, loai_hd: 'dich_vu_phap_ly_dkkd' });
    const lai = ok(
      await w.call('NV1', 'POST', `/v1/orders/${don.id}:create-contract`, { body: {} }),
    );
    expect(lai).toMatchObject({ id: hd.id, da_co: true });

    const truoc = ok(await w.call('NV1', 'GET', `/v1/orders/${don.id}`));
    const daHuy = ok(
      await w.call('NV1', 'POST', `/v1/orders/${don.id}:move-status`, {
        body: { trang_thai: 'huy' },
        version: truoc.version,
      }),
    );
    expect(daHuy).toMatchObject({ trang_thai: 'huy', con_lai: 0 });
    expect(ok(await w.call('NV1', 'GET', `/v1/contracts/${hd.id}`)).trang_thai).toBe('thanh_ly');
    const moLai = await w.call('NV1', 'POST', `/v1/orders/${don.id}:move-status`, {
      body: { trang_thai: 'moi' },
      version: daHuy.version,
    });
    expect(moLai.body.code).toBe('don_da_huy');
    expect((await thu('NV1', don.id)).body.code).toBe('don_da_huy');
  });
});

describe('dự án hoàn thành thì đơn hoàn thành (da_onDoneDon_)', () => {
  it('đơn hoàn thành khi mọi dự án của đơn đã xong', async () => {
    const don = await donMoi();
    const tao = (body: object) =>
      w.call('TN1', 'POST', '/v1/projects', {
        body: {
          khach_hang_id: w.kh.K1,
          loai_da: 'Thành lập doanh nghiệp',
          don_hang_id: don.id,
          sinh_viec: false,
          ...body,
        },
      });
    const a = ok(await tao({}), 201);
    const b = ok(await tao({ ten_da: 'Dự án phụ' }), 201);
    const xong = (da: { id: string; version: number }) =>
      w.call('TN1', 'POST', `/v1/projects/${da.id}:move-status`, {
        body: { trang_thai: 'hoan_thanh' },
        version: da.version,
      });
    ok(await xong(a));
    expect(ok(await w.call('NV1', 'GET', `/v1/orders/${don.id}`)).trang_thai).toBe('moi');
    ok(await xong(b));
    const sau = ok(await w.call('NV1', 'GET', `/v1/orders/${don.id}`));
    expect(sau).toMatchObject({ trang_thai: 'hoan_thanh', ngay_giao: homNay });
    const tb = ok(await w.call('NV1', 'GET', '/v1/notifications?chua_doc=true'));
    expect(tb.rows.map((t: { link: string }) => t.link)).toContain(`orders/${don.id}`);
  });

  it('còn dịch vụ pháp lý chưa có dự án thì chỉ nhắc', async () => {
    const don = await donMoi([
      { ma_dv: 'PL01', don_gia: 1 },
      { ma_dv: 'PL01', don_gia: 2 },
    ]);
    const da = ok(
      await w.call('TN1', 'POST', '/v1/projects', {
        body: {
          khach_hang_id: w.kh.K1,
          loai_da: 'Khác',
          don_hang_id: don.id,
          sinh_viec: false,
        },
      }),
      201,
    );
    // Dự án chỉ nhận một dòng.
    await w.tdb.db.execute(
      `delete from ops.du_an_dong_don where du_an_id = '${da.id}' and stt = 2`,
    );
    ok(
      await w.call('TN1', 'POST', `/v1/projects/${da.id}:move-status`, {
        body: { trang_thai: 'hoan_thanh' },
        version: da.version,
      }),
    );
    expect(ok(await w.call('NV1', 'GET', `/v1/orders/${don.id}`)).trang_thai).toBe('moi');
  });
});

describe('luồng đầu cuối', () => {
  it('cơ hội → báo giá → khách duyệt → chấp nhận → thu tiền → dự án hoàn thành', async () => {
    const ch = ok(
      await w.call('NV1', 'POST', '/v1/leads', { body: { khach_hang_id: w.kh.K1 } }),
      201,
    );
    const bg = await baoGiaDaGui({
      co_hoi_id: ch.id,
      dong: [{ ma_dv: 'PL01', don_gia: 3_000_000 }],
    });
    const g = ok(await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:send`, { version: bg.version }));
    const token = (g.link as string).split('/bao-gia/')[1]!;
    const pub = ok(await w.call(null, 'GET', `/v1/public/quotes/${token}`));
    ok(
      await w.call(null, 'POST', `/v1/public/quotes/${token}:decide`, {
        key: null,
        body: { quyet_dinh: 'dong_y', ten: 'Anh Bình', version: pub.version },
      }),
    );
    const xem = ok(await w.call('NV1', 'GET', `/v1/quotes/${bg.id}`));
    expect(xem.trang_thai).toBe('khach_dong_y');
    const kq = ok(await accept('NV1', xem));

    ok(await thu('NV1', kq.don_hang_id), 201);
    const da = ok(
      await w.call('TN1', 'POST', '/v1/projects', {
        body: {
          khach_hang_id: w.kh.K1,
          loai_da: 'Thành lập doanh nghiệp',
          don_hang_id: kq.don_hang_id,
          bao_gia_id: bg.id,
          co_hoi_id: ch.id,
        },
      }),
      201,
    );
    const viec = ok(await w.call('TN1', 'GET', `/v1/tasks?du_an_id=${da.id}`));
    for (const v of [...viec.rows].sort((a, b) => a.code.localeCompare(b.code))) {
      const ct = ok(await w.call('TN1', 'GET', `/v1/tasks/${v.id}`));
      for (const m of ct.checklist) {
        ok(
          await w.call('TN1', 'POST', `/v1/tasks/${v.id}/checklist/${m.id}:check`, {
            body: { xong: true },
          }),
        );
      }
      const moi = ok(await w.call('TN1', 'GET', `/v1/tasks/${v.id}`));
      ok(
        await w.call('TN1', 'POST', `/v1/tasks/${v.id}:move-status`, {
          body: { trang_thai: 'hoan_thanh' },
          version: moi.version,
        }),
      );
    }
    const daMoi = ok(await w.call('TN1', 'GET', `/v1/projects/${da.id}`));
    expect(daMoi.tien_do).toBe(100);
    ok(
      await w.call('TN1', 'POST', `/v1/projects/${da.id}:move-status`, {
        body: { trang_thai: 'hoan_thanh' },
        version: daMoi.version,
      }),
    );
    const don = ok(await w.call('NV1', 'GET', `/v1/orders/${kq.don_hang_id}`));
    expect(don).toMatchObject({
      trang_thai: 'hoan_thanh',
      trang_thai_tt: 'da_thanh_toan',
      con_lai: 0,
    });
    const lead = ok(await w.call('NV1', 'GET', `/v1/leads/${ch.id}`));
    expect(lead.co_hoi.giai_doan).toBe('thang');
  });
});

describe('sửa sau review', () => {
  it(':accept không nhận trưởng nhóm không phải nhân viên', async () => {
    const bg = await baoGiaDaGui({ dong: [{ ma_dv: 'KT01', don_gia: 1_000_000 }] }, 'TN1');
    const r = await accept('TN1', bg, { nv_phu_trach: w.id.NV2, truong_nhom: w.id.KHA });
    expect(r.status).toBe(400);
    const [kh] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, w.kh.K1!));
    expect(kh!.nvPhuTrach).toBe(w.id.NV1);
  });

  it('nhân viên mảng Pháp lý lập được hợp đồng kế toán từ đơn của mình', async () => {
    const k4 = await createKhachHang(w.tdb.db, { code: 'KH9004', nvPhapLy: w.id.PL });
    const don = ok(
      await w.call('PL', 'POST', '/v1/orders', {
        body: { khach_hang_id: k4, dong: [{ ma_dv: 'PL01' }, { ma_dv: 'KT01' }] },
      }),
      201,
    );
    const hd = ok(await w.call('PL', 'POST', `/v1/orders/${don.id}:create-contract`, { body: {} }));
    expect(hd).toMatchObject({ loai_hd: 'dich_vu_ke_toan', da_co: false });
  });

  it('sửa dòng không gửi ngày hết hạn thì giữ ngày đang lưu', async () => {
    const don = await donMoi([{ ma_dv: 'PL01', don_gia: 1000, ngay_het_han: '2027-06-30' }]);
    const sua = ok(
      await w.call('NV1', 'PATCH', `/v1/orders/${don.id}`, {
        body: { dong: [{ id: don.dong[0].id, ma_dv: 'PL01', so_luong: 2 }] },
        version: don.version,
      }),
    );
    expect(sua.dong[0]).toMatchObject({ ngay_het_han: '2027-06-30', thanh_tien: 2000 });
  });

  it('đơn cũ mất khách: không ghi dòng, không thu tiền', async () => {
    const [d] = await w.tdb.db
      .insert(donHang)
      .values({ code: 'DH-T1', trangThai: 'moi' })
      .returning();
    const sua = await w.call('AD', 'PATCH', `/v1/orders/${d!.id}`, {
      body: { dong: [{ ma_dv: 'PL01' }] },
      version: d!.version,
    });
    expect(sua.body.code).toBe('don_chua_co_khach');
    expect((await thu('AD', d!.id, { so_tien: 1 })).status).toBeGreaterThanOrEqual(400);
  });

  it('báo giá không nhận mã dịch vụ ngoài danh mục', async () => {
    const r = await w.call('NV1', 'POST', '/v1/quotes', {
      body: { khach_hang_id: w.kh.K1, dong: [{ ma_dv: 'XYZ', don_gia: 1 }] },
    });
    expect(r.status).toBe(400);
  });
});

describe('mức hoa hồng NCC mặc định (S90, Sales.js:don_save_)', () => {
  const lap = async () => {
    const don = ok(
      await w.call('NV1', 'POST', '/v1/orders', {
        body: {
          khach_hang_id: w.kh.K1,
          dong: [{ ma_dv: 'CKS01', don_gia: 1_000_000, cach_ban: 'gioi_thieu_ncc_thu' }],
        },
      }),
      201,
    );
    return ok(await w.call('QL', 'GET', `/v1/orders/${don.id}`)).dong[0] as {
      hhncc_muc: string | null;
      hhncc: number;
    };
  };

  it('dịch vụ không khai thì lấy của đối tác; dịch vụ có khai thì thắng đối tác', async () => {
    await w.tdb.db.insert(doiTac).values({ code: 'DT001', tenDt: 'NCC Thử', hhGioiThieu: '7%' });
    expect(await lap()).toMatchObject({ hhncc_muc: '7%', hhncc: 70_000 });

    await w.tdb.db.update(dichVu).set({ hhGioiThieu: '10%' }).where(eq(dichVu.code, 'G0004'));
    expect(await lap()).toMatchObject({ hhncc_muc: '10%', hhncc: 100_000 });
  });
});
