/**
 * Bộ mẫu văn bản trong `docs/mau-van-ban` (S73): kiểm cú pháp, lập đủ văn bản trên dữ liệu giả,
 * không khối nào thiếu và không biến bắt buộc nào in ra trống. Đặt `SAMPLE_PDF_DIR` để ghi PDF
 * (bản sạch và bản có ghi chú cần duyệt).
 */
import { eq } from 'drizzle-orm';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bacThang, caiDat, dichVu, hopDong, khachHang, mauVanBan } from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';

const BO_MAU = [
  { ma: 'BG', tep: 'bg', loai: 'bao_gia', md: true },
  { ma: 'XN', tep: 'xn', loai: 'xac_nhan_don_hang', md: true },
  { ma: 'HD', tep: 'hd', loai: 'hop_dong', md: true },
  { ma: 'HD_KT', tep: 'hd-kt', loai: 'hop_dong', md: false, ap_dung: 'Kế toán, Thuế, Bảo hiểm' },
  { ma: 'PL', tep: 'pl', loai: 'phu_luc_hop_dong', md: true },
  { ma: 'TT', tep: 'tt', loai: 'de_nghi_thanh_toan', md: true },
  { ma: 'TL', tep: 'tl', loai: 'bien_ban_thanh_ly_hop_dong', md: true },
  { ma: 'TU', tep: 'tu', loai: 'de_nghi_tam_ung', md: true },
  { ma: 'BG_TV', tep: 'bg-tv', loai: 'bao_gia', md: false },
  { ma: 'UQ', tep: 'uq', loai: 'giay_uy_quyen', md: true },
];

const docMau = (tep: string) =>
  readFileSync(new URL(`../../../docs/mau-van-ban/${tep}.txt`, import.meta.url), 'utf8');

/** Biến còn lại sau khi bỏ dòng, đoạn có điều kiện thiếu: đều phải có giá trị. */
function bienBiTrong(noiDung: string, bien: Record<string, string>): string[] {
  const co = (t: string) => (bien[t] ?? '').trim() !== '';
  const thieu = new Set<string>();
  for (let dong of noiDung.split(/\r?\n/)) {
    const dk = /^\?\{\{(\w+)\}\}\s+(.*)$/.exec(dong);
    if (dk) {
      if (!co(dk[1]!)) continue;
      dong = dk[2]!;
    }
    dong = dong.replace(
      /\?\{\{(\w+)\}\}\[((?:[^[\]]|\{\{\w+\}\})*)\]/g,
      (_, t: string, d: string) => (co(t) ? d : ''),
    );
    for (const m of dong.matchAll(/\{\{(\w+)\}\}/g)) if (!co(m[1]!)) thieu.add(m[1]!);
  }
  return [...thieu];
}

interface Vb {
  id: string;
  version: number;
  mau_id: string;
  canh_bao: string[];
  bien: Record<string, string>;
  dong: unknown;
}

let w: CrmWorld;
const mauId: Record<string, string> = {};

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
  const db = w.tdb.db;
  await db
    .update(khachHang)
    .set({
      tenDn: 'CÔNG TY TNHH THƯƠNG MẠI MẪU',
      loaiKh: 'doanh_nghiep',
      mst: '0000000001',
      diaChi: '2 Đường Giả, Phường Thử, TP. Hồ Chí Minh',
      nguoiDaiDien: 'Nguyễn Văn Mẫu',
      chucVuNdd: 'Giám đốc',
      sdt: '0900000001',
      email: 'khach@example.test',
    })
    .where(eq(khachHang.id, w.kh.K1!));
  await db
    .update(dichVu)
    .set({
      tgTu: 3,
      tgDen: 5,
      tgDonVi: 'ngay_lam_viec',
      hoSoCanChuanBi: 'CCCD của người đại diện\nĐiều lệ công ty',
      tvDeXuat: 'Soạn hồ sơ và nộp thay Quý khách.',
      tvLuuY: 'Tên doanh nghiệp không được trùng với tên đã đăng ký.',
      tvCongViec:
        'Soạn hồ sơ | 2 ngày làm việc | Bộ hồ sơ để ký\nNộp và nhận kết quả | 3 ngày làm việc | Giấy chứng nhận',
      tvNoiNop: 'Cơ quan đăng ký kinh doanh',
      tvCamKetHoan: 'lam_lai_ho_so_mien_phi',
      moTa: 'Trọn gói, đã gồm soạn thảo hồ sơ',
    })
    .where(eq(dichVu.maDv, 'PL01'));
  await db
    .update(dichVu)
    .set({ cachTinhPhi: 'bac_thang', hoSoCanChuanBi: 'Sổ phụ ngân hàng\nHóa đơn đầu vào, đầu ra' })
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
      HanThanhToanNgay: '10',
      HanNopChungTu: '05',
      TamUngPhanTram: '50',
    }).map(([ten, giaTri], i) => ({ code: `CDB${i}`, ten, giaTri })),
  );
  for (const [i, m] of BO_MAU.entries()) {
    const [row] = await db
      .insert(mauVanBan)
      .values({
        code: `MAU${String(i + 1).padStart(3, '0')}`,
        tenMau: m.ma,
        loaiVb: m.loai,
        noiDung: docMau(m.tep),
        apDung: m.ap_dung ?? null,
        macDinh: m.md,
        kichHoat: true,
        maGoc: m.ma,
      })
      .returning({ id: mauVanBan.id });
    mauId[m.ma] = row!.id;
  }
});
afterAll(async () => {
  await w.close();
});

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};

async function ghiPdf(id: string, ten: string) {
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

/** Kiểm một văn bản vừa lập: đúng mẫu, đủ biến, dựng được PDF bản sạch và bản duyệt. */
async function kiem(ma: string, vb: Vb) {
  const tep = BO_MAU.find((m) => m.ma === ma)!.tep;
  expect(vb.mau_id, ma).toBe(mauId[ma]);
  expect(vb.canh_bao, ma).toEqual([]);
  expect(bienBiTrong(docMau(tep), vb.bien), ma).toEqual([]);
  const chu = JSON.stringify(vb.dong);
  expect(chu, ma).not.toContain('{{');
  expect(chu, ma).not.toContain('CẦN DUYỆT');
  await ghiPdf(vb.id, tep);
  const duyet = ok(
    await w.call('AD', 'PATCH', `/v1/documents/${vb.id}`, {
      body: { bien: { GhiChuDuyet: '1' } },
      version: vb.version,
    }),
  );
  if (docMau(tep).includes('GhiChuDuyet')) {
    expect(JSON.stringify(duyet.dong), ma).toContain('CẦN DUYỆT');
    await ghiPdf(vb.id, `${tep}-duyet`);
  }
}

const lapVb = async (body: Record<string, unknown>) =>
  ok(await w.call('AD', 'POST', '/v1/documents', { body }), 201);

async function baoGiaDaGui(
  dong: Record<string, unknown>[] = [
    { ma_dv: 'PL01', don_gia: 3_000_000 },
    { ma_dv: 'KT01', don_gia: 0 },
  ],
) {
  const bg = ok(
    await w.call('NV1', 'POST', '/v1/quotes', {
      body: {
        khach_hang_id: w.kh.K1,
        tv_vv: 'Thành lập doanh nghiệp và kế toán trọn gói',
        tv_hien_trang: 'Quý khách cần lập công ty trong tháng.\nMuốn có người làm sổ sách ngay.',
        dong,
      },
    }),
    201,
  );
  const g = ok(await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:send`, { version: bg.version }));
  return g.bao_gia as { id: string; version: number };
}

describe('bộ mẫu docs/mau-van-ban', () => {
  it('mỗi mẫu qua kiem_mau không lỗi, không cảnh báo', async () => {
    for (const m of BO_MAU) {
      const kq = ok(
        await w.call('AD', 'POST', '/v1/document-templates:check', {
          body: { noi_dung: docMau(m.tep) },
        }),
      );
      expect(kq.loi, m.ma).toEqual([]);
      expect(kq.canh_bao, m.ma).toEqual([]);
    }
  });

  it('lập đủ 10 văn bản trên dữ liệu giả', async () => {
    const bg = await baoGiaDaGui();
    await kiem('BG', await lapVb({ loai_vb: 'bao_gia', bao_gia_id: bg.id }));
    const bgTv = await baoGiaDaGui();
    await kiem(
      'BG_TV',
      await lapVb({ loai_vb: 'bao_gia', bao_gia_id: bgTv.id, mau_id: mauId.BG_TV }),
    );

    const acc = ok(
      await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:accept`, { body: {}, version: bg.version }),
    );
    const don = acc.don_hang_id as string;
    await w.tdb.db
      .update(hopDong)
      .set({ tuNgay: '2027-01-01', denNgay: '2027-12-31', ngayKy: '2026-12-20' })
      .where(eq(hopDong.id, acc.hop_dong_id));

    await kiem('XN', await lapVb({ loai_vb: 'xac_nhan_don_hang', don_hang_id: don }));
    await kiem(
      'HD',
      await lapVb({ loai_vb: 'hop_dong', hop_dong_id: acc.hop_dong_id, mau_id: mauId.HD }),
    );
    // Hợp đồng kế toán trên một báo giá dịch vụ kế toán hằng tháng.
    const bgKt = await baoGiaDaGui([{ ma_dv: 'KT01', don_gia: 1_500_000 }]);
    const accKt = ok(
      await w.call('NV1', 'POST', `/v1/quotes/${bgKt.id}:accept`, {
        body: {},
        version: bgKt.version,
      }),
    );
    await w.tdb.db
      .update(hopDong)
      .set({ tuNgay: '2027-01-01', denNgay: '2027-12-31' })
      .where(eq(hopDong.id, accKt.hop_dong_id));
    await kiem('HD_KT', await lapVb({ loai_vb: 'hop_dong', hop_dong_id: accKt.hop_dong_id }));
    await kiem('TT', await lapVb({ loai_vb: 'de_nghi_thanh_toan', don_hang_id: don }));
    await kiem('TU', await lapVb({ loai_vb: 'de_nghi_tam_ung', don_hang_id: don }));
    await kiem(
      'UQ',
      await lapVb({
        loai_vb: 'giay_uy_quyen',
        don_hang_id: don,
        bien: { NoiDungUQ: 'đăng ký thành lập doanh nghiệp' },
      }),
    );

    await w.tdb.db
      .update(hopDong)
      .set({ trangThai: 'hieu_luc' })
      .where(eq(hopDong.id, acc.hop_dong_id));
    const pl = ok(
      await w.call('AD', 'POST', `/v1/contracts/${acc.hop_dong_id}/addenda`, {
        body: {
          tieu_de: 'Bổ sung dịch vụ kê khai',
          noi_dung: 'Bên B thực hiện thêm việc kê khai theo thỏa thuận của hai bên.',
          gia_tri_them: 500_000,
          den_ngay_moi: '2028-12-31',
        },
      }),
      201,
    );
    await kiem('PL', pl.van_ban);
    await kiem(
      'TL',
      await lapVb({ loai_vb: 'bien_ban_thanh_ly_hop_dong', hop_dong_id: acc.hop_dong_id }),
    );
  }, 120_000);
});
