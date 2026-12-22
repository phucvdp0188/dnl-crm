/**
 * Khách để lại thông tin trên website → người liên hệ + cơ hội (`Web.js:web_lead_`, W20–W30). Quy tắc thuần
 * ở `@dnl/domain` `web-lead.ts`; ở đây chỉ đọc, ghi trong một transaction. Không gửi email (Q10).
 */
import {
  bo_sung_lien_he,
  cat_chuoi,
  chon_khach_web,
  chuan_lien_lac_web,
  chuoi_tim_dich_vu,
  doan_dich_vu_web,
  ghi_chu_web,
  gia_tri_du_kien_web,
  GIOI_HAN_CHUOI_WEB as L,
  khoa_sdt,
  lien_he_moi_tu_web,
  ngay_viet_nam,
  ten_co_hoi_web,
  tim_lien_he_web,
  type FormWeb,
  type SanPhamWeb,
} from '@dnl/domain';
import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import type { AuditService, RequestContext } from '../../audit/audit.service.js';
import { defineSystemActor } from '../../auth/system-actor.js';
import { nextCode } from '../../common/code-sequence.js';
import { danhMucDichVu, khoaGhi, khoaSdtSql, like } from '../../common/chung.js';
import { guiThongBao } from '../../common/thong-bao.js';
import type { DbOrTx } from '../../db/client.js';
import {
  coHoi,
  coHoiHoatDong,
  dichVu,
  khachHang,
  khLienHe,
  lienHe,
  webLead,
} from '../../db/schema/index.js';
import { nguoiNhanWeb } from './nguoi-nhan.js';

export const ACTOR_WEB = defineSystemActor('web-connector', ['CO_HOI']);
const GIA_TRI_TOI_DA = 999_999_999_999_999;

/** Đọc khoan dung: đơn WooCommerce có thể gửi số dạng chuỗi, phần tử rỗng, trường lạ. */
function docSanPham(v: unknown): SanPhamWeb[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 20).map((x) => {
    if (typeof x !== 'object' || x === null) return {};
    const s = x as Record<string, unknown>;
    const so = (n: unknown) => (typeof n === 'number' || typeof n === 'string' ? n : null);
    return { ten: cat_chuoi(s['ten'], L.san_pham), sl: so(s['sl']), gia: so(s['gia']) };
  });
}

async function ganVoiKhach(tx: DbOrTx, lienHeId: string): Promise<boolean> {
  const [chinh] = await tx
    .select({ id: khachHang.id })
    .from(khachHang)
    .where(and(isNull(khachHang.deletedAt), eq(khachHang.lienHeId, lienHeId)))
    .limit(1);
  if (chinh) return true;
  const [gan] = await tx
    .select({ id: khLienHe.id })
    .from(khLienHe)
    .where(and(isNull(khLienHe.deletedAt), eq(khLienHe.lienHeId, lienHeId)))
    .limit(1);
  return !!gan;
}

export interface KetQuaLead {
  maCH: string;
  maLH: string | null;
  trung: boolean;
  nguoiNhan?: string;
}

export async function nhanLead(
  tx: DbOrTx,
  audit: AuditService,
  p: Record<string, unknown>,
  ctx: RequestContext,
  luc: Date = new Date(),
): Promise<KetQuaLead> {
  await khoaGhi(tx, 'web.lead');
  const ref = cat_chuoi(p['ref'], L.ref) || null;
  if (ref) {
    const [cu] = await tx
      .select({ maCH: coHoi.code, maLH: lienHe.code })
      .from(webLead)
      .innerJoin(coHoi, eq(coHoi.id, webLead.coHoiId))
      .leftJoin(lienHe, eq(lienHe.id, coHoi.lienHeId))
      .where(eq(webLead.ref, ref));
    if (cu) return { maCH: cu.maCH, maLH: cu.maLH, trung: true };
  }
  const ll = chuan_lien_lac_web(p['sdt'], p['email']);
  const nv = await nguoiNhanWeb(tx);
  const homNay = ngay_viet_nam(luc);

  // Cùng khóa với màn Cơ hội / Người liên hệ để không tạo hai người cùng SĐT.
  await khoaGhi(tx, 'lien_he.sdt');
  const k = khoa_sdt(ll.sdt);
  const dieuKien = [
    k ? sql`${khoaSdtSql(lienHe.sdt)} = ${k}` : undefined,
    ll.email ? sql`lower(${lienHe.email}) like ${like(ll.email)}` : undefined,
  ].filter((x) => x !== undefined);
  const ungVien = await tx
    .select()
    .from(lienHe)
    .where(and(isNull(lienHe.deletedAt), or(...dieuKien)))
    .orderBy(asc(lienHe.code));
  const cu = tim_lien_he_web(ungVien, ll);
  let lh: typeof lienHe.$inferSelect;
  /** Liên lạc khách gõ mà không ghi vào hồ sơ, để nhân viên xác nhận. */
  let choXacNhan = '';
  if (cu) {
    let bo = bo_sung_lien_he(cu, ll);
    // Khác W23: người đã gắn với khách hàng thì form công khai không được điền vào hồ sơ. SĐT của họ mở được tra
    // cứu hồ sơ (`track`), email của họ nhận thư gửi khách.
    if (Object.keys(bo).length && (await ganVoiKhach(tx, cu.id))) {
      choXacNhan = [
        bo.sdt ? `SĐT khách gõ (chưa ghi vào hồ sơ): ${bo.sdt}` : '',
        bo.email ? `Email khách gõ (chưa ghi vào hồ sơ): ${bo.email}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      bo = {};
    }
    lh = cu;
    if (Object.keys(bo).length) {
      const [sau] = await tx
        .update(lienHe)
        .set({ ...bo, version: cu.version + 1, updatedAt: luc, updatedBy: null })
        .where(eq(lienHe.id, cu.id))
        .returning();
      lh = sau!;
      await audit.record(
        {
          actor: ACTOR_WEB,
          action: 'lien_he.bo_sung',
          entity: 'crm.lien_he',
          entityId: cu.id,
          before: cu,
          after: sau,
          ctx,
        },
        tx,
      );
    }
  } else {
    const moi = lien_he_moi_tu_web(p['ten'], ll, p['nguon']);
    const [row] = await tx
      .insert(lienHe)
      .values({
        code: await nextCode(tx, 'crm.lien_he'),
        hoTen: moi.ho_ten,
        sdt: moi.sdt || null,
        email: moi.email || null,
        ghiChu: moi.ghi_chu,
        nguoiPhuTrach: nv?.id ?? null,
      })
      .returning();
    lh = row!;
    await audit.record(
      {
        actor: ACTOR_WEB,
        action: 'lien_he.tao',
        entity: 'crm.lien_he',
        entityId: lh.id,
        after: lh,
        ctx,
      },
      tx,
    );
  }

  const khach = await tx
    .select()
    .from(khachHang)
    .where(and(isNull(khachHang.deletedAt), eq(khachHang.lienHeId, lh.id)))
    .orderBy(asc(khachHang.code));
  const kh = chon_khach_web(
    khach.map((r) => ({ ...r, lien_he_id: r.lienHeId, trang_thai: r.trangThai })),
    lh.id,
  );

  // Thứ tự ổn định: bằng điểm thì dịch vụ đứng trước thắng.
  const danhMuc = await tx
    .select({ ma: dichVu.maDv, ten: dichVu.tenDv })
    .from(dichVu)
    .where(and(isNull(dichVu.deletedAt), eq(dichVu.kichHoat, true)))
    .orderBy(
      sql`(${dichVu.khachHangId} is null and ${dichVu.linhVuc} is null) desc`,
      sql`${dichVu.thuTu} asc nulls last`,
      asc(dichVu.code),
    );
  const sanPham = docSanPham(p['sanPham']);
  const form: FormWeb = {
    nguon: p['nguon'],
    dich_vu: cat_chuoi(p['dichVu'], L.dich_vu),
    san_pham: sanPham,
    cong_ty: p['congTy'],
    noi_dung: p['noiDung'],
    trang: p['trang'],
  };
  const dvs = doan_dich_vu_web(
    chuoi_tim_dich_vu(form.dich_vu, sanPham),
    danhMuc.map((d) => ({ ma: d.ma, ten: d.ten ?? '' })),
  );
  const dm = await danhMucDichVu(tx, dvs);
  const giaTri = Math.min(
    GIA_TRI_TOI_DA,
    gia_tri_du_kien_web(
      p['giaTri'],
      dvs.map((m) => dm.get(m)?.don_gia),
    ),
  );
  const tenCh = ten_co_hoi_web(
    form,
    dvs.map((m) => dm.get(m)?.ten ?? m),
    kh?.tenDn ?? null,
    lh.hoTen ?? '',
  );
  const nguon = cat_chuoi(p['nguon'], L.nguon) || 'form';

  const [ch] = await tx
    .insert(coHoi)
    .values({
      code: await nextCode(tx, 'crm.co_hoi'),
      tenCh,
      lienHeId: lh.id,
      khachHangId: kh?.id ?? null,
      tenDnMoi: kh ? null : cat_chuoi(p['congTy'], L.cong_ty) || null,
      dichVu: dvs,
      giaTriDuKien: String(giaTri),
      giaiDoan: 'moi',
      nguonKhach: 'website',
      ngtCode: lh.ngtCode,
      nguoiPhuTrach: nv?.id ?? null,
      ngayHenTiep: homNay,
      ghiChu: [ghi_chu_web(form), choXacNhan].filter(Boolean).join('\n'),
    })
    .returning();
  await tx.insert(coHoiHoatDong).values({
    code: await nextCode(tx, 'crm.co_hoi_hoat_dong'),
    coHoiId: ch!.id,
    thoiGian: luc,
    loai: 'ghi_chu',
    noiDung: `Khách gửi từ website (${nguon})`,
    ngayHenTiep: homNay,
  });
  await tx.insert(webLead).values({
    code: await nextCode(tx, 'crm.web_lead'),
    ref,
    coHoiId: ch!.id,
    lienHeId: lh.id,
    nguon,
    trang: cat_chuoi(p['trang'], L.trang) || null,
    ip: cat_chuoi(p['ip'], 45) || null,
    luc,
  });
  await audit.record(
    {
      actor: ACTOR_WEB,
      action: 'co_hoi.tao',
      entity: 'crm.co_hoi',
      entityId: ch!.id,
      after: ch,
      ctx,
    },
    tx,
  );
  await guiThongBao(tx, {
    den: [nv?.id],
    nguoiGui: null,
    loai: 'ch',
    tieuDe: `Khách mới từ website: ${lh.hoTen || ll.sdt || ll.email}`,
    noiDung: tenCh,
    link: `leads/${ch!.id}`,
    khoaTrung: `ch-web:${ch!.id}`,
  });
  return { maCH: ch!.code, maLH: lh.code, trung: false, nguoiNhan: nv?.ho_ten ?? '' };
}
