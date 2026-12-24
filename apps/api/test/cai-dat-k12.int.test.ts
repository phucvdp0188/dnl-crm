/** S53 (K12): sửa ma trận quyền, dịch vụ & giá, mẫu dự án, phân mảng, liên kết tài khoản, xem nhật ký. */
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { cau_hinh_mang, dat_cau_hinh_mang, MANG_MAC_DINH, thuoc_mang } from '@dnl/domain';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  auditLog,
  doiTac as doiTacTable,
  mangNghiepVu,
  rolePermissions,
  roles,
} from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
beforeAll(async () => {
  w = await createCrmWorld();
});
afterAll(() => w?.close());

const loi = (res: Res, status: number, code?: string) => {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  if (code) expect(res.body.code).toBe(code);
};
const coQuyen = async (who: string, ma: string) =>
  ((await w.call(who, 'GET', '/v1/me')).body.permissions as string[]).includes(ma);
const dat = (who: string, ma: string, vaiTro: string, co: boolean) =>
  w.call(who, 'PUT', `/v1/permission-matrix/${ma}/${vaiTro}`, { body: { co } });

describe('ma trận quyền: chỉ Admin sửa, hiệu lực ngay, có nhật ký', () => {
  it('GET có cờ khoa, mac_dinh và khớp hợp đồng', async () => {
    const r = await w.call('AD', 'GET', '/v1/permission-matrix');
    expectSchema('PermissionMatrix', r, 200);
    const nd = r.body.quyen.find((q: { ma: string }) => q.ma === 'ND_QL');
    expect(nd.vai_tro).toEqual(['AD']);
    expect(nd.khoa).toEqual(expect.arrayContaining(['NV', 'TN', 'QL', 'AD', 'KH', 'NCC']));
    const cv = r.body.quyen.find((q: { ma: string }) => q.ma === 'KH_XEM');
    expect(cv.khoa).toEqual(['NCC']);
    expect(cv.mac_dinh).toEqual(expect.arrayContaining(['NV', 'AD', 'KH']));
  });

  it('không phải Admin: 403, kể cả khi ma trận lỡ cấp CAIDAT cho vai trò đó', async () => {
    for (const who of ['QL', 'TN1', 'NV1', 'KHA', 'NCC']) {
      expect((await dat(who, 'CO_HOI', 'NV', false)).status, who).toBe(403);
    }
    expect((await dat('AD', 'CO_HOI', 'NV', false)).status).toBe(200);
    expect((await dat('AD', 'CO_HOI', 'NV', true)).status).toBe(200);
    // Giả lập ma trận bị lệch (ví dụ sửa tay trong DB): QL có CAIDAT vẫn không sửa được ma trận.
    const [ql] = await w.tdb.db.select().from(roles).where(eq(roles.code, 'QL'));
    await w.tdb.db
      .insert(rolePermissions)
      .values({ roleId: ql!.id, permissionCode: 'CAIDAT' })
      .onConflictDoNothing();
    try {
      expect((await w.call('QL', 'GET', '/v1/permission-matrix')).status).toBe(200);
      loi(await dat('QL', 'CO_HOI', 'NV', false), 403, 'chi_admin');
      loi(await dat('QL', 'ND_QL', 'QL', true), 403, 'chi_admin');
      loi(await dat('QL', 'CAIDAT', 'QL', true), 403, 'chi_admin');
    } finally {
      await w.tdb.db
        .delete(rolePermissions)
        .where(
          and(eq(rolePermissions.roleId, ql!.id), eq(rolePermissions.permissionCode, 'CAIDAT')),
        );
    }
    expect(
      (await w.call(null, 'PUT', '/v1/permission-matrix/KH_XEM/NV', { body: { co: true } })).status,
    ).toBe(401);
  });

  it('có hiệu lực ngay ở request kế tiếp và ghi nhật ký trước/sau', async () => {
    expect(await coQuyen('NV1', 'KH_SUA')).toBe(false);
    const r = await dat('AD', 'KH_SUA', 'NV', true);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expectSchema('PermissionCell', r, 200);
    expect(await coQuyen('NV1', 'KH_SUA')).toBe(true);
    // Đặt lại cùng giá trị: không ghi thêm nhật ký.
    expect((await dat('AD', 'KH_SUA', 'NV', true)).status).toBe(200);
    expect((await dat('AD', 'KH_SUA', 'NV', false)).status).toBe(200);
    expect(await coQuyen('NV1', 'KH_SUA')).toBe(false);
    const nk = await w.tdb.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'role.quyen'), eq(auditLog.entityId, 'NV:KH_SUA')));
    expect(nk).toHaveLength(2);
    expect(nk[0]!.before).toEqual({ vai_tro: 'NV', ma: 'KH_SUA', co: false });
    expect(nk[0]!.after).toEqual({ vai_tro: 'NV', ma: 'KH_SUA', co: true });
  });

  it('chống leo thang: ND_QL, CAIDAT chỉ của Admin; Admin không tự khóa; khách, NCC bị chặn', async () => {
    for (const vt of ['NV', 'TN', 'QL', 'KH']) {
      loi(await dat('AD', 'ND_QL', vt, true), 400, 'ma_tran_khong_hop_le');
      loi(await dat('AD', 'CAIDAT', vt, true), 400, 'ma_tran_khong_hop_le');
    }
    loi(await dat('AD', 'ND_QL', 'AD', false), 400, 'ma_tran_khong_hop_le');
    loi(await dat('AD', 'CAIDAT', 'AD', false), 400, 'ma_tran_khong_hop_le');
    for (const ma of ['CN_THU', 'KH_SUA', 'GIA_NHAP', 'HD_SUA', 'CAIDAT']) {
      loi(await dat('AD', ma, 'KH', true), 400, 'ma_tran_khong_hop_le');
    }
    loi(await dat('AD', 'KH_XEM', 'NCC', true), 400, 'ma_tran_khong_hop_le');
    loi(await dat('AD', 'KH_XEM', 'NCC', false), 400, 'ma_tran_khong_hop_le');
    expect((await dat('AD', 'KH_XEM', 'KH', false)).status).toBe(200);
    expect(await coQuyen('KHA', 'KH_XEM')).toBe(false);
    expect((await dat('AD', 'KH_XEM', 'KH', true)).status).toBe(200);
    expect(await coQuyen('KHA', 'KH_XEM')).toBe(true);
    loi(await dat('AD', 'KHONG_CO', 'NV', true), 404);
    loi(await dat('AD', 'KH_XEM', 'XX', true), 404);
    expect(await coQuyen('AD', 'ND_QL')).toBe(true);
    expect(await coQuyen('QL', 'ND_QL')).toBe(false);
    const r = await w.call('AD', 'PUT', '/v1/permission-matrix/KH_XEM/NV', {
      body: { co: true, them: 1 },
    });
    expect(r.status).toBe(400);
  });

  it('thu quyền của vai trò có hiệu lực ngay với người đang đăng nhập', async () => {
    expect((await w.call('TN1', 'GET', '/v1/customers')).status).toBe(200);
    expect((await dat('AD', 'KH_XEM', 'TN', false)).status).toBe(200);
    expect((await w.call('TN1', 'GET', '/v1/customers')).status).toBe(403);
    expect((await dat('AD', 'KH_XEM', 'TN', true)).status).toBe(200);
    expect((await w.call('TN1', 'GET', '/v1/customers')).status).toBe(200);
  });
});

describe('xem nhật ký', () => {
  it('chỉ Admin; lọc, phân trang, không lộ bí mật', async () => {
    for (const who of ['QL', 'TN1', 'NV1', 'KHA', 'NCC']) {
      expect((await w.call(who, 'GET', '/v1/audit-log')).status, who).toBe(403);
    }
    expect((await w.call(null, 'GET', '/v1/audit-log')).status).toBe(401);
    const p1 = await w.call('AD', 'GET', '/v1/audit-log?action=role.&limit=1');
    expectSchema('AuditLogPage', p1, 200);
    expect(p1.body.rows).toHaveLength(1);
    expect(p1.body.rows[0].action).toBe('role.quyen');
    expect(p1.body.next_cursor).not.toBeNull();
    const p2 = await w.call(
      'AD',
      'GET',
      `/v1/audit-log?action=role.&limit=1&cursor=${p1.body.next_cursor}`,
    );
    expect(p2.body.rows[0].id).toBeLessThan(p1.body.rows[0].id);
    const loc = await w.call('AD', 'GET', '/v1/audit-log?entity_id=NV:KH_SUA&actor=ad');
    expect(loc.body.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(loc.body)).not.toMatch(/password|hash/i);
    expect((await w.call('AD', 'GET', '/v1/audit-log?cursor=abc')).status).toBe(400);
    expect((await w.call('AD', 'GET', '/v1/audit-log?tu=hom-qua')).status).toBe(400);
  });
});

describe('dịch vụ & giá', () => {
  const moi = (ma: string, v: Record<string, unknown> = {}) => ({
    ma_dv: ma,
    ten_dv: `Dịch vụ ${ma}`,
    nhom_dv: 'ke_toan',
    cach_tinh_phi: 'co_dinh',
    chu_ky_thu: 'thang',
    don_gia: 1_000_000,
    ...v,
  });

  it('chỉ CAIDAT ghi; thêm, sửa, trùng, ngừng, xóa mềm, nhật ký', async () => {
    for (const who of ['QL', 'TN1', 'NV1', 'KHA']) {
      expect((await w.call(who, 'POST', '/v1/services', { body: moi('X1') })).status, who).toBe(
        403,
      );
    }
    const a = await w.call('AD', 'POST', '/v1/services', {
      body: moi('DVK1', { thue_vat_ban: 'vat_10', dvt: 'tháng' }),
    });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expectSchema('ServiceAdmin', a, 201);
    expect(a.body).toMatchObject({
      ma_dv: 'DVK1',
      don_gia: 1_000_000,
      kich_hoat: true,
      version: 1,
    });
    expect(a.headers.etag).toBe('"1"');
    loi(await w.call('AD', 'POST', '/v1/services', { body: moi('DVK1') }), 409, 'trung_dich_vu');
    expect(
      (await w.call('AD', 'POST', '/v1/services', { body: moi('DVK2', { nhom_dv: 'khong-co' }) }))
        .status,
    ).toBe(400);
    expect(
      (await w.call('AD', 'POST', '/v1/services', { body: moi('DVK2', { tg_tu: 5, tg_den: 2 }) }))
        .status,
    ).toBe(400);
    expect(
      (await w.call('AD', 'POST', '/v1/services', { body: moi('DVK2', { khong_co: 1 }) })).status,
    ).toBe(400);

    const url = `/v1/services/${a.body.id}`;
    expect((await w.call('AD', 'PATCH', url, { body: { don_gia: 2 } })).status).toBe(428);
    expect((await w.call('AD', 'PATCH', url, { body: { ma_dv: 'DOI' }, version: 1 })).status).toBe(
      400,
    );
    const s = await w.call('AD', 'PATCH', url, { body: { don_gia: 1_500_000 }, version: 1 });
    expect(s.status, JSON.stringify(s.body)).toBe(200);
    expect(s.body).toMatchObject({ don_gia: 1_500_000, ten_dv: 'Dịch vụ DVK1', version: 2 });
    loi(
      await w.call('AD', 'PATCH', url, { body: { don_gia: 1 }, version: 1 }),
      409,
      'version_conflict',
    );

    const ds = async (who: string, q = '') => w.call(who, 'GET', `/v1/services${q}`);
    expect((await ds('NV1')).body.rows.some((r: { ma_dv: string }) => r.ma_dv === 'DVK1')).toBe(
      true,
    );
    expect((await ds('NV1', '?quan_ly=true')).status).toBe(403);
    expect((await ds('KHA')).status).toBe(403);
    expect((await ds('KHA', '?quan_ly=true')).status).toBe(403);
    const ql = await ds('AD', '?quan_ly=true&q=DVK1');
    expect(ql.body.rows).toHaveLength(1);
    expect(ql.body.rows[0].don_gia).toBe(1_500_000);

    const ng = await w.call('AD', 'PATCH', url, { body: { kich_hoat: false }, version: 2 });
    expect(ng.status).toBe(200);
    expect((await ds('NV1')).body.rows.some((r: { ma_dv: string }) => r.ma_dv === 'DVK1')).toBe(
      false,
    );
    expect((await ds('AD', '?quan_ly=true&kich_hoat=false&q=DVK1')).body.rows).toHaveLength(1);

    expect((await w.call('AD', 'DELETE', url, { version: 3 })).status).toBe(204);
    expect((await ds('AD', '?quan_ly=true&q=DVK1')).body.rows).toHaveLength(0);
    expect((await w.call('AD', 'DELETE', url, { version: 4 })).status).toBe(404);
    const nk = await w.tdb.db.select().from(auditLog).where(eq(auditLog.entityId, a.body.id));
    expect(nk.map((n) => n.action).sort()).toEqual([
      'dich_vu.sua',
      'dich_vu.sua',
      'dich_vu.tao',
      'dich_vu.xoa',
    ]);
  });

  it('giá riêng khách cần thêm KH_PHI; giá cũ trên báo giá đã lập không đổi', async () => {
    const r = await w.call('AD', 'POST', '/v1/services', {
      body: moi('DVR1', { khach_hang_id: w.kh.K1, don_gia: 900_000 }),
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.khach_hang_id).toBe(w.kh.K1);
    // Thu KH_PHI của Admin (quyền riêng): không còn sửa, xóa, hay thấy dòng giá riêng.
    expect(
      (
        await w.call('AD', 'PUT', `/v1/user-accounts/${w.id.AD}/permissions/KH_PHI`, {
          body: { hieu_luc: 'thu_hoi' },
        })
      ).status,
    ).toBe(200);
    try {
      loi(
        await w.call('AD', 'POST', '/v1/services', {
          body: moi('DVR2', { khach_hang_id: w.kh.K1 }),
        }),
        403,
      );
      loi(
        await w.call('AD', 'PATCH', `/v1/services/${r.body.id}`, {
          body: { don_gia: 1 },
          version: 1,
        }),
        403,
      );
      loi(await w.call('AD', 'DELETE', `/v1/services/${r.body.id}`, { version: 1 }), 403);
      const ql = await w.call('AD', 'GET', '/v1/services?quan_ly=true&q=DVR1');
      expect(ql.body.rows).toHaveLength(0);
    } finally {
      await w.call('AD', 'PUT', `/v1/user-accounts/${w.id.AD}/permissions/KH_PHI`, {
        body: { hieu_luc: null },
      });
    }
    loi(
      await w.call('AD', 'POST', '/v1/services', {
        body: moi('DVR3', { khach_hang_id: randomUUID() }),
      }),
      404,
    );
    // Báo giá đã lập giữ giá lúc lập dù bảng giá đổi sau đó.
    const g = await w.call('AD', 'POST', '/v1/services', {
      body: moi('DVG1', { don_gia: 700_000 }),
    });
    const bg = await w.call('NV1', 'POST', '/v1/quotes', {
      body: { khach_hang_id: w.kh.K1, dong: [{ ma_dv: 'DVG1', don_gia: 700_000 }] },
    });
    expect(bg.status, JSON.stringify(bg.body)).toBe(201);
    expect(
      (
        await w.call('AD', 'PATCH', `/v1/services/${g.body.id}`, {
          body: { don_gia: 5_000_000 },
          version: 1,
        })
      ).status,
    ).toBe(200);
    const sau = await w.call('NV1', 'GET', `/v1/quotes/${bg.body.id}`);
    expect(sau.body.tong_truoc_thue).toBe(700_000);
  });
});

describe('mẫu dự án', () => {
  const buoc = (loai: string, thu_tu: number, v: Record<string, unknown> = {}) => ({
    loai_da: loai,
    thu_tu,
    ten_viec: `Bước ${thu_tu}`,
    so_ngay: 3,
    ...v,
  });
  it('CRUD, kiểm sau_buoc (bước lạ, vòng), trùng thứ tự, xóa bước đang được chờ', async () => {
    for (const who of ['QL', 'NV1']) {
      expect(
        (await w.call(who, 'POST', '/v1/project-templates', { body: buoc('LoaiTest', 1) })).status,
      ).toBe(403);
      expect((await w.call(who, 'GET', '/v1/project-templates/all')).status).toBe(403);
    }
    const b1 = await w.call('AD', 'POST', '/v1/project-templates', {
      body: buoc('LoaiTest', 1, {
        checklist: ['Thu hồ sơ', 'Kiểm tra'],
        giao_cho: 'quan_ly_du_an',
      }),
    });
    expect(b1.status, JSON.stringify(b1.body)).toBe(201);
    expectSchema('ProjectTemplateAdmin', b1, 201);
    const b2 = await w.call('AD', 'POST', '/v1/project-templates', {
      body: buoc('LoaiTest', 2, { sau_buoc: '1' }),
    });
    expect(b2.status).toBe(201);
    loi(
      await w.call('AD', 'POST', '/v1/project-templates', { body: buoc('LoaiTest', 2) }),
      409,
      'trung_thu_tu',
    );
    loi(
      await w.call('AD', 'POST', '/v1/project-templates', {
        body: buoc('LoaiTest', 3, { sau_buoc: '9' }),
      }),
      400,
      'sau_buoc_sai',
    );
    // Vòng: bước 1 chờ bước 2 trong khi bước 2 đang chờ bước 1.
    loi(
      await w.call('AD', 'PATCH', `/v1/project-templates/${b1.body.id}`, {
        body: { sau_buoc: '2' },
        version: 1,
      }),
      400,
      'sau_buoc_vong',
    );
    loi(
      await w.call('AD', 'DELETE', `/v1/project-templates/${b1.body.id}`, { version: 1 }),
      409,
      'buoc_dang_duoc_cho',
    );
    expect(
      (await w.call('AD', 'DELETE', `/v1/project-templates/${b2.body.id}`, { version: 1 })).status,
    ).toBe(204);
    expect(
      (await w.call('AD', 'DELETE', `/v1/project-templates/${b1.body.id}`, { version: 1 })).status,
    ).toBe(204);
    const ngung = await w.call('AD', 'POST', '/v1/project-templates', {
      body: buoc('LoaiNgung', 1, { kich_hoat: false }),
    });
    expect(ngung.status).toBe(201);
    const ds = await w.call('AD', 'GET', '/v1/project-templates/all');
    expect(ds.body.rows.some((r: { loai_da: string }) => r.loai_da === 'LoaiNgung')).toBe(true);
    const congKhai = await w.call('AD', 'GET', '/v1/project-templates');
    expect(congKhai.body.rows.some((r: { loai_da: string }) => r.loai_da === 'LoaiNgung')).toBe(
      false,
    );
  });
});

describe('phân mảng', () => {
  beforeEach(async () => {
    await w.tdb.db.delete(mangNghiepVu);
    dat_cau_hinh_mang(null);
  });
  const luu = (who: string, loai: string, body: object, version: number) =>
    w.call(who, 'PUT', `/v1/business-areas/${loai}`, { body, version });

  it('chưa tùy chỉnh thì trả mặc định; chỉ CAIDAT', async () => {
    for (const who of ['QL', 'NV1', 'KHA']) {
      expect((await w.call(who, 'GET', '/v1/business-areas')).status, who).toBe(403);
    }
    const r = await w.call('AD', 'GET', '/v1/business-areas');
    expectSchema('BusinessAreaList', r, 200);
    expect(r.body.nguon).toBe('mac_dinh');
    const nhom = r.body.rows.find((x: { loai: string }) => x.loai === 'NhomDV');
    expect(nhom.ke_toan).toEqual([...MANG_MAC_DINH.NhomDV.ke_toan]);
    expect(nhom.version).toBe(1);
  });

  it('lần ghi đầu chép mặc định, giá trị lạ bị từ chối, version và hiệu lực ngay', async () => {
    loi(
      await luu('AD', 'NhomDV', { ke_toan: ['khong-co'], phap_ly: [] }, 1),
      400,
      'gia_tri_khong_hop_le',
    );
    expect((await luu('AD', 'Khac', { ke_toan: [], phap_ly: [] }, 1)).status).toBe(404);
    expect(
      (
        await w.call('AD', 'PUT', '/v1/business-areas/NhomDV', {
          body: { ke_toan: [], phap_ly: [] },
        })
      ).status,
    ).toBe(428);
    const r = await luu(
      'AD',
      'NhomDV',
      { ke_toan: ['ke_toan', 'thue'], phap_ly: ['phap_ly', 'bao_hiem'] },
      1,
    );
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expectSchema('BusinessArea', r, 200);
    expect(r.body.version).toBe(2);
    // Loại khác giữ mặc định, không thành "dùng chung".
    const ds = await w.call('AD', 'GET', '/v1/business-areas');
    expect(ds.body.nguon).toBe('tuy_chinh');
    expect(ds.body.rows.find((x: { loai: string }) => x.loai === 'LoaiDA').ke_toan).toEqual([
      ...MANG_MAC_DINH.LoaiDA.ke_toan,
    ]);
    // Hiệu lực ngay trong bộ nhớ của tiến trình.
    expect(cau_hinh_mang().NhomDV.phap_ly).toEqual(['phap_ly', 'bao_hiem']);
    loi(await luu('AD', 'NhomDV', { ke_toan: [], phap_ly: [] }, 1), 409, 'version_conflict');
    const trong = await luu('AD', 'DanhMucCV', { ke_toan: [], phap_ly: [] }, 1);
    expect(trong.status).toBe(200);
    const nk = await w.tdb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'cai_dat.phan_mang'));
    expect(nk.length).toBeGreaterThanOrEqual(2);
  });

  it('danh sách rỗng một mảng không làm hỏng truy vấn phạm vi (không sinh "in ()")', async () => {
    expect((await luu('AD', 'NhomDV', { ke_toan: [], phap_ly: [] }, 1)).status).toBe(200);
    expect((await luu('AD', 'LoaiHD', { ke_toan: [], phap_ly: [] }, 1)).status).toBe(200);
    expect((await luu('AD', 'LoaiDA', { ke_toan: [], phap_ly: [] }, 1)).status).toBe(200);
    expect((await luu('AD', 'DanhMucCV', { ke_toan: [], phap_ly: [] }, 1)).status).toBe(200);
    for (const who of ['KE', 'PL']) {
      for (const url of [
        '/v1/quotes',
        '/v1/contracts',
        '/v1/projects',
        '/v1/tasks',
        '/v1/orders',
        '/v1/overview',
      ]) {
        const r = await w.call(who, 'GET', url);
        expect(r.status, `${who} ${url} ${JSON.stringify(r.body)}`).toBeLessThan(500);
      }
    }
  });

  it('đổi phân mảng đổi quy tắc nhìn thấy (thuoc_mang) ngay', async () => {
    const pl = 'dich_vu_phap_ly_dkkd';
    expect(thuoc_mang('ke_toan', 'LoaiHD', pl)).toBe(false);
    expect(
      (await luu('AD', 'LoaiHD', { ke_toan: ['dich_vu_ke_toan'], phap_ly: [] }, 1)).status,
    ).toBe(200);
    // Không còn gán cho mảng nào: dùng chung, mảng Kế toán thấy.
    expect(thuoc_mang('ke_toan', 'LoaiHD', pl)).toBe(true);
    expect(thuoc_mang('phap_ly', 'LoaiHD', 'dich_vu_ke_toan')).toBe(false);
  });
});

describe('liên kết tài khoản khách, nhà cung cấp', () => {
  const tao = (body: object) => w.call('AD', 'POST', '/v1/user-accounts', { body });
  const dangNhap = async (username: string, matKhau: string) => {
    const r = await w.app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      headers: {
        'x-forwarded-for': `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
      },
      payload: { username, password: matKhau },
    });
    return r;
  };

  it('tạo tài khoản khách bắt buộc gắn DN, NCC bắt buộc gắn đối tác, nhân viên cấm gắn', async () => {
    loi(await tao({ username: 'khach.moi', ho_ten: 'Khách mới', vai_tro: 'KH' }), 400);
    loi(
      await tao({
        username: 'khach.moi',
        ho_ten: 'Khách mới',
        vai_tro: 'KH',
        khach_hang_id: w.kh.K2,
        doi_tac_id: randomUUID(),
      }),
      400,
    );
    loi(await tao({ username: 'ncc.moi', ho_ten: 'NCC mới', vai_tro: 'NCC' }), 400);
    loi(
      await tao({ username: 'nv.moi', ho_ten: 'NV mới', vai_tro: 'NV', khach_hang_id: w.kh.K2 }),
      400,
    );
    loi(
      await tao({
        username: 'khach.moi',
        ho_ten: 'Khách mới',
        vai_tro: 'KH',
        khach_hang_id: randomUUID(),
      }),
      400,
      'khach_khong_ton_tai',
    );
    loi(
      await tao({
        username: 'khach.moi',
        ho_ten: 'Khách mới',
        vai_tro: 'KH',
        khach_hang_id: w.kh.K2,
        mang: 'ke_toan',
      }),
      400,
    );
    const k = await tao({
      username: 'khach.moi',
      ho_ten: 'Khách mới',
      vai_tro: 'KH',
      khach_hang_id: w.kh.K2,
    });
    expect(k.status, JSON.stringify(k.body)).toBe(201);
    expectSchema('UserAccountSecret', k, 201);
    expect(k.body.user).toMatchObject({
      vai_tro: 'KH',
      khach_hang_id: w.kh.K2,
      doi_tac_id: null,
      mang: 'tat_ca',
    });
    // Đối tác phải có thật.
    loi(
      await tao({ username: 'ncc.moi', ho_ten: 'NCC mới', vai_tro: 'NCC', doi_tac_id: randomUUID() }), // prettier-ignore
      400,
      'doi_tac_khong_ton_tai',
    );
    const [dt] = await w.tdb.db
      .insert(doiTacTable)
      .values({ code: 'DT001', tenDt: 'Đối tác Thử' })
      .returning({ id: doiTacTable.id });
    const doiTac = dt!.id;
    const n = await tao({
      username: 'ncc.moi',
      ho_ten: 'NCC mới',
      vai_tro: 'NCC',
      doi_tac_id: doiTac,
    });
    expect(n.status, JSON.stringify(n.body)).toBe(201);
    expect(n.body.user.doi_tac_id).toBe(doiTac);
    // Người không có ND_QL không tạo được tài khoản khách.
    expect(
      (
        await w.call('QL', 'POST', '/v1/user-accounts', {
          body: { username: 'x.y.z', ho_ten: 'X', vai_tro: 'KH', khach_hang_id: w.kh.K2 },
        })
      ).status,
    ).toBe(403);

    // Tài khoản khách chỉ thấy đúng DN được gắn.
    const dn = await dangNhap('khach.moi', k.body.mat_khau_tam);
    expect(dn.statusCode, dn.body).toBe(200);
    const me = await w.app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${dn.json().access_token}` },
    });
    expect(me.json().khach_hang_id).toBe(w.kh.K2);
    const loc = await w.call('AD', 'GET', `/v1/user-accounts?khach_hang_id=${w.kh.K2}`);
    expect(loc.body.rows.map((r: { username: string }) => r.username)).toContain('khach.moi');
  });

  it('đổi liên kết: kiểm tồn tại, thu hồi mọi phiên, ghi nhật ký; không gắn cho nhân viên', async () => {
    const k = (await w.call('AD', 'GET', '/v1/user-accounts?q=kha')).body.rows.find(
      (r: { username: string }) => r.username === 'kha',
    );
    expect(k.khach_hang_id).toBe(w.kh.K1);
    const url = `/v1/user-accounts/${k.id}`;
    loi(
      await w.call('AD', 'PATCH', url, {
        body: { khach_hang_id: randomUUID() },
        version: k.version,
      }),
      400,
      'khach_khong_ton_tai',
    );
    loi(
      await w.call('AD', 'PATCH', url, { body: { khach_hang_id: null }, version: k.version }),
      400,
    );
    loi(
      await w.call('AD', 'PATCH', url, { body: { doi_tac_id: randomUUID() }, version: k.version }),
      400,
      'chi_sua_lien_lac',
    );
    const truocToken = w.token.KHA!;
    expect(
      (
        await w.app.inject({
          method: 'GET',
          url: '/v1/me',
          headers: { authorization: `Bearer ${truocToken}` },
        })
      ).statusCode,
    ).toBe(200);
    const r = await w.call('AD', 'PATCH', url, {
      body: { khach_hang_id: w.kh.K3 },
      version: k.version,
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.khach_hang_id).toBe(w.kh.K3);
    // Phiên cũ (gắn K1) mất hiệu lực ngay.
    expect(
      (
        await w.app.inject({
          method: 'GET',
          url: '/v1/me',
          headers: { authorization: `Bearer ${truocToken}` },
        })
      ).statusCode,
    ).toBe(401);
    const nk = await w.tdb.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'user.update'), eq(auditLog.entityId, k.id)));
    expect(nk.at(-1)!.before).toMatchObject({ khach_hang_id: w.kh.K1 });
    expect(nk.at(-1)!.after).toMatchObject({ khach_hang_id: w.kh.K3 });
    // Nhân viên không có liên kết.
    loi(
      await w.call('AD', 'PATCH', `/v1/user-accounts/${w.id.NV1}`, {
        body: { khach_hang_id: w.kh.K1 },
        version: 1,
      }),
      400,
      'chi_sua_lien_lac',
    );
  });

  it('Quản lý có ND_QL (ma trận lệch) vẫn không gắn được tài khoản khách hay nhà cung cấp', async () => {
    const [ql] = await w.tdb.db.select().from(roles).where(eq(roles.code, 'QL'));
    await w.tdb.db
      .insert(rolePermissions)
      .values({ roleId: ql!.id, permissionCode: 'ND_QL' })
      .onConflictDoNothing();
    try {
      loi(
        await w.call('QL', 'POST', '/v1/user-accounts', {
          body: { username: 'khach.ql', ho_ten: 'K', vai_tro: 'KH', khach_hang_id: w.kh.K2 },
        }),
        403,
      );
      const kha = (await w.call('AD', 'GET', '/v1/user-accounts?q=kha')).body.rows.find(
        (r: { username: string }) => r.username === 'kha',
      );
      loi(
        await w.call('QL', 'PATCH', `/v1/user-accounts/${kha.id}`, {
          body: { khach_hang_id: w.kh.K2 },
          version: kha.version,
        }),
        403,
      );
    } finally {
      await w.tdb.db
        .delete(rolePermissions)
        .where(
          and(eq(rolePermissions.roleId, ql!.id), eq(rolePermissions.permissionCode, 'ND_QL')),
        );
    }
  });

  it('lọc tài khoản theo mảng', async () => {
    const r = await w.call('AD', 'GET', '/v1/user-accounts?mang=phap_ly');
    expectSchema('UserAccountPage', r, 200);
    expect(r.body.rows.length).toBeGreaterThan(0);
    for (const u of r.body.rows) expect(u.mang).toBe('phap_ly');
    expect((await w.call('AD', 'GET', '/v1/user-accounts?mang=khac')).status).toBe(400);
  });
});
