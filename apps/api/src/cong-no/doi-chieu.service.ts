/**
 * Đối chiếu công nợ (`Finance.js` A1: `fin_ledger_`, `fin_reconcile_`, `fin_dcCreate_`, `fin_dcSend_`,
 * `fin_dcResolve_`). Q10(b): giảm trừ và dòng lưu trữ vào sổ nên biên bản khớp số còn nợ.
 * Q12(a): link xác nhận công khai 30 ngày (`sys.public_link`, chỉ lưu hash).
 * Biên bản là ảnh chụp toàn bộ công nợ của khách nên cần tài khoản không giới hạn mảng.
 */
import {
  cong_ngay,
  doi_chieu,
  ENUM_NGHIEP_VU,
  ngay_viet_nam,
  type DongSo,
  type KetQuaDoiChieu,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khachTrongPhamVi, notFound, outOfScope, so, iso } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congNo, doiChieu, khachHang } from '../db/schema/index.js';
import { MUC_DICH_DOI_CHIEU, taoLink, tokenCuaLink } from '../sales/public-link.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import { canMangTatCa, hanXacNhanDoiChieuNgay } from './cau-hinh-cn.js';
import { dienGiaiDong, taoPdfDoiChieu } from './doi-chieu-pdf.js';
import { dungSoCai } from './so-cai.js';
import { docCongTyPdf } from '../common/pdf/kieu-pdf.js';

const E = ENUM_NGHIEP_VU;
const ngay = z.iso.date();

export const LedgerQuery = z.object({ tu: ngay.optional(), den: ngay.optional() });

export const ReconPreviewBody = z.strictObject({
  khach_hang_id: z.uuid(),
  tu: ngay.optional(),
  den: ngay.optional(),
});
export const ReconCreateBody = ReconPreviewBody;

/** Đối chiếu hàng loạt (`Finance.js:fin_dcBulk_`): lập biên bản nháp cho nhiều khách một lần. */
export const ReconBulkBody = z.strictObject({
  khach_hang_ids: z
    .array(z.uuid())
    .min(1)
    .max(200)
    .refine((a) => new Set(a).size === a.length, 'Khách bị trùng'),
  tu: ngay.optional(),
  den: ngay.optional(),
  /** Bỏ qua khách không còn nợ (số dư cuối kỳ ≤ 0). Mặc định có, như hệ cũ khi chọn "chỉ còn nợ". */
  chi_con_no: z.boolean().default(true),
});

export const ReconListQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  trang_thai: z.enum(E.TT_DC.ma as [string, ...string[]]).optional(),
  ...pageQuery,
});

export const ReconSendBody = z.strictObject({
  kenh: z.enum(['email', 'zalo_tay', 'ghi_nhan']),
  /** Gửi lại biên bản đã chốt (khách đồng ý, đã xử lý): mở vòng đối chiếu mới. */
  gui_lai: z.boolean().default(false),
});

export const ReconResolveBody = z.strictObject({
  xu_ly: z.string().trim().min(1, 'Ghi cách xử lý chênh lệch').max(1000),
});

type DoiChieuRow = typeof doiChieu.$inferSelect;
interface ChiTiet {
  ps: DongSo[];
  tt: DongSo[];
  bi_cat: boolean;
}

/** Dòng sổ cho người đọc: thêm câu diễn giải dựng từ nhãn có cấu trúc. */
export const raDongSo = (d: DongSo) => ({
  ngay: d.ngay,
  loai: d.loai,
  ma: d.ma,
  tien: d.tien,
  ky: d.ky ?? null,
  so_hd: d.so_hd || null,
  dien_giai: dienGiaiDong(d.nhan),
});

export const doiChieuChiTiet = (row: DoiChieuRow): ChiTiet => {
  const c = (row.chiTiet ?? {}) as Partial<ChiTiet>;
  return { ps: c.ps ?? [], tt: c.tt ?? [], bi_cat: c.bi_cat ?? false };
};

@Injectable()
export class DoiChieuService {
  constructor(
    @Inject(DB) readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Khách trong phạm vi: đọc ngoài phạm vi là 404, ghi là 403 (như S4a). */
  private async khach(tx: DbOrTx, actor: UserActor, id: string, ghi: boolean) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const [kh] = await tx
      .select({
        id: khachHang.id,
        code: khachHang.code,
        ten: khachHang.tenDn,
        mst: khachHang.mst,
        email: khachHang.email,
      })
      .from(khachHang)
      .where(and(eq(khachHang.id, id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) {
      throw ghi ? outOfScope('Bạn không có quyền với khách hàng này.') : notFound();
    }
    return kh;
  }

  private phamVi(actor: UserActor) {
    return this.scope.khachCondition(actor, sql`fin.doi_chieu.khach_hang_id`);
  }

  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const q = tx
      .select()
      .from(doiChieu)
      .where(and(eq(doiChieu.id, id), isNull(doiChieu.deletedAt), this.phamVi(actor)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy biên bản hoặc bạn không có quyền.');
    return row;
  }

  private async tinh(
    tx: DbOrTx,
    khachId: string,
    tu: string | undefined,
    den: string | undefined,
  ): Promise<{ dong: DongSo[]; kq: KetQuaDoiChieu }> {
    const homNay = ngay_viet_nam();
    const dong = await dungSoCai(tx, khachId, homNay);
    return { dong, kq: doi_chieu({ dong, tu: tu ?? null, den: den ?? null, hom_nay: homNay }) };
  }

  async ledger(actor: UserActor, khachId: string, q: z.infer<typeof LedgerQuery>) {
    await this.khach(this.db, actor, khachId, false);
    const { dong } = await this.tinh(this.db, khachId, q.tu, q.den);
    const tu = q.tu ?? '';
    const den = q.den ?? '9999-12-31';
    return {
      khach_hang_id: khachId,
      dong: dong.filter((d) => d.ngay >= tu && d.ngay <= den).map(raDongSo),
    };
  }

  private ketQuaView(kq: KetQuaDoiChieu) {
    return {
      tu: kq.tu || null,
      den: kq.den,
      dau_ky: kq.dau_ky,
      phat_sinh: kq.phat_sinh,
      da_thu: kq.da_thu,
      cuoi_ky: kq.cuoi_ky,
      ps: kq.ps.map(raDongSo),
      tt: kq.tt.map(raDongSo),
      bi_cat: kq.bi_cat,
    };
  }

  /** Xem trước: chỉ tính, không ghi. */
  async preview(actor: UserActor, input: z.infer<typeof ReconPreviewBody>) {
    await this.khach(this.db, actor, input.khach_hang_id, false);
    const { kq } = await this.tinh(this.db, input.khach_hang_id, input.tu, input.den);
    return { khach_hang_id: input.khach_hang_id, ...this.ketQuaView(kq) };
  }

  /** `fin_dcCreate_`: chụp số liệu vào biên bản `nhap`. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ReconCreateBody>,
    ctx: RequestContext,
  ) {
    const kh = await this.khach(tx, actor, input.khach_hang_id, true);
    // Chờ các lệnh thu/giảm trừ đang chạy (khóa dòng FOR UPDATE) rồi mới đọc sổ: biên bản khớp số còn nợ.
    await tx
      .select({ id: congNo.id })
      .from(congNo)
      .where(eq(congNo.khachHangId, kh.id))
      .orderBy(congNo.id)
      .for('share');
    const { kq } = await this.tinh(tx, kh.id, input.tu, input.den);
    const chiTiet: ChiTiet = { ps: kq.ps as DongSo[], tt: kq.tt as DongSo[], bi_cat: kq.bi_cat };
    const [row] = await tx
      .insert(doiChieu)
      .values({
        code: await nextCode(tx, 'fin.doi_chieu'),
        khachHangId: kh.id,
        tuNgay: kq.tu || null,
        denNgay: kq.den,
        dauKy: String(kq.dau_ky),
        phatSinh: String(kq.phat_sinh),
        daThu: String(kq.da_thu),
        cuoiKy: String(kq.cuoi_ky),
        chiTiet,
        nguoiLap: actor.id,
        ngayLap: new Date(),
        trangThai: 'nhap',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'doi_chieu.tao',
        entity: 'fin.doi_chieu',
        entityId: row!.id,
        after: { ...row, chi_tiet: undefined },
        ctx,
      },
      tx,
    );
    return this.view(actor, tx, row!, true);
  }

  /**
   * `fin_dcBulk_`: lập biên bản `nhap` cho từng khách; kết quả **từng khách**, một khách lỗi không làm hỏng
   * khách khác (mỗi khách một savepoint). Không gửi gì: gửi từng biên bản bằng `:send`.
   */
  async taoHangLoat(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ReconBulkBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const ket_qua: {
      khach_hang_id: string;
      trang_thai: 'da_tao' | 'bo_qua' | 'loi';
      ly_do: string | null;
      doi_chieu_id: string | null;
      code: string | null;
      cuoi_ky: number | null;
    }[] = [];
    for (const id of input.khach_hang_ids) {
      const r = await (tx as Db)
        .transaction(async (sp) => {
          if (input.chi_con_no) {
            await this.khach(sp, actor, id, true);
            const { kq } = await this.tinh(sp, id, input.tu, input.den);
            if (kq.cuoi_ky <= 0) {
              return {
                khach_hang_id: id,
                trang_thai: 'bo_qua' as const,
                ly_do: 'khong_con_no',
                doi_chieu_id: null,
                code: null,
                cuoi_ky: kq.cuoi_ky,
              };
            }
          }
          const v = await this.create(
            sp,
            actor,
            { khach_hang_id: id, tu: input.tu, den: input.den },
            ctx,
          );
          return {
            khach_hang_id: id,
            trang_thai: 'da_tao' as const,
            ly_do: null,
            doi_chieu_id: v.id as string,
            code: v.code as string,
            cuoi_ky: (v.cuoi_ky as number | null) ?? null,
          };
        })
        .catch((e: unknown) => {
          if (!(e instanceof ProblemError)) throw e;
          // Ngoài phạm vi và không tồn tại cùng một mã, không lộ khách ngoài phạm vi.
          const khongCo = e.status === 403 || e.status === 404;
          return {
            khach_hang_id: id,
            trang_thai: 'loi' as const,
            ly_do: khongCo ? 'khong_tim_thay' : e.code,
            doi_chieu_id: null,
            code: null,
            cuoi_ky: null,
          };
        });
      ket_qua.push(r);
    }
    const dem = (t: string) => ket_qua.filter((k) => k.trang_thai === t).length;
    return {
      ket_qua,
      tong: { da_tao: dem('da_tao'), bo_qua: dem('bo_qua'), loi: dem('loi') },
    };
  }

  async view(actor: UserActor, tx: DbOrTx, row: DoiChieuRow, chiTiet = false) {
    const [kh] = await tx
      .select({ code: khachHang.code, ten: khachHang.tenDn })
      .from(khachHang)
      .where(eq(khachHang.id, row.khachHangId));
    const ct = doiChieuChiTiet(row);
    return sanitize(actor, 'doi_chieu', {
      id: row.id,
      code: row.code,
      version: row.version,
      khach_hang_id: row.khachHangId,
      ma_khach_hang: kh?.code ?? null,
      ten_khach_hang: kh?.ten ?? null,
      tu_ngay: row.tuNgay,
      den_ngay: row.denNgay,
      dau_ky: so(row.dauKy),
      phat_sinh: so(row.phatSinh),
      da_thu: so(row.daThu),
      cuoi_ky: so(row.cuoiKy),
      nguoi_lap: row.nguoiLap,
      ngay_lap: iso(row.ngayLap),
      trang_thai: row.trangThai,
      ngay_gui: iso(row.ngayGui),
      kenh: row.kenh,
      kh_luc: iso(row.khLuc),
      kh_ten: row.khTen,
      kh_so_tien: so(row.khSoTien),
      kh_y_kien: row.khYKien,
      kh_file: row.khFile,
      xu_ly: row.xuLy,
      nhac_lan: row.nhacLan,
      ...(chiTiet
        ? { chi_tiet: { ps: ct.ps.map(raDongSo), tt: ct.tt.map(raDongSo), bi_cat: ct.bi_cat } }
        : {}),
    });
  }

  async get(actor: UserActor, id: string) {
    return this.view(actor, this.db, await this.find(actor, id), true);
  }

  async list(actor: UserActor, q: z.infer<typeof ReconListQuery>) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const rows = await this.db
      .select()
      .from(doiChieu)
      .where(
        and(
          isNull(doiChieu.deletedAt),
          this.phamVi(actor),
          q.khach_hang_id ? eq(doiChieu.khachHangId, q.khach_hang_id) : undefined,
          q.trang_thai ? eq(doiChieu.trangThai, q.trang_thai) : undefined,
          truocCursor(doiChieu.code, q.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(doiChieu.code))
      .limit(q.limit + 1);
    const page = paginate(rows, q.limit);
    return {
      rows: await Promise.all(page.rows.map((r) => this.view(actor, this.db, r))),
      next_cursor: page.next_cursor,
    };
  }

  /**
   * `fin_dcSend_`: thu hồi link cũ, cấp link mới (`Đã gửi`). Biên bản khách đã đồng ý hoặc đã xử lý
   * chỉ gửi lại khi `gui_lai`. Hệ không tự gửi: trả link và nội dung mẫu cho nhân viên (như báo giá).
   */
  async send(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReconSendBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    const chot = cur.trangThai === 'khach_dong_y' || cur.trangThai === 'da_xu_ly';
    if (chot && !input.gui_lai) {
      throw new ProblemError(
        409,
        'doi_chieu_da_chot',
        'Biên bản đã được khách đồng ý hoặc đã xử lý. Chọn gửi lại nếu muốn đối chiếu lại.',
      );
    }
    const han = cong_ngay(ngay_viet_nam(), await hanXacNhanDoiChieuNgay(tx));
    const linkId = await taoLink(tx, this.env.JWT_ACCESS_SECRET, {
      mucDich: MUC_DICH_DOI_CHIEU,
      doiTuongId: id,
      hetHan: han,
      nguoiTao: actor.id,
    });
    const [row] = await tx
      .update(doiChieu)
      .set({
        trangThai: 'da_gui',
        ngayGui: new Date(),
        kenh: input.kenh,
        // Vòng đối chiếu mới: xóa phản hồi cũ.
        ...(chot || cur.khLuc
          ? { khLuc: null, khTen: null, khSoTien: null, khYKien: null, khFile: null, xuLy: null }
          : {}),
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(doiChieu.id, id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: cur.trangThai === 'nhap' ? 'doi_chieu.gui' : 'doi_chieu.gui_lai',
        entity: 'fin.doi_chieu',
        entityId: id,
        // Gửi lại xóa phản hồi của vòng trước: giữ giá trị cũ ở đây.
        before: {
          trang_thai: cur.trangThai,
          ...(chot || cur.khLuc
            ? {
                kh_luc: cur.khLuc?.toISOString() ?? null,
                kh_ten: cur.khTen,
                kh_so_tien: so(cur.khSoTien),
                kh_y_kien: cur.khYKien,
                kh_file: cur.khFile,
                xu_ly: cur.xuLy,
              }
            : {}),
        },
        after: { trang_thai: 'da_gui', kenh: input.kenh, het_han: han },
        ctx,
      },
      tx,
    );
    const [kh] = await tx
      .select({ email: khachHang.email, ten: khachHang.tenDn })
      .from(khachHang)
      .where(eq(khachHang.id, row!.khachHangId));
    return {
      doi_chieu: await this.view(actor, tx, row!),
      link_id: linkId,
      han,
      email: kh?.email ?? null,
      ten_khach: kh?.ten ?? null,
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
    };
  }

  /** Dựng link và nội dung gửi khách. Không lưu token: tính lại từ id link. */
  noiDungGui(r: Awaited<ReturnType<DoiChieuService['send']>>) {
    const { link_id, cong_ty, ten_khach, ...out } = r;
    const token = tokenCuaLink(this.env.JWT_ACCESS_SECRET, link_id);
    const link = `${this.env.WEB_BASE_URL.replace(/\/$/, '')}/doi-chieu/${token}`;
    const dc = out.doi_chieu as { code?: string; cuoi_ky?: number };
    return {
      ...out,
      link,
      noi_dung_mau:
        `Kính gửi ${ten_khach ?? 'Quý khách'}, ${cong_ty} gửi Quý khách biên bản đối chiếu công nợ ` +
        `${dc.code ?? ''} – số dư cuối kỳ ${(dc.cuoi_ky ?? 0).toLocaleString('vi-VN')} đ. ` +
        `Quý khách vui lòng xem và xác nhận tại: ${link} (hiệu lực đến ${out.han.split('-').reverse().join('/')}).`,
    };
  }

  /** `fin_dcResolve_`: ghi cách xử lý chênh lệch khách báo. */
  async resolve(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReconResolveBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    if (cur.trangThai !== 'co_chenh_lech') {
      throw new ProblemError(
        409,
        'doi_chieu_khong_co_chenh_lech',
        'Chỉ xử lý được biên bản khách báo có chênh lệch.',
      );
    }
    const [row] = await tx
      .update(doiChieu)
      .set({
        trangThai: 'da_xu_ly',
        xuLy: input.xu_ly,
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(doiChieu.id, id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'doi_chieu.xu_ly',
        entity: 'fin.doi_chieu',
        entityId: id,
        before: { trang_thai: cur.trangThai },
        after: { trang_thai: 'da_xu_ly', xu_ly: input.xu_ly },
        ctx,
      },
      tx,
    );
    return this.view(actor, tx, row!, true);
  }

  /** PDF của biên bản (người trong phạm vi hoặc, qua link, khách). */
  async pdfCua(row: DoiChieuRow): Promise<{ code: string; buffer: Buffer }> {
    const [kh] = await this.db
      .select({ ten: khachHang.tenDn, mst: khachHang.mst })
      .from(khachHang)
      .where(eq(khachHang.id, row.khachHangId));
    const ct = doiChieuChiTiet(row);
    const buffer = await taoPdfDoiChieu({
      code: row.code,
      cong_ty: await docCongTyPdf(this.db),
      ten_khach: kh?.ten ?? null,
      mst: kh?.mst ?? null,
      tu_ngay: row.tuNgay,
      den_ngay: row.denNgay,
      dau_ky: so(row.dauKy) ?? 0,
      phat_sinh: so(row.phatSinh) ?? 0,
      da_thu: so(row.daThu) ?? 0,
      cuoi_ky: so(row.cuoiKy) ?? 0,
      ps: ct.ps,
      tt: ct.tt,
      bi_cat: ct.bi_cat,
    });
    return { code: row.code, buffer };
  }

  async pdf(actor: UserActor, id: string) {
    return this.pdfCua(await this.find(actor, id));
  }
}
