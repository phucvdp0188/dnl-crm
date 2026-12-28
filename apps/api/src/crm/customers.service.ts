/** Khách hàng, viết lại `Business.js:kh_list_`, `kh_save_`. Hồ sơ 360 ở `customer-360.service.ts`. */
import {
  chuan_mst,
  ENUM_NGHIEP_VU,
  kiem_mang_phu_trach,
  ma_enum,
  ngay_viet_nam,
  phu_trach_khi_tao,
  truong_nhom_mac_dinh,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { decodeCursor, pageQuery, paginate } from '../common/cursor.js';
import { KhachTtQuery, kiemNv, MangQuery, NvQuery, trangThaiKhachSql } from '../common/khach-tt.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  caiDat,
  khachHang,
  lienHe,
  nguoiGioiThieu,
  noBaoHiem,
  noThue,
} from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { idKhachQuanLy, NHOM_QL } from '../tong-quan/du-lieu-khach.js';
import { sanitize } from '../serialize/sanitize.js';
import {
  daGui,
  invalid,
  iso,
  khachTrongPhamVi,
  mangCuaActor,
  khoaGhi,
  layNhanVien,
  like,
  maEnum,
  ngay,
  notFound,
  outOfScope,
  so,
  tenNguoiDung,
  text,
  uuidRef,
} from '../common/chung.js';
import { chuanLienLac } from './contacts.service.js';
import { congNoConLai, dichVuDangDung, noCoQuanConLai } from './list-columns.js';
import { demViec } from './tasks-count.js';

const E = ENUM_NGHIEP_VU;
const bool = z.boolean().nullable().optional();
/** Link ngoài. Chỉ http(s): web sẽ mở thẳng link này. */
const link = z
  .union([z.url({ protocol: /^https?$/ }).max(500), z.literal(''), z.null()])
  .transform((v) => v || null)
  .optional();

export const CustomerBody = z.strictObject({
  ten_dn: text(300),
  mst: text(40),
  ma_dinh_danh: text(40),
  dia_chi: text(500),
  nguoi_dai_dien: text(200),
  chuc_vu_ndd: text(100),
  sdt: text(100),
  email: text(300),
  loai_hinh: maEnum(E.LOAI_HINH.ma),
  linh_vuc: maEnum(E.LINH_VUC.ma),
  co_xnk: bool,
  phu_thu_xnk: z.number().min(0).max(100).nullable().optional(),
  thue_vat: maEnum(E.VAT.ma),
  ky_ke_khai_thue: maEnum(E.KY_KE_KHAI.ma),
  co_lao_dong: bool,
  ngay_bat_dau: ngay,
  tinh_trang: maEnum(E.TINH_TRANG_DN.ma),
  trang_thai: maEnum(E.TT_KH.ma),
  loai_kh: maEnum(E.LOAI_KH.ma),
  nguon_khach: maEnum(E.NGUON_KH.ma),
  /** Mã người giới thiệu. */
  ngt_code: text(40),
  lien_he_id: uuidRef,
  nv_phu_trach: uuidRef,
  truong_nhom: uuidRef,
  nv_phap_ly: uuidRef,
  ghi_chu: text(2000),
  cccd: text(20),
  ngay_cap_cccd: ngay,
  noi_cap_cccd: text(200),
  ten_dn_du_kien: text(300),
  dong_kpcd: bool,
  /** Khách từ chối tin quảng bá ZNS: chiến dịch không gửi cho khách này. */
  zns_tu_choi: z.boolean().optional(),
  han_nop_bh: maEnum(E.HAN_NOP_BH.ma),
  giay_phep_kd: link,
  thu_muc_drive: link,
  la_doi_tac_gui: z.boolean().optional(),
  kh_gui_id: uuidRef,
  dau_moi_dt: text(500),
});
export type CustomerInput = z.infer<typeof CustomerBody>;

/** Giá trị lọc `_trong` = trường đang trống (`kh_list_`). */
const loc = (ma: readonly string[]) =>
  z.enum(['_trong', ...ma] as [string, ...string[]]).optional();
const locId = z.union([z.literal('_trong'), z.uuid()]).optional();

export const CustomerQuery = z.object({
  q: z.string().trim().max(100).optional(),
  tinh_trang: loc(E.TINH_TRANG_DN.ma),
  trang_thai: loc(E.TT_KH.ma),
  linh_vuc: loc(E.LINH_VUC.ma),
  ky_ke_khai_thue: loc(E.KY_KE_KHAI.ma),
  loai_kh: loc(E.LOAI_KH.ma),
  nguon_khach: loc(E.NGUON_KH.ma),
  nv_phu_trach: locId,
  truong_nhom: locId,
  nv_phap_ly: locId,
  /** Trạng thái khách đang tính như Tổng quan (gồm Hoàn thành dịch vụ). */
  khach_tt: KhachTtQuery.optional(),
  /** Khách do nhân viên này phụ trách (kế toán hoặc pháp lý); trong cây của người gọi. */
  nv: NvQuery.optional(),
  /** Khách thuộc mảng (đã từng được phục vụ ở mảng, như khối "Khách tôi quản lý"). */
  mang: MangQuery.optional(),
  /** Nhóm của khối "Khách tôi quản lý" (theo `mang`): số trên Tổng quan = số dòng ở đây. */
  nhom_ql: z.enum(NHOM_QL).optional(),
  ...pageQuery,
});

type KhachHang = typeof khachHang.$inferSelect;
type Insert = typeof khachHang.$inferInsert;

const COT = {
  ten_dn: 'tenDn',
  mst: 'mst',
  ma_dinh_danh: 'maDinhDanh',
  dia_chi: 'diaChi',
  nguoi_dai_dien: 'nguoiDaiDien',
  chuc_vu_ndd: 'chucVuNdd',
  sdt: 'sdt',
  email: 'email',
  loai_hinh: 'loaiHinh',
  linh_vuc: 'linhVuc',
  co_xnk: 'coXnk',
  phu_thu_xnk: 'phuThuXnk',
  thue_vat: 'thueVat',
  ky_ke_khai_thue: 'kyKeKhaiThue',
  co_lao_dong: 'coLaoDong',
  ngay_bat_dau: 'ngayBatDau',
  tinh_trang: 'tinhTrang',
  trang_thai: 'trangThai',
  loai_kh: 'loaiKh',
  nguon_khach: 'nguonKhach',
  ngt_code: 'ngtCode',
  lien_he_id: 'lienHeId',
  nv_phu_trach: 'nvPhuTrach',
  truong_nhom: 'truongNhom',
  nv_phap_ly: 'nvPhapLy',
  ghi_chu: 'ghiChu',
  cccd: 'cccd',
  ngay_cap_cccd: 'ngayCapCccd',
  noi_cap_cccd: 'noiCapCccd',
  ten_dn_du_kien: 'tenDnDuKien',
  dong_kpcd: 'dongKpcd',
  zns_tu_choi: 'znsTuChoi',
  han_nop_bh: 'hanNopBh',
  giay_phep_kd: 'giayPhepKd',
  thu_muc_drive: 'thuMucDrive',
  la_doi_tac_gui: 'laDoiTacGui',
  kh_gui_id: 'khGuiId',
  dau_moi_dt: 'dauMoiDt',
} as const satisfies Record<keyof CustomerInput, keyof Insert>;

function toColumns(input: Partial<CustomerInput>): Partial<Insert> {
  return Object.fromEntries(
    Object.entries(daGui(input)).map(([k, v]) => [
      COT[k as keyof typeof COT],
      k === 'phu_thu_xnk' && typeof v === 'number' ? String(v) : v,
    ]),
  );
}

export function toCustomer(r: KhachHang) {
  return {
    id: r.id,
    code: r.code,
    version: r.version,
    ten_dn: r.tenDn,
    mst: r.mst,
    ma_dinh_danh: r.maDinhDanh,
    dia_chi: r.diaChi,
    nguoi_dai_dien: r.nguoiDaiDien,
    chuc_vu_ndd: r.chucVuNdd,
    sdt: r.sdt,
    email: r.email,
    loai_hinh: r.loaiHinh,
    linh_vuc: r.linhVuc,
    co_xnk: r.coXnk,
    phu_thu_xnk: so(r.phuThuXnk),
    thue_vat: r.thueVat,
    ky_ke_khai_thue: r.kyKeKhaiThue,
    co_lao_dong: r.coLaoDong,
    ngay_bat_dau: r.ngayBatDau,
    tinh_trang: r.tinhTrang,
    trang_thai: r.trangThai,
    loai_kh: r.loaiKh,
    nguon_khach: r.nguonKhach,
    ngt_code: r.ngtCode,
    lien_he_id: r.lienHeId,
    nv_phu_trach: r.nvPhuTrach,
    truong_nhom: r.truongNhom,
    nv_phap_ly: r.nvPhapLy,
    thu_muc_drive: r.thuMucDrive,
    ghi_chu: r.ghiChu,
    cccd: r.cccd,
    ngay_cap_cccd: r.ngayCapCccd,
    noi_cap_cccd: r.noiCapCccd,
    ten_dn_du_kien: r.tenDnDuKien,
    dong_kpcd: r.dongKpcd,
    zns_tu_choi: r.znsTuChoi,
    han_nop_bh: r.hanNopBh,
    giay_phep_kd: r.giayPhepKd,
    la_doi_tac_gui: r.laDoiTacGui,
    kh_gui_id: r.khGuiId,
    dau_moi_dt: r.dauMoiDt,
    ngay_doi_tt: r.ngayDoiTt,
    ly_do_tt: r.lyDoTt,
    created_at: iso(r.createdAt),
    updated_at: iso(r.updatedAt),
  };
}

/** Dữ liệu tạo khách. */
export type NewCustomer = Omit<CustomerInput, 'nguon_khach'> & { nguon_khach?: string | null };

/** Dữ liệu chép từ cơ hội khi chuyển: đã nằm trong hệ thống nên không kiểm lại. */
export interface TuCoHoi {
  sdt: string | null;
  email: string | null;
  lienHeId?: string | null;
  ngtCode?: string | null;
}

async function kiemNguoiGioiThieu(tx: DbOrTx, ma: string): Promise<void> {
  const [n] = await tx
    .select({ id: nguoiGioiThieu.id })
    .from(nguoiGioiThieu)
    .where(and(eq(nguoiGioiThieu.code, ma), isNull(nguoiGioiThieu.deletedAt)));
  if (!n) throw invalid(`Không tìm thấy người giới thiệu ${ma}.`);
}

@Injectable()
export class CustomersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: UserActor, query: z.infer<typeof CustomerQuery>) {
    const after = decodeCursor(query.cursor);
    const q = query.q;
    const eqOrBlank = (col: AnyPgColumn, v: string | undefined): SQL | undefined =>
      v === undefined ? undefined : v === '_trong' ? isNull(col) : eq(col, v);
    await kiemNv(this.scope, this.db, actor, query.nv);
    const idQl =
      query.mang || query.nhom_ql
        ? await idKhachQuanLy(
            this.db,
            this.scope,
            actor,
            { nv: query.nv, mang: query.mang, nhom: query.nhom_ql },
            ngay_viet_nam(),
          )
        : null;
    const rows = await this.db
      .select()
      .from(khachHang)
      .where(
        and(
          khachTrongPhamVi(this.scope, actor),
          idQl ? inArray(khachHang.id, idQl) : undefined,
          query.nv && !idQl
            ? sql`(${khachHang.nvPhuTrach} = ${query.nv}::uuid or ${khachHang.nvPhapLy} = ${query.nv}::uuid)`
            : undefined,
          trangThaiKhachSql(query.khach_tt),
          q
            ? or(
                ...[
                  khachHang.code,
                  khachHang.tenDn,
                  khachHang.mst,
                  khachHang.nguoiDaiDien,
                  khachHang.sdt,
                ].map((c) => ilike(c, like(q))),
              )
            : undefined,
          // Tổng quan đếm khách chưa nhập tình trạng là "đang hoạt động": danh sách khớp số đó.
          query.tinh_trang === 'dang_hoat_dong'
            ? or(eq(khachHang.tinhTrang, 'dang_hoat_dong'), isNull(khachHang.tinhTrang))
            : eqOrBlank(khachHang.tinhTrang, query.tinh_trang),
          // "Đã thanh lý" gồm cả giá trị cũ "Ngừng" (`kh_list_`).
          query.trang_thai === 'da_thanh_ly'
            ? inArray(khachHang.trangThai, ['da_thanh_ly', 'ngung'])
            : eqOrBlank(khachHang.trangThai, query.trang_thai),
          eqOrBlank(khachHang.linhVuc, query.linh_vuc),
          eqOrBlank(khachHang.kyKeKhaiThue, query.ky_ke_khai_thue),
          eqOrBlank(khachHang.loaiKh, query.loai_kh),
          eqOrBlank(khachHang.nguonKhach, query.nguon_khach),
          eqOrBlank(khachHang.nvPhuTrach, query.nv_phu_trach),
          eqOrBlank(khachHang.truongNhom, query.truong_nhom),
          eqOrBlank(khachHang.nvPhapLy, query.nv_phap_ly),
          after
            ? sql`(length(${khachHang.code}), ${khachHang.code}) > (length(${after}), ${after})`
            : undefined,
        ),
      )
      .orderBy(sql`length(${khachHang.code})`, khachHang.code)
      .limit(query.limit + 1);

    const page = paginate(rows, query.limit);
    const ten = await tenNguoiDung(
      this.db,
      page.rows.flatMap((r) => [r.nvPhuTrach, r.truongNhom, r.nvPhapLy]),
    );
    const viec = await demViec(
      this.db,
      actor,
      page.rows.map((r) => r.id),
    );
    const ids = page.rows.map((r) => r.id);
    // Nợ thuế, nợ bảo hiểm thuộc mảng Kế toán (`Auth.js:433`).
    const xemNo = actor.actorType === 'staff' && mangCuaActor(actor) !== 'phap_ly';
    const [dichVu, conNo, thue, baoHiem] = await Promise.all([
      dichVuDangDung(this.db, actor, ids),
      can(actor, 'CN_XEM') ? congNoConLai(this.db, actor, ids) : null,
      xemNo ? noCoQuanConLai(this.db, noThue, ids) : null,
      xemNo ? noCoQuanConLai(this.db, noBaoHiem, ids) : null,
    ]);
    const out = page.rows.map((r) => ({
      ...toCustomer(r),
      dich_vu: dichVu.get(r.id) ?? [],
      cong_no_con_lai: conNo ? (conNo.get(r.id) ?? 0) : null,
      no_thue: thue ? (thue.get(r.id) ?? 0) : null,
      no_bao_hiem: baoHiem ? (baoHiem.get(r.id) ?? 0) : null,
      ten_nv_phu_trach: ten(r.nvPhuTrach),
      ten_truong_nhom: ten(r.truongNhom),
      ten_nv_phap_ly: ten(r.nvPhapLy),
      viec_mo: viec.get(r.id)?.mo ?? 0,
      viec_qua_han: viec.get(r.id)?.qua_han ?? 0,
    }));
    return { rows: sanitize(actor, 'khach_hang', out), next_cursor: page.next_cursor };
  }

  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false) {
    const query = tx
      .select()
      .from(khachHang)
      .where(and(eq(khachHang.id, id), khachTrongPhamVi(this.scope, actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy khách hàng hoặc bạn không có quyền.');
    return row;
  }

  /** `kh_save_` so MST nguyên chuỗi; ở đây bỏ cách/chấm hai phía và chặn cả khi sửa. */
  private async kiemTrungMst(tx: DbOrTx, mst: string, boQua: string | null) {
    await khoaGhi(tx, 'khach_hang.mst');
    const [dup] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(
        and(
          isNull(khachHang.deletedAt),
          sql`regexp_replace(${khachHang.mst}, '[[:space:].]', '', 'g') = ${mst}`,
          boQua ? ne(khachHang.id, boQua) : undefined,
        ),
      )
      .limit(1);
    if (dup) throw new ProblemError(409, 'trung_mst', `MST ${mst} đã tồn tại.`);
  }

  /** Liên hệ gắn trực tiếp phải trong phạm vi, để không tự mở quyền xem bằng cách đoán id. */
  private async kiemLienHe(tx: DbOrTx, actor: UserActor, id: string) {
    const [row] = await tx
      .select({ id: lienHe.id })
      .from(lienHe)
      .where(and(eq(lienHe.id, id), isNull(lienHe.deletedAt), this.scope.contactCondition(actor)));
    if (!row) throw outOfScope('Bạn không có quyền với người liên hệ này.');
  }

  private async vatMacDinh(tx: DbOrTx): Promise<string> {
    const [row] = await tx
      .select({ gt: caiDat.giaTri })
      .from(caiDat)
      .where(and(eq(caiDat.ten, 'VAT_MacDinh'), isNull(caiDat.deletedAt)));
    return ma_enum('VAT', row?.gt ?? '') ?? 'vat_8';
  }

  /** Phần tạo của `kh_save_`, dùng chung cho `POST /customers` và `:convert`. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    raw: NewCustomer,
    ctx: RequestContext,
    tuCoHoi?: TuCoHoi,
  ): Promise<KhachHang> {
    const input = chuanLienLac(raw);
    if (!input.ten_dn) throw invalid('Nhập tên doanh nghiệp.');
    const mst = chuan_mst(input.mst ?? '') || null;
    if (mst) await this.kiemTrungMst(tx, mst, null);
    if (input.lien_he_id) await this.kiemLienHe(tx, actor, input.lien_he_id);
    if (input.ngt_code) await kiemNguoiGioiThieu(tx, input.ngt_code);
    // Ngoài phạm vi là 404.
    if (input.kh_gui_id) await this.find(actor, input.kh_gui_id, tx);

    const nguoiTao = await layNhanVien(tx, actor.id, 'Người tạo');
    const phuTrach = phu_trach_khi_tao(nguoiTao, input);
    const nv = await layNhanVien(tx, phuTrach.nv_phu_trach, 'NV phụ trách (kế toán)');
    kiem_mang_phu_trach(nv, 'nv_phu_trach');
    if (phuTrach.nv_phap_ly) {
      kiem_mang_phu_trach(
        await layNhanVien(tx, phuTrach.nv_phap_ly, 'NV pháp lý phụ trách'),
        'nv_phap_ly',
      );
    }
    if (input.truong_nhom) await layNhanVien(tx, input.truong_nhom, 'Trưởng nhóm');

    const [row] = await tx
      .insert(khachHang)
      .values({
        ...toColumns(input as CustomerInput),
        ...tuCoHoi,
        code: await nextCode(tx, 'crm.khach_hang'),
        mst,
        trangThai: input.trang_thai ?? 'dang_hop_tac',
        tinhTrang: input.tinh_trang ?? 'dang_hoat_dong',
        ngayBatDau: input.ngay_bat_dau ?? ngay_viet_nam(),
        thueVat: input.thue_vat ?? (await this.vatMacDinh(tx)),
        kyKeKhaiThue: input.ky_ke_khai_thue ?? 'quy',
        coXnk: input.co_xnk ?? input.linh_vuc === 'thuong_mai_co_xnk',
        nvPhuTrach: phuTrach.nv_phu_trach,
        nvPhapLy: phuTrach.nv_phap_ly,
        truongNhom: input.truong_nhom ?? truong_nhom_mac_dinh(nv),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'khach_hang.tao',
        entity: 'crm.khach_hang',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    return row!;
  }

  /** Phần sửa của `kh_save_`. */
  async update(
    actor: UserActor,
    id: string,
    version: number,
    raw: CustomerInput,
    ctx: RequestContext,
  ) {
    const input = chuanLienLac(raw);
    if (input.ten_dn === null) throw invalid('Nhập tên doanh nghiệp.');
    // Hệ cũ cho để trống; ở đây chặn vì bỏ trống là lách quy tắc "chỉ giao trong nhóm".
    if (input.nv_phu_trach === null) throw invalid('Khách phải có NV phụ trách.');
    return this.db.transaction(async (tx) => {
      const cur = await this.find(actor, id, tx, true);
      if (cur.version !== version) throw versionConflict();
      const patch: CustomerInput = { ...input };

      if (patch.linh_vuc === 'thuong_mai_co_xnk' && patch.co_xnk == null) patch.co_xnk = true;
      if (patch.mst !== undefined && (patch.mst ?? '') !== (cur.mst ?? '')) {
        patch.mst = chuan_mst(patch.mst ?? '') || null;
        if (patch.mst) await this.kiemTrungMst(tx, patch.mst, id);
      }
      if (patch.ngt_code && patch.ngt_code !== cur.ngtCode) {
        await kiemNguoiGioiThieu(tx, patch.ngt_code);
      }
      if (patch.lien_he_id && patch.lien_he_id !== cur.lienHeId) {
        await this.kiemLienHe(tx, actor, patch.lien_he_id);
      }
      if (patch.kh_gui_id && patch.kh_gui_id !== cur.khGuiId) {
        if (patch.kh_gui_id === id) throw invalid('Khách không thể do chính mình gửi.');
        await this.find(actor, patch.kh_gui_id, tx);
      }
      await this.kiemDoiPhuTrach(tx, actor, cur, patch);

      const [row] = await tx
        .update(khachHang)
        .set({
          ...toColumns(patch),
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(khachHang.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'khach_hang.sua',
          entity: 'crm.khach_hang',
          entityId: id,
          before: cur,
          after: row,
          ctx,
        },
        tx,
      );
      return sanitize(actor, 'khach_hang', toCustomer(row!));
    });
  }

  private async kiemDoiPhuTrach(
    tx: DbOrTx,
    actor: UserActor,
    cur: KhachHang,
    patch: CustomerInput,
  ) {
    const trongNhom = async (id: string) =>
      actor.phamVi === 'tat_ca' || (await this.scope.userIdsInScope(actor, tx)).includes(id);

    const nv = patch.nv_phu_trach;
    if (nv && nv !== cur.nvPhuTrach && !(await trongNhom(nv))) {
      throw outOfScope('Chỉ giao khách cho nhân viên trong nhóm của bạn.');
    }
    const pl = patch.nv_phap_ly;
    if (pl && pl !== cur.nvPhapLy && !(await trongNhom(pl)) && !actor.permissions.has('CV_GIAO')) {
      throw outOfScope('Không có quyền đổi NV pháp lý phụ trách.');
    }
    if (nv) {
      kiem_mang_phu_trach(await layNhanVien(tx, nv, 'NV phụ trách (kế toán)'), 'nv_phu_trach');
    }
    if (pl) {
      kiem_mang_phu_trach(await layNhanVien(tx, pl, 'NV pháp lý phụ trách'), 'nv_phap_ly');
    }
    if (patch.truong_nhom) await layNhanVien(tx, patch.truong_nhom, 'Trưởng nhóm');
  }
}
