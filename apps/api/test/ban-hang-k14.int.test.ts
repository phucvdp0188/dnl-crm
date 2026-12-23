import { ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hopDong } from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';

let w: CrmWorld;
const homNay = ngay_viet_nam();

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
});
afterAll(async () => {
  await w.close();
});

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};

const MAU_HD = [
  '[QUOC_HIEU]',
  '# HỢP ĐỒNG DỊCH VỤ',
  '> Số: **{{SoVB}}**',
  '[BEN_A]',
  '[BEN_B]',
  '?{{SoBaoGia}} Theo báo giá {{SoBaoGia}}.',
  '[BANG_DICH_VU]',
  'Giá trị {{TongTien}} đồng (bằng chữ: {{TongTienChu}}).',
  '[KY_TEN: BÊN A = {{TenKH}} | BÊN B = {{TenCongTy}}]',
].join('\n');

const mau = (loai_vb: string, noi_dung: string, them: object = {}) =>
  w.call('AD', 'POST', '/v1/document-templates', {
    body: { ten_mau: `Mẫu ${loai_vb}`, loai_vb, noi_dung, mac_dinh: true, ...them },
  });

const DONG = [
  { ma_dv: 'KT01', don_gia: 2_000_000 },
  { ma_dv: 'PL01', don_gia: 3_000_000 },
];

async function baoGiaDaGui() {
  const bg = ok(
    await w.call('NV1', 'POST', '/v1/quotes', { body: { khach_hang_id: w.kh.K1, dong: DONG } }),
    201,
  );
  const g = ok(await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:send`, { version: bg.version }));
  return g.bao_gia as { id: string; version: number; code: string };
}

describe('phiên bản báo giá (C8)', () => {
  it('báo giá đã gửi: tạo phiên bản mới, bản cũ giữ nguyên và chỉ đọc; hợp đồng trỏ đúng phiên bản', async () => {
    const v1 = await baoGiaDaGui();
    const cu = ok(await w.call('NV1', 'GET', `/v1/quotes/${v1.id}`));
    expect(cu).toMatchObject({ phien_ban: 1, trang_thai: 'da_gui' });

    // Bản Nháp không tạo phiên bản (sửa trực tiếp).
    const nhap = ok(
      await w.call('NV1', 'POST', '/v1/quotes', { body: { khach_hang_id: w.kh.K1, dong: DONG } }),
      201,
    );
    const loiNhap = await w.call('NV1', 'POST', `/v1/quotes/${nhap.id}:revise`, {
      version: nhap.version,
    });
    expect(loiNhap.body.code).toBe('bao_gia_khong_tao_phien_ban');

    const v2 = ok(
      await w.call('NV1', 'POST', `/v1/quotes/${v1.id}:revise`, { version: v1.version }),
      201,
    );
    expect(v2).toMatchObject({ phien_ban: 2, trang_thai: 'nhap', goc_id: v1.id });
    expect(v2.id).not.toBe(v1.id);
    expect(v2.dong).toHaveLength(cu.dong.length);

    const sau = ok(await w.call('NV1', 'GET', `/v1/quotes/${v1.id}`));
    expect(sau.trang_thai).toBe('thay_the');
    expect(sau.tong_tien).toBe(cu.tong_tien);
    expect(sau.dong).toEqual(cu.dong);
    // Bản cũ không sửa, không gửi, không chấp nhận.
    expect(
      (
        await w.call('NV1', 'PATCH', `/v1/quotes/${v1.id}`, {
          body: { ghi_chu: 'x' },
          version: sau.version,
        })
      ).body.code,
    ).toBe('bao_gia_khong_sua');
    expect(
      (
        await w.call('NV1', 'POST', `/v1/quotes/${v1.id}:accept`, {
          body: {},
          version: sau.version,
        })
      ).body.code,
    ).toBe('bao_gia_khong_chap_nhan');
    expect(
      (await w.call('NV1', 'POST', `/v1/quotes/${v1.id}:revise`, { version: sau.version })).status,
    ).toBe(409);

    const ds = ok(await w.call('NV1', 'GET', `/v1/quotes/${v2.id}/versions`));
    expect(
      ds.rows.map((r: { phien_ban: number; hien_hanh: boolean }) => [r.phien_ban, r.hien_hanh]),
    ).toEqual([
      [1, false],
      [2, true],
    ]);
    const danhSach = ok(await w.call('NV1', 'GET', '/v1/quotes?limit=200'));
    const ids = danhSach.rows.map((r: { id: string }) => r.id);
    expect(ids).toContain(v2.id);
    expect(ids).not.toContain(v1.id);
    const tatCa = ok(await w.call('NV1', 'GET', `/v1/quotes?goc_id=${v2.id}`));
    expect(tatCa.rows).toHaveLength(2);

    // Gửi và chấp nhận bản 2: hợp đồng trỏ đúng bản 2, văn bản nêu "phiên bản 2".
    const g2 = ok(await w.call('NV1', 'POST', `/v1/quotes/${v2.id}:send`, { version: v2.version }));
    const acc = ok(
      await w.call('NV1', 'POST', `/v1/quotes/${v2.id}:accept`, {
        body: {},
        version: g2.bao_gia.version,
      }),
    );
    const [hd] = await w.tdb.db.select().from(hopDong).where(eq(hopDong.id, acc.hop_dong_id));
    expect(hd!.baoGiaId).toBe(v2.id);

    ok(await mau('hop_dong', MAU_HD), 201);
    const vb = ok(
      await w.call('NV1', 'POST', '/v1/documents', {
        body: { loai_vb: 'hop_dong', hop_dong_id: acc.hop_dong_id },
      }),
      201,
    );
    expect(vb.bien.SoBaoGia).toContain('phiên bản 2');
    expect(vb.bien.SoVB).toBe(acc.so_hop_dong);
  });

  it('người ngoài phạm vi không xem, không tạo phiên bản', async () => {
    const v1 = await baoGiaDaGui();
    expect((await w.call('NV2', 'GET', `/v1/quotes/${v1.id}/versions`)).status).toBe(404);
    expect(
      (await w.call('NV2', 'POST', `/v1/quotes/${v1.id}:revise`, { version: v1.version })).status,
    ).toBe(404);
    expect(
      (await w.call('KHA', 'POST', `/v1/quotes/${v1.id}:revise`, { version: v1.version })).status,
    ).toBe(403);
  });
});

describe('tạo hợp đồng trực tiếp', () => {
  it('Nháp có số, trong phạm vi khách; cờ tháng/trọn gói; lọc', async () => {
    const hd = ok(
      await w.call('NV1', 'POST', '/v1/contracts', {
        body: {
          khach_hang_id: w.kh.K1,
          loai_hd: 'dich_vu_ke_toan',
          gia_tri: 3_000_000,
          cach_tinh_gia: 'theo_thang',
          xet_rang: 'Xét rằng A',
        },
      }),
      201,
    );
    expect(hd).toMatchObject({
      trang_thai: 'nhap',
      cach_tinh_gia: 'theo_thang',
      gia_tri: 3_000_000,
      bao_gia_id: null,
      don_hang_id: null,
      xet_rang: 'Xét rằng A',
    });
    expect(hd.so_hd).toMatch(/^\d{3}\/\d{4}\//);
    expect(
      (await w.call('NV1', 'POST', '/v1/contracts', { body: { khach_hang_id: w.kh.K3 } })).body
        .code,
    ).toBe('out_of_scope');
    expect(
      (await w.call('KHA', 'POST', '/v1/contracts', { body: { khach_hang_id: w.kh.K1 } })).status,
    ).toBe(403);
    expect(
      (
        await w.call('NV1', 'POST', '/v1/contracts', {
          body: { khach_hang_id: w.kh.K1, tu_ngay: '2030-02-01', den_ngay: '2030-01-01' },
        })
      ).status,
    ).toBe(400);
    const ds = ok(
      await w.call('NV1', 'GET', '/v1/contracts?cach_tinh_gia=theo_thang&loai_hd=dich_vu_ke_toan'),
    );
    expect(ds.rows.map((r: { id: string }) => r.id)).toContain(hd.id);
    expect(
      ok(await w.call('NV1', 'GET', '/v1/contracts?cach_tinh_gia=tron_goi')).rows.map(
        (r: { id: string }) => r.id,
      ),
    ).not.toContain(hd.id);
    const csv = await w.app.inject({
      method: 'GET',
      url: '/v1/contracts:export',
      headers: { authorization: `Bearer ${w.token.NV1}` },
    });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body.startsWith('\uFEFFMã,Số hợp đồng')).toBe(true);
    expect(csv.body).toContain(hd.so_hd);
    expect(csv.body).toContain('Theo tháng');
  });
});

describe('mẫu văn bản', () => {
  it('chỉ CAIDAT ghi; kiểm cú pháp; một mẫu mặc định mỗi loại; xóa mềm', async () => {
    expect((await mau('bao_gia', '# X')).status).toBe(201);
    expect(
      (
        await w.call('NV1', 'POST', '/v1/document-templates', {
          body: { ten_mau: 'a', loai_vb: 'bao_gia', noi_dung: '# a' },
        })
      ).status,
    ).toBe(403);
    expect((await w.call('NV1', 'GET', '/v1/document-templates')).status).toBe(200);
    expect((await w.call('KHA', 'GET', '/v1/document-templates')).status).toBe(403);
    const loi = await mau('bao_gia', '[KHOI_LA]');
    expect(loi.status).toBe(400);
    const kt = ok(
      await w.call('AD', 'POST', '/v1/document-templates:check', {
        body: { noi_dung: '[DOI_SOAT]\n{{A}}' },
      }),
    );
    expect(kt).toMatchObject({ loi: [], bien: ['A'] });
    expect(kt.canh_bao[0]).toContain('DOI_SOAT');

    const m2 = ok(await mau('bao_gia', '# Mẫu hai'), 201);
    const ds = ok(await w.call('NV1', 'GET', '/v1/document-templates?loai_vb=bao_gia'));
    expect(ds.rows.filter((m: { mac_dinh: boolean }) => m.mac_dinh)).toHaveLength(1);
    expect(ds.rows.find((m: { mac_dinh: boolean }) => m.mac_dinh).id).toBe(m2.id);
    const ct = ok(await w.call('NV1', 'GET', `/v1/document-templates/${m2.id}`));
    expect(ct.noi_dung).toBe('# Mẫu hai');
    expect(
      (await w.call('NV1', 'DELETE', `/v1/document-templates/${m2.id}`, { version: ct.version }))
        .status,
    ).toBe(403);
    expect(
      (await w.call('AD', 'DELETE', `/v1/document-templates/${m2.id}`, { version: ct.version }))
        .status,
    ).toBe(204);
    expect((await w.call('NV1', 'GET', `/v1/document-templates/${m2.id}`)).status).toBe(404);
  });

  it('văn bản cho doanh nghiệp, hộ kinh doanh dự kiến và cá nhân; PDF dựng được; mẫu đổi không đổi bản cũ', async () => {
    const m = ok(
      await mau('bao_gia', MAU_HD.replace('HỢP ĐỒNG DỊCH VỤ', 'THƯ ĐỀ XUẤT'), {
        ten_mau: 'Báo giá thử',
      }),
      201,
    );
    const kieu = [
      {
        loai_kh: 'doanh_nghiep',
        ten_khach: 'Công ty DN Thử',
        mst: '0101234567',
        nguoi_lien_he: 'Nguyễn Văn A',
        chuc_vu_ndd: 'Giám đốc',
        nhan: ['Tên doanh nghiệp', 'Mã số thuế', 'Người đại diện'],
      },
      {
        loai_kh: 'ho_kinh_doanh',
        ten_khach: 'Hộ KD Thử',
        cccd: '012345678901',
        nguoi_lien_he: 'Trần Thị B',
        nhan: ['Hộ kinh doanh', 'Chủ hộ', 'CCCD'],
      },
      {
        loai_kh: 'ca_nhan',
        ten_khach: 'Lê Văn C',
        cccd: '098765432109',
        ten_dn_du_kien: 'Công ty Dự Kiến',
        nhan: ['Doanh nghiệp dự kiến thành lập', 'CCCD'],
      },
    ];
    for (const k of kieu) {
      const { nhan, ...bgBody } = k;
      const bg = ok(
        await w.call('NV1', 'POST', '/v1/quotes', { body: { ...bgBody, dong: DONG } }),
        201,
      );
      const vb = ok(
        await w.call('NV1', 'POST', '/v1/documents', {
          body: { loai_vb: 'bao_gia', bao_gia_id: bg.id, mau_id: m.id },
        }),
        201,
      );
      expect(vb).toMatchObject({
        trang_thai: 'nhap',
        phien_ban: 1,
        khoa: false,
        khach_hang_id: null,
      });
      const nhanBen = vb.dong
        .filter((d: { kieu: string; ten?: string }) => d.kieu === 'khoi')
        .map((d: { ten: string }) => d.ten);
      expect(nhanBen).toEqual(['QUOC_HIEU', 'BEN_A', 'BEN_B', 'BANG_DICH_VU', 'KY_TEN']);
      const pdf = await w.app.inject({
        method: 'GET',
        url: `/v1/documents/${vb.id}/pdf`,
        headers: { authorization: `Bearer ${w.token.NV1}` },
      });
      expect(pdf.statusCode).toBe(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(pdf.rawPayload.subarray(0, 4).toString()).toBe('%PDF');
      void nhan;
    }
    // Đổi mẫu sau đó không đổi văn bản đã sinh.
    const bg = ok(
      await w.call('NV1', 'POST', '/v1/quotes', { body: { khach_hang_id: w.kh.K1, dong: DONG } }),
      201,
    );
    const vb = ok(
      await w.call('NV1', 'POST', '/v1/documents', {
        body: { loai_vb: 'bao_gia', bao_gia_id: bg.id, mau_id: m.id },
      }),
      201,
    );
    const mm = ok(await w.call('AD', 'GET', `/v1/document-templates/${m.id}`));
    ok(
      await w.call('AD', 'PATCH', `/v1/document-templates/${m.id}`, {
        body: { noi_dung: '# Đã đổi' },
        version: mm.version,
      }),
    );
    const lai = ok(await w.call('NV1', 'GET', `/v1/documents/${vb.id}`));
    expect(lai.dong).toEqual(vb.dong);
  });
});

describe('vòng đời văn bản (C8): Nháp sửa, Đã gửi → phiên bản mới, Đã ký khóa', () => {
  it('không có đường mở khóa; thay đổi hợp đồng đã ký bằng phụ lục', async () => {
    ok(
      await mau(
        'phu_luc_hop_dong',
        [
          '[QUOC_HIEU]',
          '# PHỤ LỤC',
          '> Số: **{{SoPL}}**',
          '- Căn cứ hợp đồng {{SoHDGoc}}',
          '?{{DenNgayMoi}} Gia hạn đến **{{DenNgayMoi}}**',
          '[NOI_DUNG_PHU_LUC]',
          '[KY_TEN]',
        ].join('\n'),
      ),
      201,
    );
    const hd = ok(
      await w.call('NV1', 'POST', '/v1/contracts', {
        body: {
          khach_hang_id: w.kh.K1,
          gia_tri: 12_000_000,
          den_ngay: '2099-12-31',
          xet_rang: 'x',
        },
      }),
      201,
    );
    // Hợp đồng Nháp: chưa lập phụ lục.
    expect(
      (await w.call('NV1', 'POST', `/v1/contracts/${hd.id}/addenda`, { body: { tieu_de: 'x' } }))
        .body.code,
    ).toBe('hop_dong_khong_lap_phu_luc');
    const act = ok(
      await w.call('NV1', 'POST', `/v1/contracts/${hd.id}:activate`, { version: hd.version }),
    );
    expect(act.trang_thai).toBe('hieu_luc');

    ok(await mau('hop_dong', MAU_HD, { ten_mau: 'HĐ' }), 201);
    const d1 = ok(
      await w.call('NV1', 'POST', '/v1/documents', {
        body: { loai_vb: 'hop_dong', hop_dong_id: hd.id },
      }),
      201,
    );
    const sua = ok(
      await w.call('NV1', 'PATCH', `/v1/documents/${d1.id}`, {
        body: { bien: { TongTien: '9.999' } },
        version: d1.version,
      }),
    );
    expect(sua.bien.TongTien).toBe('9.999');
    const gui = ok(
      await w.call('NV1', 'POST', `/v1/documents/${d1.id}:send`, { version: sua.version }),
    );
    expect(gui.trang_thai).toBe('da_gui');
    // Đã gửi: không sửa tại chỗ.
    expect(
      (
        await w.call('NV1', 'PATCH', `/v1/documents/${d1.id}`, {
          body: { tieu_de: 'x' },
          version: gui.version,
        })
      ).body.code,
    ).toBe('van_ban_da_gui');
    const d2 = ok(
      await w.call('NV1', 'POST', `/v1/documents/${d1.id}:revise`, { version: gui.version }),
      201,
    );
    expect(d2).toMatchObject({ phien_ban: 2, trang_thai: 'nhap', goc_id: d1.id });
    expect(d2.bien.TongTien).toBe('9.999');
    expect(ok(await w.call('NV1', 'GET', `/v1/documents/${d1.id}`)).trang_thai).toBe('thay_the');
    const ds = ok(await w.call('NV1', 'GET', `/v1/documents?hop_dong_id=${hd.id}`));
    expect(ds.rows.map((r: { id: string }) => r.id)).toEqual([d2.id]);
    const ky = ok(
      await w.call('NV1', 'POST', `/v1/documents/${d2.id}:sign`, {
        body: { ngay_ky: homNay },
        version: d2.version,
      }),
    );
    expect(ky).toMatchObject({ trang_thai: 'da_ky', khoa: true, ngay_ky: homNay });
    // Đã ký: khóa tuyệt đối, kể cả Admin.
    for (const who of ['NV1', 'AD']) {
      expect(
        (
          await w.call(who, 'PATCH', `/v1/documents/${d2.id}`, {
            body: { tieu_de: 'x' },
            version: ky.version,
          })
        ).body.code,
      ).toBe('van_ban_da_ky');
      expect(
        (await w.call(who, 'POST', `/v1/documents/${d2.id}:revise`, { version: ky.version })).body
          .code,
      ).toBe('van_ban_da_ky');
      expect(
        (
          await w.call(who, 'POST', `/v1/documents/${d2.id}:sign`, {
            body: {},
            version: ky.version,
          })
        ).body.code,
      ).toBe('van_ban_da_ky');
    }

    // Phụ lục: gia hạn + giá trị thêm, áp dụng khi ký.
    const pl = ok(
      await w.call('NV1', 'POST', `/v1/contracts/${hd.id}/addenda`, {
        body: {
          tieu_de: 'Gia hạn',
          den_ngay_moi: '2100-12-31',
          gia_tri_them: 1_000_000,
          noi_dung: 'Bổ sung điều khoản X',
        },
      }),
      201,
    );
    expect(pl.phu_luc).toMatchObject({ so_pl: `${hd.so_hd}/PL01`, trang_thai: 'nhap' });
    expect(pl.van_ban).toMatchObject({ loai_vb: 'phu_luc_hop_dong', trang_thai: 'nhap' });
    const truoc = ok(await w.call('NV1', 'GET', `/v1/contracts/${hd.id}`));
    expect(truoc).toMatchObject({ den_ngay: '2099-12-31', gia_tri: 12_000_000 });
    ok(
      await w.call('NV1', 'POST', `/v1/documents/${pl.van_ban.id}:sign`, {
        body: {},
        version: pl.van_ban.version,
      }),
    );
    const sau = ok(await w.call('NV1', 'GET', `/v1/contracts/${hd.id}`));
    expect(sau).toMatchObject({ den_ngay: '2100-12-31', gia_tri: 13_000_000 });
    const dsPl = ok(await w.call('NV1', 'GET', `/v1/contracts/${hd.id}/addenda`));
    expect(dsPl.rows[0]).toMatchObject({ trang_thai: 'da_ky', ngay_ky: homNay });
    // Phụ lục thứ hai lấy số tiếp theo; ký lại phụ lục đã ký bị chặn.
    const pl2 = ok(
      await w.call('NV1', 'POST', `/v1/contracts/${hd.id}/addenda`, { body: { tieu_de: 'Lần 2' } }),
      201,
    );
    expect(pl2.phu_luc.so_pl).toBe(`${hd.so_hd}/PL02`);
    expect(
      (
        await w.call('NV1', 'POST', `/v1/addenda/${pl.phu_luc.id}:sign`, {
          body: {},
          version: dsPl.rows[0].version,
        })
      ).status,
    ).toBe(409);
    // Ngày hết hạn mới phải sau hạn hiện tại.
    expect(
      (
        await w.call('NV1', 'POST', `/v1/contracts/${hd.id}/addenda`, {
          body: { tieu_de: 'x', den_ngay_moi: '2001-01-01' },
        })
      ).status,
    ).toBe(400);
  });

  it('quyền theo hồ sơ gốc: ngoài phạm vi, khách hàng, nhà cung cấp', async () => {
    const hd = ok(
      await w.call('NV1', 'POST', '/v1/contracts', { body: { khach_hang_id: w.kh.K1 } }),
      201,
    );
    const d = ok(
      await w.call('NV1', 'POST', '/v1/documents', {
        body: { loai_vb: 'hop_dong', hop_dong_id: hd.id },
      }),
      201,
    );
    for (const [who, st] of [
      ['NV2', 404],
      ['NV3', 404],
      ['KHA', 403],
      ['NCC', 403],
    ] as const) {
      expect((await w.call(who, 'GET', `/v1/documents/${d.id}`)).status, who).toBe(st);
      expect((await w.call(who, 'GET', `/v1/documents?hop_dong_id=${hd.id}`)).status, who).toBe(
        st === 404 ? 404 : 403,
      );
      expect(
        (
          await w.call(who, 'POST', '/v1/documents', {
            body: { loai_vb: 'hop_dong', hop_dong_id: hd.id },
          })
        ).status,
        who,
      ).toBe(st === 404 ? 404 : 403);
    }
    expect((await w.call('NV2', 'GET', `/v1/documents/${d.id}/pdf`)).status).toBe(404);
    expect(
      (
        await w.call('NV2', 'PATCH', `/v1/documents/${d.id}`, {
          body: { tieu_de: 'x' },
          version: d.version,
        })
      ).status,
    ).toBe(404);
    expect((await w.call('NV1', 'GET', '/v1/documents')).status).toBe(400);
    // Khách khác nhau trong cùng một yêu cầu.
    const bg = ok(
      await w.call('NV1', 'POST', '/v1/quotes', { body: { khach_hang_id: w.kh.K1, dong: DONG } }),
      201,
    );
    expect(
      (
        await w.call('NV1', 'POST', '/v1/documents', {
          body: { loai_vb: 'hop_dong', bao_gia_id: bg.id, khach_hang_id: w.kh.K2 },
        })
      ).status,
    ).toBe(400);
    // Không chèn biến lạ: tên biến chỉ gồm chữ, số, gạch dưới.
    expect(
      (
        await w.call('NV1', 'POST', '/v1/documents', {
          body: { loai_vb: 'hop_dong', hop_dong_id: hd.id, bien: { 'a b': 'x' } },
        })
      ).status,
    ).toBe(400);
  });
});

describe('tổng quan bán hàng (golden: ba đơn ở ranh giới hai kỳ)', () => {
  const ky = (tu: string, den: string, who = 'QL') =>
    w.call(who, 'GET', `/v1/sales/overview?ky=tuy&tu=${tu}&den=${den}`);
  const don = async (ngay: string, giaTien: number) =>
    ok(
      await w.call('NV1', 'POST', '/v1/orders', {
        body: {
          khach_hang_id: w.kh.K1,
          ngay_dang_ky: ngay,
          dong: [{ ma_dv: 'PL01', don_gia: giaTien, thue_vat: 'vat_0' }],
        },
      }),
      201,
    );
  const thu = (id: string, so_tien: number, ngay: string) =>
    w.call('NV1', 'POST', `/v1/orders/${id}/payments`, { body: { so_tien, ngay } });

  it('doanh thu theo ngày đăng ký, đã thu theo ngày thu, đơn hủy không tính', async () => {
    const A = await don('2026-01-31', 1_000_000);
    ok(await thu(A.id, 400_000, '2026-01-31'), 201);
    ok(await thu(A.id, 600_000, '2026-02-01'), 201);
    const B = await don('2026-02-01', 2_000_000);
    ok(await thu(B.id, 500_000, '2026-02-01'), 201);
    ok(
      await w.call('QL', 'POST', `/v1/orders/${B.id}:refund`, {
        body: { so_tien: 500_000, ngay: '2026-02-02' },
      }),
      201,
    );
    const bx = ok(await w.call('NV1', 'GET', `/v1/orders/${B.id}`));
    ok(
      await w.call('NV1', 'POST', `/v1/orders/${B.id}:move-status`, {
        body: { trang_thai: 'huy' },
        version: bx.version,
      }),
    );
    await don('2026-02-01', 3_000_000);

    const t1 = ok(await ky('2026-01-01', '2026-01-31'));
    expect(t1).toMatchObject({ don_moi: 1, don_huy: 0, doanh_thu: 1_000_000, da_thu: 400_000 });
    const t2 = ok(await ky('2026-02-01', '2026-02-28'));
    expect(t2).toMatchObject({
      don_moi: 1,
      don_huy: 1,
      doanh_thu: 3_000_000,
      da_thu: 600_000,
      da_hoan: 500_000,
    });
    expect(t2.con_phai_thu).toBeGreaterThanOrEqual(3_000_000);
    expect(t2.so_ky_truoc.doanh_thu).toBe(200);
    expect(t2.khach_no_lon.length).toBeGreaterThan(0);
    expect(t2.top_khach[0]).toMatchObject({ so_don: 1, doanh_thu: 3_000_000 });
    // Cả hai tháng cộng lại bằng tổng từng tháng.
    const t3 = ok(await ky('2026-01-01', '2026-02-28'));
    expect(t3).toMatchObject({ don_moi: 2, doanh_thu: 4_000_000, da_thu: 1_000_000 });
  });

  it('giá vốn chỉ cho người có GIA_NHAP; phạm vi và quyền', async () => {
    const ad = ok(await ky('2026-02-01', '2026-02-28', 'AD'));
    expect(typeof ad.gia_von).toBe('number');
    const nv = ok(await ky('2026-02-01', '2026-02-28', 'NV1'));
    expect(nv.gia_von).toBeNull();
    expect(nv.loi_nhuan).toBeNull();
    expect(nv.doanh_thu).toBe(3_000_000);
    // Nhân viên khác (khách khác) không thấy đơn của K1.
    const nv2 = ok(await ky('2026-02-01', '2026-02-28', 'NV2'));
    expect(nv2).toMatchObject({ don_moi: 0, doanh_thu: 0, da_thu: 0, con_phai_thu: 0 });
    for (const who of ['KHA', 'NCC'])
      expect((await ky('2026-02-01', '2026-02-28', who)).status, who).toBe(403);
    expect((await w.call(null, 'GET', '/v1/sales/overview')).status).toBe(401);
    expect((await w.call('QL', 'GET', '/v1/sales/overview?ky=sai')).status).toBe(400);
  });

  it('xuất CSV đơn hàng: theo phạm vi, cột giá vốn chỉ khi có GIA_NHAP; PDF đơn', async () => {
    const lay = (who: string) =>
      w.app.inject({
        method: 'GET',
        url: '/v1/orders:export',
        headers: { authorization: `Bearer ${w.token[who]}` },
      });
    const nv = await lay('NV1');
    expect(nv.statusCode).toBe(200);
    expect(nv.body.startsWith('\uFEFFMã đơn,')).toBe(true);
    expect(nv.body).not.toContain('Giá vốn');
    expect(nv.body.split('\r\n').length).toBeGreaterThan(3);
    const ad = await lay('AD');
    expect(ad.body).toContain('Giá vốn,Lợi nhuận');
    const nv2 = await lay('NV2');
    expect(nv2.body.trim().split('\r\n')).toHaveLength(1);
    expect((await lay('KHA')).statusCode).toBe(403);
    const lst = ok(await w.call('NV1', 'GET', '/v1/orders?limit=1'));
    const pdf = await w.app.inject({
      method: 'GET',
      url: `/v1/orders/${lst.rows[0].id}/pdf`,
      headers: { authorization: `Bearer ${w.token.NV1}` },
    });
    expect(pdf.rawPayload.subarray(0, 4).toString()).toBe('%PDF');
    expect(
      (
        await w.app.inject({
          method: 'GET',
          url: `/v1/orders/${lst.rows[0].id}/pdf`,
          headers: { authorization: `Bearer ${w.token.NV2}` },
        })
      ).statusCode,
    ).toBe(404);
    const bg = await w.app.inject({
      method: 'GET',
      url: '/v1/quotes:export',
      headers: { authorization: `Bearer ${w.token.NV1}` },
    });
    expect(bg.body.startsWith('\uFEFFMã báo giá,Phiên bản')).toBe(true);
  });
});
