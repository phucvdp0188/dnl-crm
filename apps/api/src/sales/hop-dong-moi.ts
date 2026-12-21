/** Tạo hợp đồng Nháp có số (`Business.js:nextContractNo_`), dùng cho `:accept` và tạo từ đơn. */
import { so_hop_dong_ke_tiep, type LoaiHopDong } from '@dnl/domain';
import { and, isNull, like } from 'drizzle-orm';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khoaGhi } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { caiDatChu } from '../common/du-lieu.js';
import type { DbOrTx } from '../db/client.js';
import { hopDong } from '../db/schema/index.js';

export async function taoHopDongNhap(
  tx: DbOrTx,
  audit: AuditService,
  p: {
    actor: UserActor;
    ctx: RequestContext;
    khachHangId: string;
    baoGiaId: string | null;
    donHangId: string | null;
    loai: LoaiHopDong;
    ngayKy: string;
    tuNgay: string;
    denNgay: string;
    giaTri: number;
    ghiChu?: string;
    /** Tạo trực tiếp (S55). */
    mauVb?: string | null;
    xetRang?: string | null;
    cachTinhGia?: 'tron_goi' | 'theo_thang';
  },
) {
  // Hai lệnh cùng lúc không lấy trùng số.
  await khoaGhi(tx, 'hop_dong.so');
  const nam = p.ngayKy.slice(0, 4);
  const co = await tx
    .select({ so: hopDong.soHd })
    .from(hopDong)
    .where(and(isNull(hopDong.deletedAt), like(hopDong.soHd, `%/${nam}/%`)));
  const soHd = so_hop_dong_ke_tiep(
    co.map((r) => r.so),
    p.loai,
    nam,
    {
      ke_toan: await caiDatChu(tx, 'KyHieuHD_KT'),
      phap_ly: await caiDatChu(tx, 'KyHieuHD_PL'),
      ten_viet_tat: await caiDatChu(tx, 'TenVietTat'),
    },
  );
  const [row] = await tx
    .insert(hopDong)
    .values({
      code: await nextCode(tx, 'sales.hop_dong'),
      khachHangId: p.khachHangId,
      baoGiaId: p.baoGiaId,
      donHangId: p.donHangId,
      soHd,
      loaiHd: p.loai,
      ngayKy: p.ngayKy,
      tuNgay: p.tuNgay,
      denNgay: p.denNgay,
      giaTri: String(p.giaTri),
      trangThai: 'nhap',
      ghiChu: p.ghiChu ?? null,
      mauVb: p.mauVb ?? null,
      xetRang: p.xetRang ?? null,
      cachTinhGia: p.cachTinhGia ?? 'tron_goi',
      createdBy: p.actor.id,
      updatedBy: p.actor.id,
    })
    .returning();
  await audit.record(
    {
      actor: p.actor,
      action: 'hop_dong.tao',
      entity: 'sales.hop_dong',
      entityId: row!.id,
      after: row,
      ctx: p.ctx,
    },
    tx,
  );
  return row!;
}
