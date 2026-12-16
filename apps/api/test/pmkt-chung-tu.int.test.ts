/** K06: theo dõi nhập liệu PMKT, phần mềm và phân quyền, lần nhận chứng từ và báo khách. */
import { randomUUID } from 'node:crypto';
import { ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedHeThongTk } from '../src/db/he-thong-tk.js';
import {
  cauHinhBangViec,
  congViec,
  congViecChecklist,
  danhMuc,
  khachHang,
  mauCongViec,
  tinDi,
} from '../src/db/schema/index.js';
import { HopThuGia } from '../src/tich-hop/email/email-sender.js';
import { guiTinCho } from '../src/tich-hop/hang-doi/tin-di.worker.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';
import { TEST_S3_ENV } from './support/test-env.js';

/** Tháng trước, việc nhập liệu có hạn ngày 20 của tháng đó (đã qua hạn). */
const KY = (() => {
  const d = ngay_viet_nam();
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1;
  return m ? `${y}-${String(m).padStart(2, '0')}` : `${y - 1}-12`;
})();
const NOI_DUNG = Buffer.from('%PDF-1.4 du lieu gia\n');

let w: CrmWorld;
let viecId: string;
/** Dòng chứng từ: hai dòng của K1, một dòng của K3. */
const ct: Record<'saoKe' | 'hoaDon' | 'k3', string> = { saoKe: '', hoaDon: '', k3: '' };

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
};

async function chuanBi(world: CrmWorld) {
  await world.tdb.db
    .update(khachHang)
    .set({ trangThai: 'dang_hop_tac', truongNhom: null, ngayBatDau: '2020-01-01' });
  await world.tdb.db
    .update(khachHang)
    .set({ email: 'ke-toan@khach.test' })
    .where(eq(khachHang.id, world.kh.K1!));
  await world.tdb.db.insert(danhMuc).values([
    { code: 'DM9001', nhom: 'LoaiChungTu', giaTri: 'Hóa đơn đầu vào' },
    { code: 'DM9002', nhom: 'LoaiChungTu', giaTri: 'Sao kê ngân hàng' },
  ]);
}

const dongChungTu = async (world: CrmWorld, kh: string, loai: string) =>
  ok(
    await world.call('AD', 'POST', '/v1/document-checklists', {
      body: { khach_hang_id: kh, ky: KY, loai_chung_tu: loai },
    }),
    201,
  ).id as string;

const taiLen = async (who: string, hoSoId: string) => {
  const r = ok(
    await w.call(who, 'POST', '/v1/files', {
      body: {
        loai: 'chung_tu',
        doi_tuong_id: hoSoId,
        ten_file: 'Sao kê tháng.pdf',
        kich_thuoc: NOI_DUNG.length,
      },
    }),
    201,
  );
  const put = await fetch(r.tai_len.url, {
    method: 'PUT',
    headers: r.tai_len.headers,
    body: new Uint8Array(NOI_DUNG),
  });
  expect(put.status).toBe(200);
  ok(await w.call(who, 'POST', `/v1/files/${r.file.id}:complete`));
  return r.file.id as string;
};

const thuCua = (lanId: string) => w.tdb.db.select().from(tinDi).where(eq(tinDi.nhomId, lanId));

const hanhDong = async (who: string, ten: string, body?: object) => {
  const t = ok(await w.call('AD', 'GET', `/v1/tasks/${viecId}`));
  return ok(await w.call(who, 'POST', `/v1/tasks/${viecId}:${ten}`, { body, version: t.version }));
};

/** Trạng thái K1 tháng KY ở ba tab. */
const baTab = async () => {
  const thang = await w.call('NV1', 'GET', `/v1/accounting-entry/monthly?ky=${KY}`);
  expectSchema('AccountingEntryMonthly', thang, 200);
  const nam = await w.call('NV1', 'GET', `/v1/accounting-entry/yearly?nam=${KY.slice(0, 4)}`);
  expectSchema('AccountingEntryYearly', nam, 200);
  const nv = await w.call('NV1', 'GET', `/v1/accounting-entry/staff?ky=${KY}`);
  expectSchema('AccountingEntryStaff', nv, 200);
  const dong = thang.body.rows.find((r: { khach_hang_id: string }) => r.khach_hang_id === w.kh.K1);
  const hang = nam.body.rows.find((r: { khach_hang_id: string }) => r.khach_hang_id === w.kh.K1);
  const o = hang.thang.find((t: { ky: string }) => t.ky === KY);
  expect(o).toEqual({ ky: KY, ...dong.o });
  return {
    dong,
    hang,
    nv: nv.body.rows.find((r: { nhan_vien: string }) => r.nhan_vien === w.id.NV1),
  };
};

beforeAll(async () => {
  w = await createCrmWorld({ ...TEST_S3_ENV, EMAIL_CHE_DO: 'gia' });
  await chuanBi(w);
  const db = w.tdb.db;
  const [mau] = await db
    .insert(mauCongViec)
    .values({ code: 'M90', tenViec: 'Nhập liệu PMKT tháng', chuKy: 'thang', hanNgay: 20 })
    .returning();
  await db.insert(cauHinhBangViec).values({
    tuKy: '2020-01',
    nhom: [{ id: 'pmkt', ten: 'Nhập liệu PMKT', w: 20, bat: true }],
    cot: [
      {
        id: 'M90',
        ten: 'Nhập liệu',
        nhom: 'pmkt',
        loai: 'mau',
        bat: true,
        kpi: true,
        duyet: true,
        mau: ['M90'],
      },
    ],
    buoc: [],
    duyetMuc: ['Doanh thu khớp tờ khai', 'Số dư tiền khớp sổ phụ'],
    so: { w_cl: 15, han_duyet: 3, pmkt_mau: 'M90', pmkt_tu: '2020-01' },
  });
  const [v] = await db
    .insert(congViec)
    .values({
      code: 'CV900001',
      khachHangId: w.kh.K1,
      tieuDe: 'Nhập liệu PMKT',
      loai: 'dinh_ky',
      mauCongViecId: mau!.id,
      ky: KY,
      hanXuLy: `${KY}-20`,
      nguoiThucHien: w.id.NV1,
      trangThai: 'dang_lam',
      tienDo: '0',
    })
    .returning();
  viecId = v!.id;
  await db
    .insert(congViecChecklist)
    .values({ congViecId: viecId, stt: 1, noiDung: 'Kết chuyển', xong: true });
  ct.hoaDon = await dongChungTu(w, w.kh.K1!, 'Hóa đơn đầu vào');
  ct.saoKe = await dongChungTu(w, w.kh.K1!, 'Sao kê ngân hàng');
  ct.k3 = await dongChungTu(w, w.kh.K3!, 'Sao kê ngân hàng');
}, 600_000);

afterAll(async () => {
  await w?.close();
});

const lanNhan = (them: object = {}) => ({
  ma_lan: randomUUID(),
  khach_hang_id: w.kh.K1,
  ky: KY,
  nguon: 'zalo',
  muc: [{ ho_so_id: ct.hoaDon }],
  ...them,
});

describe('lần nhận chứng từ', () => {
  let tep: string;
  let lan: { id: string };
  const body = () =>
    lanNhan({
      ma_lan: '7b0f7a2e-6c51-4c6e-9d0a-1f3a3b6e9c01',
      muc: [
        { ho_so_id: ct.hoaDon, tep_ids: [tep] },
        { ho_so_id: ct.saoKe, trang_thai: 'thieu' },
      ],
      bao_khach: true,
    });

  it('nhận nhiều mục, cập nhật hồ sơ, báo khách một thư', async () => {
    tep = await taiLen('NV1', ct.hoaDon);
    const r = await w.call('NV1', 'POST', '/v1/document-receipts', { body: body() });
    expectSchema('DocumentReceipt', r, 201);
    lan = r.body;
    expect(r.body.bao).toMatchObject({ trang_thai: 'cho', ly_do: null });
    expect(r.body.muc.map((m: { tep: unknown[] }) => m.tep.length)).toEqual([1, 0]);
    const dong = ok(await w.call('NV1', 'GET', `/v1/document-checklists/${ct.hoaDon}`));
    expect(dong).toMatchObject({
      trang_thai: 'da_nhan',
      ngay_nhan: ngay_viet_nam(),
      link_file: `tep:${tep}`,
    });
    expect(await thuCua(lan.id)).toHaveLength(1);
  });

  it('gửi lại (cùng hoặc khác Idempotency-Key) không tạo lần mới, không gửi thư nữa', async () => {
    const key = `lan-nhan-${randomUUID()}`;
    for (const k of [key, key, `lan-nhan-${randomUUID()}`]) {
      const r = ok(
        await w.call('NV1', 'POST', '/v1/document-receipts', { body: body(), key: k }),
        201,
      );
      expect(r.id).toBe(lan.id);
    }
    const ds = await w.call('NV1', 'GET', `/v1/document-receipts?khach_hang_id=${w.kh.K1}`);
    expectSchema('DocumentReceiptPage', ds, 200);
    expect(ds.body.rows).toHaveLength(1);
    loi(await w.call('NV1', 'POST', `/v1/document-receipts/${lan.id}:notify`, {}), 409, 'da_bao');
    const hop = new HopThuGia();
    await guiTinCho(w.tdb.db, hop);
    await guiTinCho(w.tdb.db, hop);
    expect(hop.daGui).toHaveLength(1);
    const xem = ok(await w.call('NV1', 'GET', `/v1/document-receipts/${lan.id}`));
    expect(xem.bao.trang_thai).toBe('da_gui');
  });

  it('từ chối tệp đã ghi, tệp của dòng khác, quá 10 tệp, dòng của khách khác', async () => {
    const gui = (them: object) =>
      w.call('NV1', 'POST', '/v1/document-receipts', { body: lanNhan(them) });
    loi(await gui({ muc: [{ ho_so_id: ct.hoaDon, tep_ids: [tep] }] }), 409, 'tep_da_nhan');
    const tepKhac = await taiLen('NV1', ct.saoKe);
    loi(await gui({ muc: [{ ho_so_id: ct.hoaDon, tep_ids: [tepKhac] }] }), 400);
    const nhieu = () => Array.from({ length: 6 }, () => randomUUID());
    loi(
      await gui({
        muc: [
          { ho_so_id: ct.hoaDon, tep_ids: nhieu() },
          { ho_so_id: ct.saoKe, tep_ids: nhieu() },
        ],
      }),
      400,
    );
    loi(await gui({ muc: [{ ho_so_id: ct.k3 }] }), 400);
    loi(await gui({ ma_lan: '7b0f7a2e-6c51-4c6e-9d0a-1f3a3b6e9c01', ky: '2020-01' }), 409);
  });

  it('phạm vi và quyền: ngoài phạm vi 404, mảng Pháp lý không thấy, khách không được gọi', async () => {
    for (const who of ['NV2', 'PL']) {
      loi(await w.call(who, 'GET', `/v1/document-receipts/${lan.id}`), 404);
      expect(ok(await w.call(who, 'GET', '/v1/document-receipts')).rows).toEqual([]);
      loi(await w.call(who, 'POST', `/v1/document-receipts/${lan.id}:notify`, {}), 404);
    }
    loi(await w.call('NV2', 'POST', '/v1/document-receipts', { body: lanNhan() }), 403);
    loi(await w.call('PL', 'POST', '/v1/document-receipts', { body: lanNhan() }), 403);
    for (const who of ['KHA', 'NCC']) {
      loi(await w.call(who, 'GET', '/v1/document-receipts'), 403);
      loi(await w.call(who, 'POST', '/v1/document-receipts', { body: lanNhan() }), 403);
      loi(await w.call(who, 'GET', '/v1/accounting-entry/monthly'), 403);
      loi(await w.call(who, 'GET', '/v1/accounting-software'), 403);
    }
    expect(ok(await w.call('PL', 'GET', '/v1/accounting-entry/monthly')).rows).toEqual([]);
    expect(ok(await w.call('PL', 'GET', '/v1/accounting-software')).rows).toEqual([]);
    loi(
      await w.call('NV2', 'GET', `/v1/accounting-entry/history?khach_hang_id=${w.kh.K1}&ky=${KY}`),
      404,
    );
  });
});

describe('một khách, một tháng ở ba tab', () => {
  it('thiếu chứng từ → trả lại → gửi lại → khóa: ba tab khớp, lịch sử đủ', async () => {
    let t = await baTab();
    expect(t.dong.chung_tu).toEqual({ da_nhan: 1, tong: 2, thieu: ['Sao kê ngân hàng'] });
    expect(t.dong.o.st).toBe('over');
    expect(t.hang.tong.ton).toBe(1);
    expect(t.nv).toMatchObject({ so_khach: 1, so_viec: 1, xong: 0, ton: 1 });

    await hanhDong('NV1', 'submit');
    t = await baTab();
    expect(t.dong.o).toMatchObject({ st: 'wait', tre: true });
    expect(t.nv).toMatchObject({ xong: 1, tre: 1, cho_khoa: 0 });

    await hanhDong('TN1', 'return', { ly_do: 'Thiếu sao kê ngân hàng' });
    t = await baTab();
    expect(t.dong.o).toMatchObject({ st: 'over', so_lan_tra_lai: 1 });
    expect(t.hang.tong.tra_lai).toBe(1);
    expect(t.nv).toMatchObject({ xong: 0, tra_lai: 1, ton: 1 });

    ok(
      await w.call('NV1', 'POST', '/v1/document-receipts', {
        body: lanNhan({ muc: [{ ho_so_id: ct.saoKe }] }),
      }),
      201,
    );
    await hanhDong('NV1', 'submit');
    await hanhDong('TN1', 'confirm', { muc: [0, 1] });
    t = await baTab();
    expect(t.dong.chung_tu).toEqual({ da_nhan: 2, tong: 2, thieu: [] });
    expect(t.dong.o).toMatchObject({ st: 'late', cho_khoa: true });
    expect(t.hang.tong).toMatchObject({ tre: 1, dung: 0, ton: 0 });
    expect(t.nv).toMatchObject({ xong: 1, cho_khoa: 1, da_khoa: 0, ton: 0, ty_le: 0 });

    ok(
      await w.call('TN1', 'POST', '/v1/period-locks:lock', {
        body: { items: [{ khach_hang_id: w.kh.K1, ky: KY }] },
      }),
    );
    t = await baTab();
    expect(t.dong.o.st).toBe('khoa');
    expect(t.hang.khoa_den).toBe(KY);
    expect(t.nv).toMatchObject({ da_khoa: 1, cho_khoa: 0 });

    const ls = await w.call(
      'NV1',
      'GET',
      `/v1/accounting-entry/history?khach_hang_id=${w.kh.K1}&ky=${KY}`,
    );
    expectSchema('AccountingEntryHistory', ls, 200);
    const dem = (nguon: string, hd: string) =>
      ls.body.su_kien.filter(
        (e: { nguon: string; hanh_dong: string }) => e.nguon === nguon && e.hanh_dong === hd,
      ).length;
    expect(dem('duyet', 'gui')).toBe(2);
    expect(dem('duyet', 'tl')).toBe(1);
    expect(dem('duyet', 'xn')).toBe(1);
    expect(dem('chung_tu', 'nhan')).toBe(2);
    expect(ls.body.su_kien.filter((e: { nguon: string }) => e.nguon === 'khoa_so')).toHaveLength(1);
  });
});

describe('phần mềm và phân quyền', () => {
  it('khai báo, sửa bằng If-Match, kiểm tài khoản, một dòng mỗi khách; danh sách chỉ gồm khách kế toán', async () => {
    await seedHeThongTk(w.tdb.db);
    const tk = await w.call('NV1', 'GET', '/v1/accounting-software/accounts?che_do_kt=tt_133');
    expectSchema('AccountingAccountList', tk, 200);
    expect(tk.body.rows.length).toBeGreaterThan(100);

    const body = { khach_hang_id: w.kh.K1, phan_mem: 'misa_sme' };
    loi(
      await w.call('NV1', 'POST', '/v1/accounting-software', {
        body: { ...body, tai_khoan: ['111'] },
      }),
      400,
      'thieu_che_do_kt',
    );
    const r = await w.call('NV1', 'POST', '/v1/accounting-software', {
      body: {
        ...body,
        che_do_kt: 'tt_133',
        tai_khoan: ['112', '111'],
        han_ban_quyen: '2020-01-01',
      },
    });
    expectSchema('AccountingSoftwareRow', r, 201);
    expect(r.body.thong_tin.tai_khoan).toEqual(['111', '112']);
    expect(r.body.canh_bao).toContain('Bản quyền đã hết hạn');
    expect(r.body.so_quyen_thieu).toBe(5);
    loi(await w.call('NV1', 'POST', '/v1/accounting-software', { body }), 409, 'duplicate');

    const { id, version } = r.body.thong_tin;
    const sua = (b: object, v: number, who = 'NV1') =>
      w.call(who, 'PATCH', `/v1/accounting-software/${id}`, { body: b, version: v });
    loi(await sua({ tai_khoan: ['999999'] }, version), 400, 'tai_khoan_khong_co');
    const s = await sua({ ngay_sao_luu: ngay_viet_nam() }, version);
    expectSchema('AccountingSoftwareRow', s, 200);
    expect(s.body.thong_tin.version).toBe(version + 1);
    loi(await sua({ ghi_chu: 'cũ' }, version), 409);
    loi(await sua({ ghi_chu: 'ngoài phạm vi' }, version + 1, 'NV2'), 404);
    loi(await w.call('NV2', 'POST', '/v1/accounting-software', { body }), 403);

    const ds = await w.call('NV1', 'GET', '/v1/accounting-software');
    expectSchema('AccountingSoftwareList', ds, 200);
    expect(ds.body.rows).toHaveLength(1);
  });
});

describe('email tắt', () => {
  it('không xếp thư, ghi lý do, không coi là đã báo', async () => {
    const tat = await createCrmWorld();
    try {
      await chuanBi(tat);
      const hoSo = await dongChungTu(tat, tat.kh.K1!, 'Sao kê ngân hàng');
      const r = await tat.call('NV1', 'POST', '/v1/document-receipts', {
        body: {
          ma_lan: randomUUID(),
          khach_hang_id: tat.kh.K1,
          ky: KY,
          nguon: 'truc_tiep',
          muc: [{ ho_so_id: hoSo }],
          bao_khach: true,
        },
      });
      expectSchema('DocumentReceipt', r, 201);
      expect(r.body.bao).toEqual({ trang_thai: 'chua_gui', ly_do: 'email_tat', luc: null });
      expect(await tat.tdb.db.select().from(tinDi)).toEqual([]);
    } finally {
      await tat.close();
    }
  }, 600_000);
});
