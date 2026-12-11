/** File tải lên (ADR-003): tải thật qua S3 giả của `pnpm db:up`, quyền và phạm vi, tham chiếu `tep:`. */
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditLog,
  baoCao,
  danhMuc,
  hoSoChungTu,
  khachHang,
  quyTrinhDuyet,
  tepTin,
} from '../src/db/schema/index.js';
import { cauHinhKhoTuEnv } from '../src/tep/kho-file.js';
import { kiemKho } from '../src/tep/kiem-kho.js';
import { taoHopDong } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';
import { TEST_S3_ENV } from './support/test-env.js';

const NOI_DUNG = Buffer.from('%PDF-1.4 du lieu gia\n');
const BC_FILE = 'BC thử bắt buộc file';

let w: CrmWorld;
/** Id bản ghi đích: chứng từ K1, K3; hợp đồng K1; báo cáo K1. */
const dich: Record<string, string> = {};

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
};

const khaiBao = (who: string, loai: string, id: string, them: object = {}) =>
  w.call(who, 'POST', '/v1/files', {
    body: {
      loai,
      doi_tuong_id: id,
      ten_file: 'Sao kê tháng.pdf',
      kich_thuoc: NOI_DUNG.length,
      ...them,
    },
  });

const put = (tai_len: { url: string; headers: Record<string, string> }, body: Buffer = NOI_DUNG) =>
  fetch(tai_len.url, { method: 'PUT', headers: tai_len.headers, body: new Uint8Array(body) });

/** Khai báo, tải lên, hoàn tất. */
const taiLen = async (who: string, loai: string, id: string) => {
  const r = ok(await khaiBao(who, loai, id), 201);
  expect((await put(r.tai_len)).status).toBe(200);
  return ok(await w.call(who, 'POST', `/v1/files/${r.file.id}:complete`));
};

const suaChungTu = async (who: string, id: string, body: object) => {
  const v = ok(await w.call('AD', 'GET', `/v1/document-checklists/${id}`)).version as number;
  return w.call(who, 'PATCH', `/v1/document-checklists/${id}`, { body, version: v });
};

beforeAll(async () => {
  w = await createCrmWorld(TEST_S3_ENV);
  const db = w.tdb.db;
  await db.update(khachHang).set({ trangThai: 'dang_hop_tac', ngayBatDau: '2025-01-01' });
  await db
    .insert(danhMuc)
    .values({ code: 'DM9001', nhom: 'LoaiChungTu', giaTri: 'Sao kê ngân hàng' });
  for (const [ten, code, kh] of [
    ['ct', 'HS9001', w.kh.K1!],
    ['ct2', 'HS9002', w.kh.K1!],
    ['ct3', 'HS9003', w.kh.K3!],
  ] as const) {
    const [row] = await db
      .insert(hoSoChungTu)
      .values({
        code,
        khachHangId: kh,
        ky: ten === 'ct2' ? '2026-02' : '2026-01',
        loaiChungTu: 'Sao kê ngân hàng',
        trangThai: 'chua_nhan',
      })
      .returning();
    dich[ten] = row!.id;
  }
  dich.hd = await taoHopDong(w, 'HD9001', w.kh.K1!);
  await db.insert(quyTrinhDuyet).values({
    code: 'QT9001',
    loaiBc: BC_FILE,
    tinhTrangPs: 'tat_ca',
    duyetTn: true,
    duyetGd: false,
    duyetKh: false,
    xacNhanSauNop: false,
    nopCq: false,
    choChapNhan: false,
    batBuocFile: true,
  });
  dich.bc = ok(
    await w.call('NV1', 'POST', '/v1/reports', {
      body: { khach_hang_id: w.kh.K1, loai_bc: BC_FILE, ky: '2026-01' },
    }),
    201,
  ).id;
});

afterAll(async () => {
  await w.close();
});

describe('kho file', () => {
  it('S3 giả đạt mọi điều API dựa vào (cùng phép kiểm `check-storage` dùng cho R2)', async () => {
    const dong: string[] = [];
    const dat = await kiemKho(cauHinhKhoTuEnv(TEST_S3_ENV)!, (d) => dong.push(d));
    expect(dat, dong.join('\n')).toBe(true);
  });
});

describe('tải lên và xem', () => {
  it('khai báo, PUT, hoàn tất, liệt kê, tải về; có nhật ký', async () => {
    const r = await khaiBao('NV1', 'chung_tu', dich.ct!);
    expectSchema('FileUpload', r, 201);
    expect(r.headers['cache-control']).toBe('private, no-store');
    const { file, tai_len } = r.body;
    expect(file).toMatchObject({ trang_thai: 'cho_tai', content_type: 'application/pdf' });
    expect(file.tham_chieu).toBe(`tep:${file.id}`);
    const url = new URL(tai_len.url);
    expect(url.pathname).toMatch(
      new RegExp(`^/dnl-dev/khach_hang/${w.kh.K1}/chung_tu/[0-9a-f-]{36}\\.pdf$`),
    );
    expect(Number(url.searchParams.get('X-Amz-Expires'))).toBeLessThanOrEqual(900);

    // Chưa tải: không hoàn tất, không xem, không liệt kê.
    loi(await w.call('NV1', 'POST', `/v1/files/${file.id}:complete`), 409, 'tep_chua_tai');
    loi(await w.call('NV1', 'GET', `/v1/files/${file.id}/download-url`), 404);
    const rong = await w.call('NV1', 'GET', `/v1/files?loai=chung_tu&doi_tuong_id=${dich.ct}`);
    expect(ok(rong).rows).toEqual([]);

    // Sai cỡ bị kho từ chối; tải đúng; không ghi đè được bằng chính URL đó.
    expect((await put(tai_len, Buffer.concat([NOI_DUNG, NOI_DUNG]))).status).toBe(403);
    expect((await put(tai_len)).status).toBe(200);
    expect((await put(tai_len)).status).toBe(412);

    const xong = await w.call('NV1', 'POST', `/v1/files/${file.id}:complete`);
    expectSchema('FileInfo', xong, 200);
    expect(xong.body.trang_thai).toBe('san_sang');
    ok(await w.call('NV1', 'POST', `/v1/files/${file.id}:complete`));

    const tai = await w.call('TN1', 'GET', `/v1/files/${file.id}/download-url`);
    expectSchema('FileDownload', tai, 200);
    expect(tai.headers['cache-control']).toBe('private, no-store');
    expect(Number(new URL(tai.body.url).searchParams.get('X-Amz-Expires'))).toBeLessThanOrEqual(
      900,
    );
    const res = await fetch(tai.body.url);
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer())).toEqual(NOI_DUNG);
    expect(res.headers.get('content-disposition')).toContain("filename*=UTF-8''Sao%20k%C3%AA");

    const nhatKy = await w.tdb.db
      .select({ action: auditLog.action, actor: auditLog.actorId })
      .from(auditLog)
      .where(and(eq(auditLog.entity, 'sys.file'), eq(auditLog.entityId, file.id)));
    expect(nhatKy.map((n) => n.action).sort()).toEqual([
      'file.hoan_tat',
      'file.tai_xuong',
      'file.tao',
    ]);
  });

  it('mỗi lần tải là một phiên bản mới, bản cũ còn nguyên', async () => {
    const a = await taiLen('NV1', 'chung_tu', dich.ct2!);
    const b = await taiLen('NV1', 'chung_tu', dich.ct2!);
    const ds = ok(await w.call('NV1', 'GET', `/v1/files?loai=chung_tu&doi_tuong_id=${dich.ct2}`));
    expect(ds.rows.map((f: { id: string }) => f.id)).toEqual([b.id, a.id]);
    const khoa = await w.tdb.db
      .select({ khoa: tepTin.khoa })
      .from(tepTin)
      .where(eq(tepTin.doiTuongId, dich.ct2!));
    expect(new Set(khoa.map((k) => k.khoa)).size).toBe(2);
  });

  it('gửi lại cùng Idempotency-Key không tạo thêm file; URL không được lưu', async () => {
    const goi = () =>
      w.call('NV1', 'POST', '/v1/files', {
        key: 'file-lap-lai-0001',
        body: { loai: 'hop_dong', doi_tuong_id: dich.hd, ten_file: 'a.pdf', kich_thuoc: 5 },
      });
    const a = ok(await goi(), 201);
    const b = ok(await goi(), 201);
    expect(b.file.id).toBe(a.file.id);
    expect(new URL(b.tai_len.url).pathname).toBe(new URL(a.tai_len.url).pathname);
    const { rows } = await w.tdb.pool.query<{ r: string }>(
      "select response::text as r from sys.idempotency_key where key = 'file-lap-lai-0001'",
    );
    expect(rows[0]!.r).not.toContain('X-Amz');
  });

  it('từ chối loại file và kích thước không cho phép', async () => {
    loi(await khaiBao('NV1', 'chung_tu', dich.ct!, { ten_file: 'a.svg' }), 400, 'loai_tep');
    loi(await khaiBao('NV1', 'chung_tu', dich.ct!, { ten_file: 'a.html' }), 400, 'loai_tep');
    loi(
      await khaiBao('NV1', 'chung_tu', dich.ct!, { kich_thuoc: 20 * 1024 * 1024 + 1 }),
      400,
      'kich_thuoc_tep',
    );
    // Không nhận mã khách hay khóa do client đưa.
    loi(await khaiBao('NV1', 'chung_tu', dich.ct!, { khach_hang_id: w.kh.K3 }), 400);
  });
});

describe('quyền và phạm vi', () => {
  it('ngoài phạm vi: không khai báo, không liệt kê, không tải về', async () => {
    const f = await taiLen('NV1', 'chung_tu', dich.ct!);
    for (const who of ['NV2', 'NV3', 'TN2']) {
      loi(await khaiBao(who, 'chung_tu', dich.ct!), 404);
      loi(await w.call(who, 'GET', `/v1/files?loai=chung_tu&doi_tuong_id=${dich.ct}`), 404);
      loi(await w.call(who, 'GET', `/v1/files/${f.id}/download-url`), 404);
    }
    // Mảng Pháp lý không thấy chứng từ kế toán, kể cả của khách trong cây.
    loi(await khaiBao('PL', 'chung_tu', dich.ct3!), 404);
    // Khách hàng và nhà cung cấp đăng nhập bị chặn.
    for (const who of ['KHA', 'NCC']) {
      loi(await w.call(who, 'GET', `/v1/files/${f.id}/download-url`), 403);
      loi(await khaiBao(who, 'chung_tu', dich.ct!), 403);
    }
    loi(await w.call(null, 'GET', `/v1/files/${f.id}/download-url`), 401);
  });

  it('chỉ người khai báo mới hoàn tất được; id lạ là 404', async () => {
    const r = ok(await khaiBao('NV1', 'chung_tu', dich.ct!), 201);
    await put(r.tai_len);
    loi(await w.call('AD', 'POST', `/v1/files/${r.file.id}:complete`), 404);
    loi(await w.call('AD', 'GET', '/v1/files/abc/download-url'), 404);
    loi(
      await w.call('AD', 'GET', '/v1/files/00000000-0000-0000-0000-000000000000/download-url'),
      404,
    );
  });

  it('mục chứng từ đã lưu trữ: xem được, không tải thêm', async () => {
    const f = await taiLen('NV3', 'chung_tu', dich.ct3!);
    await w.tdb.db.update(hoSoChungTu).set({ luuTru: true }).where(eq(hoSoChungTu.id, dich.ct3!));
    loi(await khaiBao('NV3', 'chung_tu', dich.ct3!), 409, 'khong_tai_duoc');
    ok(await w.call('NV3', 'GET', `/v1/files/${f.id}/download-url`));
  });
});

describe('tham chiếu `tep:` trong trường link', () => {
  it('chứng từ: nhận file của chính mục, giữ link Drive cũ; từ chối file chỗ khác', async () => {
    const f = await taiLen('NV1', 'chung_tu', dich.ct!);
    const khac = await taiLen('NV1', 'chung_tu', dich.ct2!);
    const drive = 'https://drive.example.test/file/cu.pdf';
    const r = ok(await suaChungTu('NV1', dich.ct!, { link_file: `${drive}\n${f.tham_chieu}` }));
    expect(r.link_file).toBe(`${drive}\n${f.tham_chieu}`);
    loi(await suaChungTu('NV1', dich.ct!, { link_file: khac.tham_chieu }), 400, 'tep_khong_hop_le');
    const cho = ok(await khaiBao('NV1', 'chung_tu', dich.ct!), 201);
    loi(
      await suaChungTu('NV1', dich.ct!, { link_file: cho.file.tham_chieu }),
      400,
      'tep_khong_hop_le',
    );
    loi(await suaChungTu('NV1', dich.ct!, { link_file: 'tep:khong-phai-id' }), 400);
  });

  it('hợp đồng: bản ký nhận `tep:`, `link_file` thì không', async () => {
    const f = await taiLen('NV1', 'hop_dong', dich.hd!);
    const sua = async (body: object) => {
      const v = ok(await w.call('NV1', 'GET', `/v1/contracts/${dich.hd}`)).version as number;
      return w.call('NV1', 'PATCH', `/v1/contracts/${dich.hd}`, { body, version: v });
    };
    expect(ok(await sua({ link_ban_ky: f.tham_chieu })).link_ban_ky).toBe(f.tham_chieu);
    loi(await sua({ link_file: f.tham_chieu }), 400, 'tep_khong_hop_le');
    const ct = await taiLen('NV1', 'chung_tu', dich.ct!);
    loi(await sua({ link_ban_ky: ct.tham_chieu }), 400, 'tep_khong_hop_le');
  });

  it('báo cáo bắt buộc file: gửi duyệt được bằng file tải lên', async () => {
    const lenh = async (who: string, ten: string, body: object) => {
      const v = ok(await w.call('AD', 'GET', `/v1/reports/${dich.bc}`)).version as number;
      return w.call(who, 'POST', `/v1/reports/${dich.bc}:${ten}`, { body, version: v });
    };
    loi(await lenh('NV1', 'submit', {}), 400);
    const ct = await taiLen('NV1', 'chung_tu', dich.ct!);
    loi(await lenh('NV1', 'submit', { file: [ct.tham_chieu] }), 400, 'tep_khong_hop_le');
    loi(
      await w.call('NV1', 'POST', '/v1/reports', {
        body: {
          khach_hang_id: w.kh.K1,
          loai_bc: BC_FILE,
          ky: '2026-02',
          file_dinh_kem: [ct.tham_chieu],
        },
      }),
      400,
      'tep_khong_hop_le',
    );
    const f = await taiLen('NV1', 'bao_cao', dich.bc!);
    expect(ok(await lenh('NV1', 'submit', { file: [f.tham_chieu] })).file_dinh_kem).toEqual([
      f.tham_chieu,
    ]);
    const [row] = await w.tdb.db.select().from(baoCao).where(eq(baoCao.id, dich.bc!));
    expect(row!.trangThai).toBe('cho_tn_duyet');
  });
});

describe('người tải file lên không tự duyệt báo cáo', () => {
  it('tải file nhưng người khác đính và gửi: người tải vẫn không có nút duyệt', async () => {
    const bc = ok(
      await w.call('NV1', 'POST', '/v1/reports', {
        body: { khach_hang_id: w.kh.K1, loai_bc: BC_FILE, ky: '2026-03' },
      }),
      201,
    ).id as string;
    // TN1 (người duyệt cấp 1) tải file; NV1 đính file đó và gửi duyệt.
    const f = await taiLen('TN1', 'bao_cao', bc);
    const v = ok(await w.call('NV1', 'GET', `/v1/reports/${bc}`)).version as number;
    ok(
      await w.call('NV1', 'POST', `/v1/reports/${bc}:submit`, {
        body: { file: [f.tham_chieu] },
        version: v,
      }),
    );
    const xem = ok(await w.call('TN1', 'GET', `/v1/reports/${bc}`));
    expect(xem.thao_tac).not.toContain('approve');
    loi(await w.call('TN1', 'POST', `/v1/reports/${bc}:approve`, { version: xem.version }), 400);
    expect(ok(await w.call('AD', 'GET', `/v1/reports/${bc}`)).thao_tac).toContain('approve');
  });
});

describe('chưa cấu hình kho', () => {
  it('route file trả 503, không tạo dòng nào', async () => {
    const khong = await createCrmWorld();
    try {
      const hd = await taoHopDong(khong, 'HD9002', khong.kh.K1!);
      loi(
        await khong.call('NV1', 'POST', '/v1/files', {
          body: { loai: 'hop_dong', doi_tuong_id: hd, ten_file: 'a.pdf', kich_thuoc: 1 },
        }),
        503,
        'kho_file_chua_cau_hinh',
      );
      expect(await khong.tdb.db.select().from(tepTin)).toEqual([]);
    } finally {
      await khong.close();
    }
  });
});
