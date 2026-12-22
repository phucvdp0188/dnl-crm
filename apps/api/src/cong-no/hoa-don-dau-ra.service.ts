/**
 * Hóa đơn GTGT đầu ra gắn vào khoản công nợ và đơn hàng (`Finance.js:fin_hdList_`, `fin_hdSet_`, A4b).
 * Ghi số hóa đơn **chỉ** đổi `so_hd_xuat`, `ngay_hd_xuat` (và phiên bản), không đổi tiền, đã thu hay còn lại.
 * Đơn hàng chỉ hiện với người có `DH_XEM`, chỉ ghi được với `DH_SUA` (phạm vi và mảng như danh sách đơn hàng).
 * Nợ cũ (`no_cu`) và dòng lưu trữ không có hóa đơn đầu ra nên không vào danh sách.
 */
import {
  chuoi_ky_hieu,
  ghep_bang_ke,
  ngay_viet_nam,
  type KetQuaGhepHd,
  type UngVienHoaDon,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { mangCuaActor, ngay } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congNo, donHang, khachHang } from '../db/schema/index.js';
import { mangDonHang } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { ReceivablesService } from './receivables.service.js';

const LOAI = z.enum(['CN', 'DH']);
const TOI_DA_QUET = 5000;

export const OutputInvoiceQuery = z.object({
  tt: z.enum(['chua', 'da']).optional(),
  /** `true`: chỉ khoản đã thu một phần hoặc hết. */
  da_thu: z.enum(['true', 'false']).optional(),
  khach_hang_id: z.uuid().optional(),
  loai: LOAI.optional(),
  tu: ngay.optional(),
  den: ngay.optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(200),
  cursor: z.coerce.number().int().min(0).max(100_000).optional(),
});

export const SetInvoiceNumberBody = z.strictObject({
  muc: z
    .array(z.strictObject({ loai: LOAI, id: z.uuid() }))
    .min(1)
    .max(300)
    .refine((a) => new Set(a.map((m) => `${m.loai}:${m.id}`)).size === a.length, 'Mục bị trùng'),
  /** Rỗng = bỏ số hóa đơn đã ghi. */
  so: z.string().trim().max(60),
  /** Mặc định hôm nay khi có số. */
  ngay: ngay.optional(),
});

export const ImportInvoicesBody = z.strictObject({
  dong: z
    .array(
      z.strictObject({
        so: z.union([z.string().max(60), z.number()]),
        ky_hieu: z.string().trim().max(20).optional(),
        mau_so: z.string().trim().max(20).optional(),
        ngay: z.iso.date(),
        mst_nguoi_mua: z.string().trim().max(30),
        tong_tien: z.number().int().min(0).max(999_999_999_999_999),
      }),
    )
    .min(1)
    .max(2000),
  xem_truoc: z.boolean().default(false),
});

export interface MucHoaDon {
  loai: 'CN' | 'DH';
  id: string;
  code: string;
  khach_hang_id: string;
  ma_khach_hang: string | null;
  ten_khach_hang: string | null;
  ngay: string;
  ky: string | null;
  dien_giai: string;
  tong_tien: number;
  da_thu: number;
  con_lai: number;
  so_hd: string | null;
  ngay_hd: string | null;
}

@Injectable()
export class HoaDonDauRaService {
  constructor(
    @Inject(DB) readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly receivables: ReceivablesService,
  ) {}

  private donTrongPhamVi(actor: UserActor) {
    return and(
      isNull(donHang.deletedAt),
      this.scope.khachCondition(actor, sql`sales.don_hang.khach_hang_id`),
      mangDonHang(mangCuaActor(actor), actor.id),
    )!;
  }

  /** Mọi mục xem được (đã lọc phạm vi), chưa lọc theo bộ lọc người dùng. */
  private async tatCa(
    tx: DbOrTx,
    actor: UserActor,
    o: { khachHangId?: string; chiCongNo?: boolean },
  ): Promise<(MucHoaDon & { mst: string })[]> {
    chiNhanVien(actor);
    const cn = await tx
      .select({ r: congNo, kh: { code: khachHang.code, ten: khachHang.tenDn, mst: khachHang.mst } })
      .from(congNo)
      .innerJoin(khachHang, eq(khachHang.id, congNo.khachHangId))
      .where(
        and(
          this.receivables.trongPhamVi(actor),
          ne(congNo.nguon, 'no_cu'),
          eq(congNo.luuTru, false),
          sql`${congNo.tongTien} > 0`,
          o.khachHangId ? eq(congNo.khachHangId, o.khachHangId) : undefined,
        ),
      )
      .limit(TOI_DA_QUET);
    const out: (MucHoaDon & { mst: string })[] = cn.map(({ r, kh }) => ({
      loai: 'CN',
      id: r.id,
      code: r.code,
      khach_hang_id: r.khachHangId,
      ma_khach_hang: kh.code,
      ten_khach_hang: kh.ten,
      mst: kh.mst ?? '',
      ngay: r.ngayDauKy,
      ky: r.ky,
      dien_giai: r.dienGiai || `Phí ${r.maDv ?? ''} kỳ ${r.ky}`.trim(),
      tong_tien: Number(r.tongTien),
      da_thu: Number(r.daThu),
      con_lai: Number(r.conLai),
      so_hd: r.soHdXuat,
      ngay_hd: r.ngayHdXuat,
    }));
    if (!o.chiCongNo && can(actor, 'DH_XEM')) {
      const dh = await tx
        .select({
          r: donHang,
          kh: { code: khachHang.code, ten: khachHang.tenDn, mst: khachHang.mst },
        })
        .from(donHang)
        .innerJoin(khachHang, eq(khachHang.id, donHang.khachHangId))
        .where(
          and(
            this.donTrongPhamVi(actor),
            ne(donHang.trangThai, 'huy'),
            sql`${donHang.tongTien} > 0`,
            o.khachHangId ? eq(donHang.khachHangId, o.khachHangId) : undefined,
          ),
        )
        .limit(TOI_DA_QUET);
      for (const { r, kh } of dh) {
        out.push({
          loai: 'DH',
          id: r.id,
          code: r.code,
          khach_hang_id: r.khachHangId!,
          ma_khach_hang: kh.code,
          ten_khach_hang: kh.ten,
          mst: kh.mst ?? '',
          ngay: r.ngayDangKy ?? '',
          ky: null,
          dien_giai: `Đơn hàng ${r.code}`,
          tong_tien: Number(r.tongTien ?? 0),
          da_thu: Number(r.daThu ?? 0),
          con_lai: Number(r.conLai ?? 0),
          so_hd: r.soHdXuat,
          ngay_hd: r.ngayHdXuat,
        });
      }
    }
    return out;
  }

  async list(actor: UserActor, q: z.infer<typeof OutputInvoiceQuery>) {
    const tu = q.tu ?? '';
    const den = q.den ?? '9999-12-31';
    const tk = q.q?.toLowerCase();
    const ds = (await this.tatCa(this.db, actor, { khachHangId: q.khach_hang_id }))
      .filter((m) => !q.loai || m.loai === q.loai)
      .filter((m) => q.tt !== 'chua' || !m.so_hd)
      .filter((m) => q.tt !== 'da' || !!m.so_hd)
      .filter((m) => q.da_thu !== 'true' || m.da_thu > 0)
      .filter((m) => m.ngay >= tu && m.ngay <= den)
      .filter(
        (m) =>
          !tk ||
          [m.code, m.ma_khach_hang, m.ten_khach_hang, m.mst, m.dien_giai, m.so_hd]
            .join(' ')
            .toLowerCase()
            .includes(tk),
      )
      .sort((a, b) => b.ngay.localeCompare(a.ngay) || b.code.localeCompare(a.code));
    const chua = ds.filter((m) => !m.so_hd);
    const bat = q.cursor ?? 0;
    return {
      rows: ds.slice(bat, bat + q.limit).map((m) => ({ ...m, mst: undefined })),
      next_cursor: bat + q.limit < ds.length ? bat + q.limit : null,
      tong: {
        so_muc: ds.length,
        chua_xuat: chua.length,
        chua_xuat_da_thu: chua.filter((m) => m.da_thu > 0).length,
        tien_chua_xuat: chua.reduce((a, m) => a + m.tong_tien, 0),
      },
    };
  }

  /** Ghi (hoặc bỏ, khi `so` rỗng) số hóa đơn cho nhiều mục; kết quả từng mục. */
  async ghiSo(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof SetInvoiceNumberBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const so = input.so.trim();
    const ngayHd = so ? (input.ngay ?? ngay_viet_nam()) : null;
    const ket_qua: {
      loai: 'CN' | 'DH';
      id: string;
      ket_qua: 'da_ghi' | 'khong_tim_thay' | 'khong_duoc_phep';
    }[] = [];
    for (const m of input.muc) {
      if (m.loai === 'DH' && !can(actor, 'DH_SUA')) {
        ket_qua.push({ ...m, ket_qua: 'khong_duoc_phep' });
        continue;
      }
      const n = await this.ghiMot(tx, actor, m, so || null, ngayHd);
      ket_qua.push({ ...m, ket_qua: n ? 'da_ghi' : 'khong_tim_thay' });
    }
    const da = ket_qua.filter((k) => k.ket_qua === 'da_ghi').length;
    await this.audit.record(
      {
        actor,
        action: so ? 'hoa_don_dau_ra.ghi_so' : 'hoa_don_dau_ra.bo_so',
        entity: 'fin.cong_no',
        entityId: null,
        // Số hóa đơn không phải bí mật; không ghi danh sách mục dài vào nhật ký.
        after: { so: so || null, ngay: ngayHd, so_muc: input.muc.length, da_ghi: da },
        ctx,
      },
      tx,
    );
    return { ket_qua, tong: { da_ghi: da, loi: ket_qua.length - da } };
  }

  /** Cập nhật một mục trong phạm vi; trả false nếu không thấy. */
  private async ghiMot(
    tx: DbOrTx,
    actor: UserActor,
    m: { loai: 'CN' | 'DH'; id: string },
    so: string | null,
    ngayHd: string | null,
    chiKhiTrong = false,
  ): Promise<boolean> {
    if (m.loai === 'CN') {
      const [r] = await tx
        .select({ id: congNo.id, version: congNo.version, so: congNo.soHdXuat })
        .from(congNo)
        .where(
          and(
            eq(congNo.id, m.id),
            this.receivables.trongPhamVi(actor),
            ne(congNo.nguon, 'no_cu'),
            eq(congNo.luuTru, false),
          ),
        )
        .for('update');
      if (!r || (chiKhiTrong && r.so)) return false;
      await tx
        .update(congNo)
        .set({
          soHdXuat: so,
          ngayHdXuat: ngayHd,
          version: r.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(congNo.id, m.id));
      return true;
    }
    const [r] = await tx
      .select({ id: donHang.id, version: donHang.version, so: donHang.soHdXuat })
      .from(donHang)
      .where(and(eq(donHang.id, m.id), this.donTrongPhamVi(actor), ne(donHang.trangThai, 'huy')))
      .for('update');
    if (!r || (chiKhiTrong && r.so)) return false;
    await tx
      .update(donHang)
      .set({
        soHdXuat: so,
        ngayHdXuat: ngayHd,
        version: r.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(donHang.id, m.id));
    return true;
  }

  /**
   * Nhập bảng kê hóa đơn đã xuất: ghép từng dòng với khoản chưa có số (quy tắc ở `ghep_bang_ke`), ghi số
   * cho dòng `khop`. Chưa ghép "cộng nhiều kỳ liền nhau": dòng không khớp để người dùng ghi tay.
   */
  async nhapBangKe(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ImportInvoicesBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const uv: UngVienHoaDon[] = (await this.tatCa(tx, actor, {}))
      .filter((m) => m.loai === 'CN' || can(actor, 'DH_SUA'))
      .map((m) => ({
        loai: m.loai,
        id: m.id,
        khach_hang_id: m.khach_hang_id,
        mst: m.mst,
        ngay: m.ngay,
        tong_tien: m.tong_tien,
        da_co_so: !!m.so_hd,
      }));
    const kq: KetQuaGhepHd[] = ghep_bang_ke(
      input.dong.map((d, i) => ({
        stt: i + 1,
        so: String(d.so),
        ky_hieu: chuoi_ky_hieu(d.ky_hieu, d.mau_so),
        ngay: d.ngay,
        mst_nguoi_mua: d.mst_nguoi_mua,
        tong_tien: d.tong_tien,
      })),
      uv,
    );
    let da_ghi = 0;
    if (!input.xem_truoc) {
      for (const k of kq) {
        if (k.trang_thai !== 'khop' || !k.loai || !k.id) continue;
        const ok = await this.ghiMot(tx, actor, { loai: k.loai, id: k.id }, k.so_hd, k.ngay, true);
        if (ok) da_ghi++;
        else (k as { trang_thai: string }).trang_thai = 'da_ghi';
      }
      await this.audit.record(
        {
          actor,
          action: 'hoa_don_dau_ra.nhap_bang_ke',
          entity: 'fin.cong_no',
          entityId: null,
          after: { so_dong: kq.length, da_ghi },
          ctx,
        },
        tx,
      );
    }
    const dem = (tt: string) => kq.filter((k) => k.trang_thai === tt).length;
    return {
      xem_truoc: input.xem_truoc,
      dong: kq,
      tong: {
        khop: dem('khop'),
        khong_khop: dem('khong_khop'),
        da_ghi: dem('da_ghi'),
        loi: dem('loi'),
      },
      da_ghi,
    };
  }
}
