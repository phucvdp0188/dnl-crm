/**
 * Tạo việc "Thông báo nộp thuế / BHXH" từ các khoản còn nợ, gửi email nếu chọn (menu 22, K33;
 * `Bosung.js:bs_noNotice_`, `bs_noTpl_`, `bs_noEnsureTpl_`). Cần `CV_SUA`. Khách đang có việc thông báo cùng loại
 * thì gộp khoản nợ vào việc đó. Mỗi khách trong một giao dịch con: lỗi ở một khách không hỏng khách khác.
 */
import {
  han_viec_thong_bao,
  ky_hien_thi,
  loai_thong_bao_nop,
  mau_thong_bao_nop,
  ngay_viet_nam,
  tach_checklist,
  type LoaiKhoanNop,
} from '@dnl/domain';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { invalid, khoaGhi, ngay } from '../common/chung.js';
import { ProblemError } from '../common/problem.js';
import type { DbOrTx } from '../db/client.js';
import {
  congViec,
  congViecKhoanNo,
  khachHang,
  mauCongViec,
  noBaoHiem,
  noThue,
} from '../db/schema/index.js';
import { TaskEmailsService } from '../ops/task-emails.service.js';
import { CHE_DO_EMAIL } from '../ops/email-cong-viec.js';
import { TasksService } from '../ops/tasks.service.js';
import { ScopeService } from '../scope/scope.service.js';
import { khoaHanMuc } from '../tich-hop/hang-doi/han-muc.js';
import { chiKeToan } from './chung.js';

/** Mỗi lần tối đa số khách này. */
const TOI_DA_KHACH = 30;

export const DebtNoticeBody = z.strictObject({
  tax_debt_ids: z.array(z.uuid()).max(300).default([]),
  insurance_debt_ids: z.array(z.uuid()).max(300).default([]),
  gui_email: z.boolean().default(false),
  /** Bỏ trống: nhân viên phụ trách khách, không giao được thì người bấm. */
  nguoi_thuc_hien: z.uuid().optional(),
  /** Bỏ trống: trước hạn nộp sớm nhất 2 ngày. */
  han_xu_ly: ngay,
});

interface KhoanChon {
  id: string;
  loai: LoaiKhoanNop;
  khachHangId: string;
  ky: string | null;
  hanNop: string | null;
  conNo: number;
}

type Mau = typeof mauCongViec.$inferSelect;
type Viec = typeof congViec.$inferSelect;

export interface KetQuaThongBao {
  khach_hang_id: string;
  ten_khach: string;
  cong_viec_id: string | null;
  code: string | null;
  /** Việc mới tạo hay gộp vào việc đang mở. */
  moi: boolean;
  tong_no: number;
  email: string;
  da_gui: boolean;
  loi: string | null;
}

@Injectable()
export class ThongBaoNopService {
  constructor(
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly tasks: TasksService,
    private readonly emails: TaskEmailsService,
  ) {}

  private async khoanDaChon(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof DebtNoticeBody>,
  ): Promise<KhoanChon[]> {
    const doc = async (
      bang: typeof noThue | typeof noBaoHiem,
      ids: string[],
      loai: LoaiKhoanNop,
    ) => {
      if (!ids.length) return [];
      const rows = await tx
        .select({
          id: bang.id,
          khachHangId: bang.khachHangId,
          ky: bang.ky,
          hanNop: bang.hanNop,
          conNo: bang.conNo,
        })
        .from(bang)
        .where(
          and(
            isNull(bang.deletedAt),
            inArray(bang.id, ids),
            // Đã chuyển kỳ sau thì nằm trong thông báo kỳ sau, dù dữ liệu cũ còn ghi còn nợ.
            sql`${bang.trangThai} is distinct from 'da_chuyen_ky_sau'`,
            this.scope.khachCondition(actor, sql`${bang.khachHangId}` as SQL),
          ),
        )
        .orderBy(bang.code);
      return rows.flatMap((r) =>
        r.khachHangId && Number(r.conNo) > 0
          ? [{ ...r, khachHangId: r.khachHangId, conNo: Number(r.conNo), loai }]
          : [],
      );
    };
    return [
      ...(await doc(noThue, input.tax_debt_ids, 'thue')),
      ...(await doc(noBaoHiem, input.insurance_debt_ids, 'bao_hiem')),
    ];
  }

  /** `bs_noTpl_` + `bs_noEnsureTpl_`: mẫu đang bật, ưu tiên mẫu sự vụ; chưa có thì tạo mẫu mặc định. */
  private async mau(
    tx: DbOrTx,
    actor: UserActor,
    loai: LoaiKhoanNop,
    ctx: RequestContext,
  ): Promise<Mau> {
    await khoaGhi(tx, 'mau_cong_viec.thong_bao_nop');
    const ds = (
      await tx
        .select()
        .from(mauCongViec)
        .where(and(isNull(mauCongViec.deletedAt), eq(mauCongViec.kichHoat, true)))
        .orderBy(mauCongViec.code)
    ).filter((m) => loai_thong_bao_nop(m.tenViec) === loai);
    const md = mau_thong_bao_nop(loai);
    const cu = ds.find((m) => m.chuKy === 'su_vu') ?? ds[0];
    if (cu?.emailKhNoiDung?.trim()) return cu;
    const [row] = cu
      ? await tx
          .update(mauCongViec)
          .set({
            emailKhCheDo:
              cu.emailKhCheDo && cu.emailKhCheDo !== CHE_DO_EMAIL.khong
                ? cu.emailKhCheDo
                : CHE_DO_EMAIL.nhan_vien,
            emailKhTieuDe: cu.emailKhTieuDe || md.email_tieu_de,
            emailKhNoiDung: md.email_noi_dung,
            version: cu.version + 1,
            updatedAt: new Date(),
            updatedBy: actor.id,
          })
          .where(eq(mauCongViec.id, cu.id))
          .returning()
      : await tx
          .insert(mauCongViec)
          .values({
            code: await nextCode(tx, 'ops.mau_cong_viec'),
            tenViec: md.ten_viec,
            chuKy: 'su_vu',
            hanNgay: md.han_ngay,
            uuTien: 'cao',
            danhMuc: md.danh_muc,
            checklist: [...md.checklist],
            emailKhCheDo: CHE_DO_EMAIL.nhan_vien,
            emailKhTieuDe: md.email_tieu_de,
            emailKhNoiDung: md.email_noi_dung,
            createdBy: actor.id,
            updatedBy: actor.id,
          })
          .returning();
    await this.audit.record(
      { actor, action: 'mau_cong_viec.thong_bao_nop', entity: 'ops.mau_cong_viec', entityId: row!.id, before: cu, after: row, ctx }, // prettier-ignore
      tx,
    );
    return row!;
  }

  private async viecDangMo(
    tx: DbOrTx,
    khachHangId: string,
    mau: Mau,
    loai: LoaiKhoanNop,
  ): Promise<Viec | undefined> {
    const ds = await tx
      .select()
      .from(congViec)
      .where(
        and(
          isNull(congViec.deletedAt),
          eq(congViec.khachHangId, khachHangId),
          or(isNull(congViec.trangThai), notInArray(congViec.trangThai, ['hoan_thanh', 'huy'])),
        ),
      )
      .orderBy(desc(congViec.createdAt), desc(congViec.code))
      .for('update');
    return ds.find((v) => v.mauCongViecId === mau.id || loai_thong_bao_nop(v.tieuDe) === loai);
  }

  private async ganKhoan(tx: DbOrTx, congViecId: string, khoan: readonly KhoanChon[]) {
    const da = await tx
      .select({ id: congViecKhoanNo.khoanNoId, stt: congViecKhoanNo.stt })
      .from(congViecKhoanNo)
      .where(eq(congViecKhoanNo.congViecId, congViecId));
    const co = new Set(da.map((d) => d.id));
    let stt = Math.max(0, ...da.map((d) => d.stt));
    const moi = khoan.filter((k) => !co.has(k.id));
    if (!moi.length) return 0;
    await tx
      .insert(congViecKhoanNo)
      .values(moi.map((k) => ({ congViecId, stt: ++stt, loai: k.loai, khoanNoId: k.id })));
    return moi.length;
  }

  private async taoViec(
    tx: DbOrTx,
    actor: UserActor,
    khach: { id: string; nvPhuTrach: string | null },
    mau: Mau,
    khoan: readonly KhoanChon[],
    input: z.infer<typeof DebtNoticeBody>,
    ctx: RequestContext,
  ): Promise<string> {
    const kys = [...new Set(khoan.map((k) => k.ky).filter((k): k is string => !!k))];
    const hanNop =
      khoan
        .map((k) => k.hanNop)
        .filter((h): h is string => !!h)
        .sort()[0] ?? null;
    const tao = (nguoi: string) =>
      tx.transaction((sp) =>
        this.tasks.create(
          sp,
          actor,
          {
            khach_hang_id: khach.id,
            tieu_de: `${mau.tenViec}${kys.length ? ` kỳ ${kys.map(ky_hien_thi).join(', ')}` : ''}`,
            danh_muc: mau.danhMuc ?? undefined,
            nguoi_thuc_hien: nguoi,
            han_xu_ly: input.han_xu_ly || han_viec_thong_bao(hanNop, ngay_viet_nam()),
            uu_tien: 'cao',
            checklist: tach_checklist(mau.checklist ?? []),
            loai_bc: null,
          },
          ctx,
        ),
      );
    let viec;
    const phuTrach = input.nguoi_thuc_hien ?? khach.nvPhuTrach ?? actor.id;
    try {
      viec = await tao(phuTrach);
    } catch (e) {
      // Không được giao cho người phụ trách (thiếu CV_GIAO, ngoài nhóm, tài khoản khóa): giao cho người bấm.
      if (input.nguoi_thuc_hien || phuTrach === actor.id || !(e instanceof ProblemError)) throw e;
      viec = await tao(actor.id);
    }
    const id = viec.id as string;
    await tx
      .update(congViec)
      .set({ mauCongViecId: mau.id, mauCongViecCode: mau.code })
      .where(eq(congViec.id, id));
    return id;
  }

  async tao(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof DebtNoticeBody>,
    ctx: RequestContext,
  ) {
    chiKeToan(actor, 'Thông báo nộp');
    // Mọi đường gửi email lấy khóa hạn mức trước, rồi mới tới khóa khác.
    if (input.gui_email) await khoaHanMuc(tx);
    const chon = await this.khoanDaChon(tx, actor, input);
    if (!chon.length) throw invalid('Các khoản đã chọn không còn nợ.');
    const ids = [...new Set(chon.map((k) => k.khachHangId))].sort();
    if (ids.length > TOI_DA_KHACH) throw invalid(`Mỗi lần tối đa ${TOI_DA_KHACH} khách.`);
    const khachs = await tx
      .select({ id: khachHang.id, ten: khachHang.tenDn, nvPhuTrach: khachHang.nvPhuTrach })
      .from(khachHang)
      .where(inArray(khachHang.id, ids))
      .orderBy(khachHang.code);

    const viec: KetQuaThongBao[] = [];
    for (const kh of khachs) {
      const khoan = chon.filter((k) => k.khachHangId === kh.id);
      const tong_no = khoan.reduce((s, k) => s + k.conNo, 0);
      const chung = { khach_hang_id: kh.id, ten_khach: kh.ten ?? '', tong_no };
      try {
        viec.push(
          await tx.transaction(async (sp) => {
            await khoaGhi(sp, `ho_so.${kh.id}`);
            const loai: LoaiKhoanNop = khoan.some((k) => k.loai === 'thue') ? 'thue' : 'bao_hiem';
            const mau = await this.mau(sp, actor, loai, ctx);
            const cu = await this.viecDangMo(sp, kh.id, mau, loai);
            const id = cu?.id ?? (await this.taoViec(sp, actor, kh, mau, khoan, input, ctx));
            const them = await this.ganKhoan(sp, id, khoan);
            if (cu && them) {
              await sp
                .update(congViec)
                .set({ version: cu.version + 1, updatedAt: new Date(), updatedBy: actor.id })
                .where(eq(congViec.id, cu.id));
              await this.audit.record(
                { actor, action: 'cong_viec.gan_khoan_no', entity: 'ops.cong_viec', entityId: id, after: { khoan_no: khoan.map((k) => k.id) }, ctx }, // prettier-ignore
                sp,
              );
            }
            const [row] = await sp
              .select({ code: congViec.code })
              .from(congViec)
              .where(eq(congViec.id, id));
            let thu = { email: '', da_gui: false };
            if (input.gui_email) {
              try {
                thu = await sp.transaction((t) => this.emails.guiLanDau(t, actor, id, ctx));
              } catch (e) {
                if (!(e instanceof ProblemError)) throw e;
                thu = { email: e.detail, da_gui: false };
              }
            }
            return { ...chung, cong_viec_id: id, code: row!.code, moi: !cu, ...thu, loi: null };
          }),
        );
      } catch (e) {
        if (!(e instanceof ProblemError)) throw e;
        viec.push({ ...chung, cong_viec_id: null, code: null, moi: false, email: '', da_gui: false, loi: e.detail }); // prettier-ignore
      }
    }
    return { viec };
  }
}
