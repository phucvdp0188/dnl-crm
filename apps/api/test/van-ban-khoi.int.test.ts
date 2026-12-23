/**
 * Khối mẫu văn bản (S71): bộ mẫu mặc định của hệ cũ trên dữ liệu giả, qua báo giá → đơn → hợp
 * đồng → phụ lục. Đặt `SAMPLE_PDF_DIR` để ghi PDF mẫu ra thư mục đó.
 */
import { ENUM_NGHIEP_VU, KHOI_CHUA_HO_TRO } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bacThang, caiDat, dichVu, hopDong, mauVanBan, vanBan } from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';

const MAU = JSON.parse(
  readFileSync(
    new URL('../../../docs/input/golden/van-ban/mau-mac-dinh.json', import.meta.url),
    'utf8',
  ),
) as {
  ma_goc: string;
  ten: string;
  loai: string;
  ap_dung: string;
  mac_dinh: string;
  noi_dung: string;
}[];

/** Mẫu trong phạm vi S71 (không gồm mẫu đối tác, biên bản thanh lý). */
const TRONG_PHAM_VI = ['BG', 'BG_TV', 'BG_TH', 'XN', 'HD', 'HD_DK', 'HD_KT', 'PL', 'TT', 'TU'];

let w: CrmWorld;
const mauId: Record<string, string> = {};

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
  const db = w.tdb.db;
  await db
    .update(dichVu)
    .set({
      tgTu: 3,
      tgDen: 5,
      tgDonVi: 'ngay_lam_viec',
      hoSoCanChuanBi: 'CCCD của người đại diện\nĐiều lệ công ty',
      tvDeXuat: 'Soạn hồ sơ và nộp thay Quý khách.',
      tvLuuY: 'Tên doanh nghiệp không được trùng.',
      tvCongViec:
        'Soạn hồ sơ | 2 ngày làm việc | Bộ hồ sơ để ký\nNộp và nhận kết quả | 3 ngày làm việc | Giấy chứng nhận',
      tvNoiNop: 'Sở Tài chính',
      tvCamKetHoan: 'lam_lai_ho_so_mien_phi',
      moTa: 'Trọn gói, đã gồm soạn thảo',
    })
    .where(eq(dichVu.maDv, 'PL01'));
  await db
    .update(dichVu)
    .set({ cachTinhPhi: 'bac_thang', hoSoCanChuanBi: 'CCCD của người đại diện\nSổ phụ ngân hàng' })
    .where(eq(dichVu.maDv, 'KT01'));
  await db.insert(bacThang).values([
    { code: 'BT1', maDv: 'KT01', tuSoHd: 0, denSoHd: 20, mucPhi: '1500000', thuTu: 1 },
    { code: 'BT2', maDv: 'KT01', tuSoHd: 21, denSoHd: null, mucPhi: '2500000', thuTu: 2 },
  ]);
  await db.insert(caiDat).values(
    Object.entries({
      TenVietTat: 'DVT',
      MSTCongTy: '0000000000',
      DiaChiCongTy: '1 Đường Giả, Phường Thử, TP. Hồ Chí Minh',
      SDTCongTy: '0900000000',
      EmailCongTy: 'lienhe@example.test',
      NguoiDaiDienCongTy: 'Trần Thị Thử',
      ChucVuDaiDien: 'Giám đốc',
      NganHang_BIN: '970436',
      SoTK: '0000000000',
      ChuTaiKhoan: 'CONG TY DICH VU THU',
      NganHang: 'Ngân hàng Giả',
      DiaDanh: 'TP. Hồ Chí Minh',
    }).map(([ten, giaTri], i) => ({ code: `CDK${i}`, ten, giaTri })),
  );
  for (const [i, m] of MAU.entries()) {
    const [row] = await db
      .insert(mauVanBan)
      .values({
        code: `MAU${String(i + 1).padStart(3, '0')}`,
        tenMau: m.ten,
        loaiVb: (ENUM_NGHIEP_VU.LOAI_VB.ma_cua_nhan as Record<string, string>)[m.loai]!,
        noiDung: m.noi_dung,
        apDung: m.ap_dung || null,
        macDinh: m.mac_dinh === 'Có',
        kichHoat: true,
        maGoc: m.ma_goc,
      })
      .returning({ id: mauVanBan.id });
    mauId[m.ma_goc] = row!.id;
  }
});
afterAll(async () => {
  await w.close();
});

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};

const lapVb = async (body: Record<string, unknown>) =>
  ok(await w.call('AD', 'POST', '/v1/documents', { body }), 201);

async function pdf(id: string, ten: string) {
  const r = await w.app.inject({
    method: 'GET',
    url: `/v1/documents/${id}/pdf`,
    headers: { authorization: `Bearer ${w.token.AD}` },
  });
  expect(r.statusCode, ten).toBe(200);
  expect(r.rawPayload.subarray(0, 4).toString()).toBe('%PDF');
  const dir = process.env.SAMPLE_PDF_DIR;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${ten}.pdf`), r.rawPayload);
  }
}

async function baoGiaDaGui(them: Record<string, unknown> = {}) {
  const bg = ok(
    await w.call('NV1', 'POST', '/v1/quotes', {
      body: {
        khach_hang_id: w.kh.K1,
        dong: [
          { ma_dv: 'PL01', don_gia: 3_000_000 },
          { ma_dv: 'KT01', don_gia: 0 },
          { ma_dv: 'CKS01', don_gia: 1_000_000, cach_ban: 'gioi_thieu_ncc_thu' },
          { ma_dv: 'PL01', don_gia: 500_000, tuy_chon: true },
        ],
        ...them,
      },
    }),
    201,
  );
  const g = ok(await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:send`, { version: bg.version }));
  return g.bao_gia as { id: string; version: number };
}

describe('bộ mẫu mặc định', () => {
  it('lưu mẫu trong phạm vi không còn cảnh báo; mẫu đối tác được cảnh báo', async () => {
    for (const m of MAU) {
      const kq = ok(
        await w.call('AD', 'POST', '/v1/document-templates:check', {
          body: { noi_dung: m.noi_dung },
        }),
      );
      expect(kq.loi, m.ma_goc).toEqual([]);
      const chuaVe = KHOI_CHUA_HO_TRO.some((k) => m.noi_dung.includes(`[${k}]`));
      expect(kq.canh_bao.length > 0, m.ma_goc).toBe(chuaVe);
    }
  });

  it('báo giá → đơn → hợp đồng → phụ lục: chọn đúng mẫu, đủ biến, PDF dựng được', async () => {
    const bg = await baoGiaDaGui({
      tv_vv: 'Thành lập doanh nghiệp',
      tv_hien_trang: 'Quý khách cần lập công ty trong tháng.',
    });

    const vbBg = await lapVb({ loai_vb: 'bao_gia', bao_gia_id: bg.id });
    expect(vbBg.mau_id).toBe(mauId.BG);
    expect(vbBg.canh_bao).toEqual([]);
    expect(vbBg.bien).toMatchObject({
      CoQR: 'Có',
      CoTienDo: 'Có',
      CoHoSo: 'Có',
      CoBacThang: expect.anything(),
    });

    const acc = ok(
      await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:accept`, {
        body: {},
        version: bg.version,
      }),
    );
    const don = ok(await w.call('AD', 'GET', `/v1/orders/${acc.don_hang_id}`));

    // Kiểu mẫu chọn trên báo giá quyết định mẫu (`doc_pick_`).
    for (const [ma, mau_vb] of [
      ['BG', null],
      ['BG_TV', 'thu_de_xuat_dich_vu'],
      ['BG_TH', 'bao_gia_thuong_hieu'],
    ] as const) {
      const g = await baoGiaDaGui({
        ...(mau_vb ? { mau_vb } : {}),
        tv_vv: 'Thành lập doanh nghiệp',
        tv_hien_trang: 'Quý khách cần lập công ty trong tháng.\nMuốn có hóa đơn sớm.',
      });
      const vb = await lapVb({ loai_vb: 'bao_gia', bao_gia_id: g.id });
      expect(vb.mau_id, ma).toBe(mauId[ma]);
      expect(vb.canh_bao, ma).toEqual([]);
      await pdf(vb.id, ma);
    }

    const xn = await lapVb({ loai_vb: 'xac_nhan_don_hang', don_hang_id: don.id });
    expect(xn.bien.HanThanhToan).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(xn.bien.SoTienDeNghi).toBe((don.con_lai as number).toLocaleString('vi-VN'));
    expect(xn.bien.SoVB).toBe(don.code);
    await pdf(xn.id, 'XN');

    for (const [ma, mau_vb] of [
      ['HD', 'hop_dong_chuan'],
      ['HD_DK', 'hop_dong_kem_dieu_khoan_chung'],
    ] as const) {
      await w.tdb.db.update(hopDong).set({ mauVb: mau_vb }).where(eq(hopDong.id, acc.hop_dong_id));
      const vb = await lapVb({ loai_vb: 'hop_dong', hop_dong_id: acc.hop_dong_id });
      expect(vb.mau_id, ma).toBe(mauId[ma]);
      expect(vb.canh_bao, ma).toEqual([]);
      expect(vb.bien.XetRang).toContain('Bên A');
      expect(vb.bien.TongTien).toBe((don.tong_tien as number).toLocaleString('vi-VN'));
      await pdf(vb.id, ma);
    }

    const kt = await lapVb({
      loai_vb: 'hop_dong',
      hop_dong_id: acc.hop_dong_id,
      mau_id: mauId.HD_KT,
    });
    expect(kt.canh_bao).toEqual([]);
    await pdf(kt.id, 'HD_KT');

    for (const [ma, loai] of [
      ['TT', 'de_nghi_thanh_toan'],
      ['TU', 'de_nghi_tam_ung'],
    ] as const) {
      const vb = await lapVb({ loai_vb: loai, don_hang_id: don.id });
      expect(vb.canh_bao, ma).toEqual([]);
      expect(vb.bien.NoiDungCK).toBeTruthy();
      expect(vb.bien.SoVB).toBe(String(don.code).replace(/^DH/, ma));
      await pdf(vb.id, ma);
    }

    // Phụ lục chỉ lập cho hợp đồng đã rời Nháp.
    await w.tdb.db
      .update(hopDong)
      .set({ trangThai: 'hieu_luc' })
      .where(eq(hopDong.id, acc.hop_dong_id));
    const pl = ok(
      await w.call('AD', 'POST', `/v1/contracts/${acc.hop_dong_id}/addenda`, {
        body: { tieu_de: 'Bổ sung dịch vụ', noi_dung: 'Thêm một dịch vụ.', gia_tri_them: 500_000 },
      }),
      201,
    );
    expect(pl.van_ban.bien.TongTien).toBe('500.000');
    expect(pl.van_ban.canh_bao).toEqual([]);
    await pdf(pl.van_ban.id, 'PL');

    // Khối đối tác chưa vẽ: cảnh báo, vẫn dựng được PDF.
    const dt = await lapVb({
      loai_vb: 'hop_dong',
      hop_dong_id: acc.hop_dong_id,
      mau_id: mauId.HD_DT,
    });
    expect(dt.canh_bao.join(' ')).toContain('BANG_KHACH_CUOI');
    await pdf(dt.id, 'HD_DT');

    // Bản chụp trước S71 (khối không có trường mới) vẫn dựng được.
    await w.tdb.db
      .update(vanBan)
      .set({
        duLieu: {
          bien: { SoVB: 'CU-01' },
          khoi: {
            cong_ty: [],
            ben_khach: [],
            dich_vu: [{ ten_dv: 'Cũ', so_luong: 1, don_gia: 1, thanh_tien: 1, ghi_chu: null }],
            tong: { truoc_thue: 1, tien_vat: 0, tong_tien: 1 },
            bac_thang: [],
            ho_so: ['CCCD'],
            noi_dung_phu_luc: '',
            ten_cong_ty: 'Cũ',
            dia_chi_cong_ty: '',
          },
        },
      })
      .where(eq(vanBan.id, vbBg.id));
    const cu = ok(await w.call('AD', 'GET', `/v1/documents/${vbBg.id}`));
    expect(cu.canh_bao.join(' ')).toContain('QR');
    await pdf(vbBg.id, 'ban-chup-cu');
    expect(TRONG_PHAM_VI.every((ma) => mauId[ma])).toBe(true);
  });
});
