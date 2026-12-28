/** K33: ghi từ tờ khai XML, thông báo C12, "Thông báo nộp". Dữ liệu giả, không gửi ra ngoài. */
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  congViec,
  congViecEmailKh,
  congViecKhoanNo,
  coQuanQuanLy,
  khachHang,
  mauCongViec,
  noBaoHiem,
  noThue,
} from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';
import { TEST_S3_ENV } from './support/test-env.js';

let w: CrmWorld;

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};

beforeAll(async () => {
  w = await createCrmWorld({ ...TEST_S3_ENV, EMAIL_CHE_DO: 'gia' });
  for (const [k, id] of Object.entries(w.kh)) {
    await w.tdb.db
      .update(khachHang)
      .set({ mst: `030000000${k.slice(1)}`, email: `${k.toLowerCase()}@example.com` })
      .where(eq(khachHang.id, id));
  }
  await w.tdb.db.update(khachHang).set({ tenDn: 'CÔNG TY TNHH VÍ DỤ MỘT' }).where(eq(khachHang.id, w.kh.K1!)); // prettier-ignore
}, 120_000);
afterAll(async () => {
  await w.close();
});

const thueCua = (kh: string) =>
  w.tdb.db
    .select()
    .from(noThue)
    .where(and(eq(noThue.khachHangId, kh), isNull(noThue.deletedAt)))
    .orderBy(noThue.code);
const bhCua = (kh: string) =>
  w.tdb.db
    .select()
    .from(noBaoHiem)
    .where(and(eq(noBaoHiem.khachHangId, kh), isNull(noBaoHiem.deletedAt)))
    .orderBy(noBaoHiem.ky, noBaoHiem.code);

const toKhai = {
  mst: '0300000001',
  kieu_ky: 'Q',
  ky: '2026-Q3',
  tu_ngay: '2026-07-01',
  den_ngay: '2026-09-30',
  loai_thue: 'gtgt',
};
const ghi = (who: string, item: object, key?: string) =>
  w.call(who, 'POST', '/v1/tax-debts:apply-declarations', {
    body: {
      items: [
        {
          khach_hang_id: w.kh.K1,
          loai_thue: 'gtgt',
          ky: '2026-Q3',
          so_phai_nop: 4_500_000,
          han_nop: '2026-11-02',
          nguon: 'xml',
          mau: '01/GTGT',
          ...item,
        },
      ],
    },
    ...(key ? { key } : {}),
  });

describe('tờ khai XML', () => {
  it('nhận khách theo MST; MST lạ, sai khách được cảnh báo, không ghi gì', async () => {
    const r = await w.call('NV1', 'POST', '/v1/tax-debts:preview-declarations', {
      body: {
        items: [
          toKhai,
          { ...toKhai, mst: '0399999999' },
          { ...toKhai, khach_hang_id: w.kh.K2 },
          { ...toKhai, mst: '0300000003' },
        ],
      },
    });
    ok(r);
    expectSchema('DeclarationPreviewResult', r, 200);
    const [dung, la, sai, ngoai] = r.body.items;
    expect(dung).toMatchObject({ khach_hang_id: w.kh.K1, mst_lech: false, khoan_cu: null });
    expect(dung.han_nop).toMatch(/^2026-1[01]-\d{2}$/);
    expect(la.khach_hang_id).toBeNull();
    // NV1 không phụ trách K2, K3: không nhận và không lộ tên.
    expect(sai).toMatchObject({ khach_hang_id: null, ten_khach_hang: null });
    expect(ngoai.khach_hang_id).toBeNull();
    const ql = ok(
      await w.call('QL', 'POST', '/v1/tax-debts:preview-declarations', {
        body: { items: [{ ...toKhai, khach_hang_id: w.kh.K2 }] },
      }),
    );
    expect(ql.items[0].mst_lech).toBe(true);
    expect(await thueCua(w.kh.K1!)).toHaveLength(0);
  });

  it('ghi, nhập lại cập nhật đúng dòng; 0 đồng không tạo dòng', async () => {
    const r = await ghi('NV1', {}, 'k33-to-khai-1');
    const lan1 = ok(r);
    expectSchema('DeclarationApplyResult', r, 200);
    expect([lan1.them, lan1.sua, lan1.bo_qua]).toEqual([1, 0, 0]);
    // Gửi lại cùng Idempotency-Key trả kết quả cũ.
    expect(ok(await ghi('NV1', {}, 'k33-to-khai-1'))).toEqual(lan1);
    const lan2 = ok(await ghi('NV1', { so_phai_nop: 5_000_000, han_nop: '' }));
    expect([lan2.them, lan2.sua]).toEqual([0, 1]);
    const rows = await thueCua(w.kh.K1!);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ soPhaiNop: '5000000', conNo: '5000000', hanNop: '2026-11-02' });
    expect(ok(await ghi('NV1', { ky: '2026-Q2', so_phai_nop: 0 })).bo_qua).toBe(1);
    expect(await thueCua(w.kh.K1!)).toHaveLength(1);
  });

  it('ngoài phạm vi, mảng Pháp lý, khách hàng bị chặn; một mục sai thì không ghi mục nào', async () => {
    loi(await ghi('NV2', {}), 403);
    loi(await ghi('PL', {}), 403);
    loi(await ghi('KHA', {}), 403);
    const r = await w.call('NV1', 'POST', '/v1/tax-debts:apply-declarations', {
      body: {
        items: [
          { khach_hang_id: w.kh.K1, loai_thue: 'tndn', ky: '2026', so_phai_nop: 1, nguon: 'tay' },
          { khach_hang_id: w.kh.K2, loai_thue: 'tndn', ky: '2026', so_phai_nop: 1, nguon: 'tay' },
        ],
      },
    });
    loi(r, 403);
    expect(await thueCua(w.kh.K1!)).toHaveLength(1);
    loi(await ghi('NV1', { ky: 'quý ba' }), 400);
    loi(await ghi('NV1', { so_phai_nop: -1 }), 400);
  });

  it('quy tắc riêng: ai nhập cũng đọc, chỉ CAIDAT sửa, lưu lại thì ghi đè', async () => {
    const luu = (who: string, cong_thuc: string) =>
      w.call(who, 'PUT', '/v1/settings/tax-xml-rules', {
        body: { ma: '842', loai_thue: 'gtgt', cong_thuc },
      });
    loi(await luu('NV1', 'ct40'), 403);
    loi(await luu('AD', 'ct40; drop'), 400);
    ok(await luu('AD', 'ct40'));
    ok(await luu('AD', 'ct40 - ct41'));
    const r = await w.call('NV1', 'GET', '/v1/settings/tax-xml-rules');
    ok(r);
    expectSchema('TaxXmlRuleList', r, 200);
    expect(r.body.rows).toHaveLength(1);
    expect(r.body.rows[0].gia_tri).toContain('ct40-ct41');
  });
});

const c12 = (body: object = {}) => ({
  ky: '2026-09',
  ten_dv: 'CÔNG TY TNHH VÍ DỤ MỘT',
  ma_don_vi: 'TZ0001A',
  ngay_tb: '2026-10-05',
  so_ld: 12,
  quy_luong: 100_000_000,
  ky_truoc_thieu: 1_000_000,
  phat_sinh: 32_000_000,
  da_nop: 3_000_000,
  ck_thieu: 30_000_000,
  ...body,
});
const nhap = (who: string, ...items: object[]) =>
  w.call(who, 'POST', '/v1/insurance-debts:import-notices', { body: { items } });

describe('thông báo C12-TS', () => {
  it('xem trước: nhận theo tên rồi theo mã đơn vị; không ghi gì', async () => {
    const r = await w.call('NV1', 'POST', '/v1/insurance-debts:preview-notices', {
      body: { items: [c12()] },
    });
    ok(r);
    expectSchema('NoticePreviewResult', r, 200);
    expect(r.body.items[0]).toMatchObject({
      khach_hang_id: w.kh.K1,
      nhan_theo: 'ten',
      hien_tai: null,
      so: { con_no: 30_000_000 },
    });
    expect(await bhCua(w.kh.K1!)).toHaveLength(0);
  });

  it('ghi, nhập lại không tạo trùng; kỳ sau chuyển nợ kỳ trước; điền cơ quan BHXH', async () => {
    const item = c12({ khach_hang_id: w.kh.K1, kpcd: true, cq: { ten: 'BHXH cơ sở Ví Dụ' } });
    const r = await nhap('NV1', item);
    const lan1 = ok(r);
    expectSchema('NoticeImportResult', r, 200);
    expect([lan1.so_dong, lan1.so_kpcd, lan1.khoan_no_ids.length]).toEqual([1, 1, 2]);
    const lan2 = ok(await nhap('NV1', item));
    expect(lan2.items[0].id).toBe(lan1.items[0].id);
    expect(await bhCua(w.kh.K1!)).toHaveLength(2);
    const [kh] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, w.kh.K1!));
    expect(kh!.dongKpcd).toBe(true);
    const cq = await w.tdb.db.select().from(coQuanQuanLy);
    expect(cq).toHaveLength(1);
    expect(cq[0]).toMatchObject({ maDonVi: 'TZ0001A', loai: 'Bảo hiểm xã hội' });

    const sau = ok(
      await nhap('NV1', c12({ khach_hang_id: w.kh.K1, ky: '2026-10', ngay_tb: '2026-11-05' })),
    );
    expect(sau.so_chuyen).toBe(1);
    const rows = await bhCua(w.kh.K1!);
    expect(rows.find((x) => x.ky === '2026-09' && x.khoan !== 'kinh_phi_cong_doan')).toMatchObject({
      trangThai: 'da_chuyen_ky_sau',
      conNo: '0',
    });
    const xem = ok(
      await w.call('NV1', 'POST', '/v1/insurance-debts:preview-notices', {
        body: { items: [c12({ ten_dv: 'Tên khác' })] },
      }),
    );
    expect(xem.items[0]).toMatchObject({ nhan_theo: 'ma_don_vi', co_ky_sau: true });
  });

  it('phạm vi, Pháp lý, thiếu kỳ bị chặn; cài đặt chỉ CAIDAT sửa', async () => {
    loi(await nhap('NV2', c12({ khach_hang_id: w.kh.K1 })), 403);
    loi(await nhap('PL', c12({ khach_hang_id: w.kh.K1 })), 403);
    loi(await nhap('NV1', c12({ khach_hang_id: w.kh.K1, ky: '' })), 400);
    loi(
      await w.call('NV1', 'PATCH', '/v1/settings/insurance-debts', { body: { han_nop: 20 } }),
      403,
    );
    ok(await w.call('AD', 'PATCH', '/v1/settings/insurance-debts', { body: { han_nop: 20 } }));
    const r = await w.call('NV1', 'GET', '/v1/settings/insurance-debts');
    expect(ok(r)).toEqual({ han_nop: 20, ty_le_kpcd: 2 });
    expectSchema('InsuranceDebtSettings', r, 200);
  });

  it('gắn PDF thông báo vào dòng nợ BHXH', async () => {
    const [dong] = await bhCua(w.kh.K1!);
    const tao = await w.call('NV1', 'POST', '/v1/files', {
      body: { loai: 'no_bao_hiem', doi_tuong_id: dong!.id, ten_file: 'c12.pdf', kich_thuoc: 10 },
    });
    ok(tao, 201);
    loi(
      await w.call('PL', 'POST', '/v1/files', {
        body: { loai: 'no_bao_hiem', doi_tuong_id: dong!.id, ten_file: 'c12.pdf', kich_thuoc: 10 },
      }),
      403,
    );
  });
});

describe('thông báo nộp', () => {
  const tao = (who: string, body: object) => w.call(who, 'POST', '/v1/debt-notices', { body });
  const no = async (kh: string) => ({
    tax_debt_ids: (await thueCua(kh)).map((r) => r.id),
    insurance_debt_ids: (await bhCua(kh)).map((r) => r.id),
  });
  const viecCua = (kh: string) =>
    w.tdb.db.select().from(congViec).where(eq(congViec.khachHangId, kh));

  it('một việc mỗi khách, gộp khi chạy lại, email không gửi lặp', async () => {
    const chon = await no(w.kh.K1!);
    const r = await tao('NV1', { ...chon, gui_email: true });
    const lan1 = ok(r);
    expectSchema('DebtNoticeResult', r, 200);
    expect(lan1.viec).toHaveLength(1);
    expect(lan1.viec[0]).toMatchObject({
      moi: true,
      da_gui: true,
      email: expect.stringContaining('k1@example.com'),
    });
    const id = lan1.viec[0].cong_viec_id as string;
    const gan = () =>
      w.tdb.db.select().from(congViecKhoanNo).where(eq(congViecKhoanNo.congViecId, id));
    const soKhoan = (await gan()).length;
    expect(soKhoan).toBeGreaterThan(1);

    const lan2 = ok(await tao('NV1', { ...chon, gui_email: true }));
    expect(lan2.viec[0]).toMatchObject({ cong_viec_id: id, moi: false, da_gui: false });
    expect(await viecCua(w.kh.K1!)).toHaveLength(1);
    expect(await gan()).toHaveLength(soKhoan);
    expect(await w.tdb.db.select().from(congViecEmailKh)).toHaveLength(1);
    const mau = await w.tdb.db.select().from(mauCongViec);
    expect(mau.filter((m) => m.tenViec.startsWith('Thông báo'))).toHaveLength(1);
  });

  it('khoản hết nợ hoặc ngoài phạm vi không tạo việc', async () => {
    const chon = await no(w.kh.K1!);
    loi(await tao('NV2', chon), 400);
    loi(await tao('PL', chon), 403);
    loi(await tao('KHA', chon), 403);
    loi(await tao('NV1', {}), 400);
    await w.tdb.db
      .update(noBaoHiem)
      .set({ trangThai: 'da_chuyen_ky_sau', conNo: '1000' })
      .where(eq(noBaoHiem.khachHangId, w.kh.K1!));
    loi(await tao('NV1', { insurance_debt_ids: chon.insurance_debt_ids }), 400);
    await w.tdb.db.update(noThue).set({ conNo: '0' }).where(eq(noThue.khachHangId, w.kh.K1!));
    loi(await tao('NV1', { tax_debt_ids: chon.tax_debt_ids }), 400);
  });
});

describe('khoản nợ trong form công việc', () => {
  const them = async (kh: string, ky: string) => {
    const [r] = await w.tdb.db
      .insert(noThue)
      .values({
        code: `NT9${ky.slice(-2)}${kh.slice(0, 4)}`,
        khachHangId: kh,
        loaiThue: 'gtgt',
        ky,
        conNo: '1000',
      }) // prettier-ignore
      .returning({ id: noThue.id });
    return { loai: 'thue' as const, id: r!.id };
  };
  const tao = (who: string, body: object) =>
    w.call(who, 'POST', '/v1/tasks', {
      body: { khach_hang_id: w.kh.K1, tieu_de: 'Thông báo nộp thuế', ...body },
    });

  it('gắn khi tạo, đổi khi sửa; sai khách, mảng Pháp lý bị chặn', async () => {
    const a = await them(w.kh.K1!, '2027-01');
    const b = await them(w.kh.K1!, '2027-02');
    const khac = await them(w.kh.K2!, '2027-03');

    const r = await tao('NV1', { khoan_no: [a, a] });
    const v = ok(r, 201);
    expectSchema('Task', r, 201);
    expect(v.khoan_no).toEqual([a]);

    loi(await tao('NV1', { khoan_no: [khac] }), 400);
    const sua = (who: string, khoan_no: object[], version: number) =>
      w.call(who, 'PATCH', `/v1/tasks/${v.id}`, { body: { khoan_no }, version });
    loi(await sua('NV1', [a, khac], v.version), 400);

    const doi = ok(await sua('NV1', [b, a], v.version));
    expect(doi.khoan_no).toEqual([b, a]);
    expect(doi.version).toBe(v.version + 1);

    // Khoản đã gắn mà bị xóa sau đó không chặn việc lưu lại.
    await w.tdb.db.update(noThue).set({ deletedAt: new Date() }).where(eq(noThue.id, a.id));
    const xoa = ok(await sua('NV1', [a], doi.version));
    expect(xoa.khoan_no).toEqual([a]);
    expect(ok(await sua('NV1', [], xoa.version)).khoan_no).toEqual([]);

    const pl = await tao('PL', { khoan_no: [b] });
    expect(pl.status, JSON.stringify(pl.body)).toBe(403);
  });

  it('người thực hiện được chọn khi tạo thông báo nộp', async () => {
    const no = await them(w.kh.K3!, '2027-04');
    const r = ok(
      await w.call('QL', 'POST', '/v1/debt-notices', {
        body: { tax_debt_ids: [no.id], nguoi_thuc_hien: w.id.NV2 },
      }),
    );
    const viec = ok(await w.call('QL', 'GET', `/v1/tasks/${r.viec[0].cong_viec_id}`));
    expect(viec.nguoi_thuc_hien).toBe(w.id.NV2);
    expect(viec.khoan_no).toEqual([no]);
  });
});
