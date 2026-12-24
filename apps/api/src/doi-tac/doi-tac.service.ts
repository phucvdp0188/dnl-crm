/**
 * Đối tác (nhà cung cấp) và công nợ phải trả: `Sales.js:dt_list_`, `dt_get_`, `dt_pay_`, `gt_receive_`,
 * `Api.js:api_save_`/`api_delete_` (DoiTac). Quyền `DT_QL`, không lọc theo khách hay mảng như hệ cũ.
 */
import {
  chia_hoa_hong_theo_dong,
  cong_no_doi_tac,
  don_cho_hoa_hong_ncc,
  ENUM_NGHIEP_VU,
  KHOAN_MUC_HOA_HONG_GT,
  ngay_viet_nam,
  phan_bo_hoa_hong_ncc,
  phat_sinh_theo_thang,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, maEnum, ngay, notFound, tenNguoiDung, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { raApi, vaoCot } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  chiTietDon,
  dichVu,
  doiTac,
  donHang,
  gioiThieuDt,
  thanhToan,
  users,
} from '../db/schema/index.js';
import { capNhatDon } from '../sales/don-hang-ghi.js';
import { dongDoiTac, phieuDoiTac, so, type DongDt, type PhieuDt } from './du-lieu.js';

const E = ENUM_NGHIEP_VU;
const HINH_THUC = E.HINH_THUC_TT.ma as [string, ...string[]];

const truong = {
  ten_dt: text(300),
  mst: text(40),
  dia_chi: text(500),
  nguoi_dai_dien: text(200),
  sdt: text(100),
  email: text(300),
  ngan_hang: text(200),
  so_tk: text(40),
  chu_tk: text(200),
  cong_no_dau_ky: z.number().int().min(-999_999_999_999_999).max(999_999_999_999_999).optional(),
  ngay_dau_ky: ngay,
  trang_thai: maEnum(E.TT_DT.ma),
  ghi_chu: text(2000),
  hh_gioi_thieu: text(40),
};
export const PartnerBody = z.strictObject(truong);

const tienDuong = z.number().int().positive().max(999_999_999_999_999);
const phieuChung = {
  so_tien: tienDuong,
  ngay: z.iso.date().optional(),
  hinh_thuc: z.enum(HINH_THUC).optional(),
  ghi_chu: text(1000),
  link_chung_tu: text(1000),
};
export const PartnerPayBody = z.strictObject({
  ...phieuChung,
  /** `thu`: đối tác hoàn tiền. */
  loai: z.enum(['chi', 'thu']).default('chi'),
});
export const ReceiveCommissionBody = z.strictObject({
  ...phieuChung,
  /** Chỉ ghi cho một đơn. */
  ma_don: z.string().trim().max(40).optional(),
  /** Cho phép phần dư thành khoản nhận trước, không gắn đơn. */
  cho_phep_du: z.boolean().optional(),
});

const ky = z.iso.date().optional();
export const PartnerQuery = z.object({
  q: z.string().trim().max(100).optional(),
  trang_thai: z.enum(E.TT_DT.ma as [string, ...string[]]).optional(),
  con_no: z.enum(['true', 'false']).optional(),
  con_hoa_hong: z.enum(['true', 'false']).optional(),
  tu: ky,
  den: ky,
});
export const PartnerDetailQuery = z.object({ tu: ky, den: ky });

type Row = typeof doiTac.$inferSelect;

function view(r: Row) {
  const o = raApi(r, ['cong_no_dau_ky']);
  delete o.zalo_uid;
  delete o.zalo_ten;
  delete o.zalo_tuong_tac_cuoi;
  return o as Record<string, unknown> & { version: number };
}

const trongKy = (ngayDong: string | null, tu?: string, den?: string) => {
  const d = (ngayDong ?? '').slice(0, 10);
  return (!tu || d >= tu) && (!den || d <= den);
};

const congNo = (r: Row, dong: DongDt[], phieu: PhieuDt[], tu?: string, den?: string) =>
  cong_no_doi_tac({
    cong_no_dau_ky: so(r.congNoDauKy),
    dong,
    phieu: phieu.filter((p) => !p.la_hoa_hong),
    phieu_hh: phieu.filter((p) => p.la_hoa_hong),
    tu,
    den,
  });

function theoDoiTac<T extends { doi_tac: string }>(ds: readonly T[]) {
  const m = new Map<string, T[]>();
  for (const x of ds) {
    const nhom = m.get(x.doi_tac);
    if (nhom) nhom.push(x);
    else m.set(x.doi_tac, [x]);
  }
  return (ma: string) => m.get(ma) ?? [];
}

@Injectable()
export class DoiTacService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  /** Danh sách ngắn cho ô chọn trên đơn, danh mục dịch vụ, tài khoản (hệ cũ `meta.partners`). */
  async options(actor: UserActor) {
    chiNhanVien(actor);
    const rows = await this.db
      .select({
        id: doiTac.id,
        code: doiTac.code,
        ten_dt: doiTac.tenDt,
        trang_thai: doiTac.trangThai,
      })
      .from(doiTac)
      .where(isNull(doiTac.deletedAt))
      .orderBy(asc(doiTac.tenDt));
    return { rows };
  }

  async list(actor: UserActor, query: z.infer<typeof PartnerQuery>) {
    chiNhanVien(actor);
    const q = query.q?.toLowerCase();
    const ds = await this.db
      .select()
      .from(doiTac)
      .where(
        and(
          isNull(doiTac.deletedAt),
          query.trang_thai ? eq(doiTac.trangThai, query.trang_thai) : undefined,
        ),
      )
      .orderBy(sql`length(${doiTac.code})`, asc(doiTac.code));
    const dong = theoDoiTac(await dongDoiTac(this.db));
    const phieu = theoDoiTac(await phieuDoiTac(this.db));
    const rows = ds
      .filter(
        (d) =>
          !q || [d.code, d.tenDt, d.mst, d.sdt, d.nguoiDaiDien].join(' ').toLowerCase().includes(q),
      )
      .map((d) => ({
        ...view(d),
        ...congNo(d, dong(d.code), phieu(d.code), query.tu, query.den),
      }))
      .filter((r) => query.con_no !== 'true' || r.con_lai > 0)
      .filter((r) => query.con_hoa_hong !== 'true' || r.hh_con_lai > 0);
    const cot = [
      'dau_ky',
      'phat_sinh',
      'da_tra',
      'con_lai',
      'hh_phat_sinh',
      'hh_da_nhan',
      'hh_con_lai',
    ] as const;
    const tong = Object.fromEntries(cot.map((k) => [k, rows.reduce((a, r) => a + r[k], 0)]));
    return { rows, tong };
  }

  private async tim(tx: DbOrTx, id: string, lock = false): Promise<Row> {
    const q = tx
      .select()
      .from(doiTac)
      .where(and(eq(doiTac.id, id), isNull(doiTac.deletedAt)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy đối tác.');
    return row;
  }

  /** `dt_data_`: dòng đơn, phiếu, công nợ, theo tháng, hoa hồng NCC. */
  async get(actor: UserActor, id: string, query: z.infer<typeof PartnerDetailQuery>) {
    chiNhanVien(actor);
    const d = await this.tim(this.db, id);
    const { tu, den } = query;
    const dong = await dongDoiTac(this.db, d.code);
    const phieu = await phieuDoiTac(this.db, d.code);
    const phieuHh = phieu.filter((p) => p.la_hoa_hong);
    const ten = await tenNguoiDung(this.db, [
      ...phieu.map((p) => p.nguoi_thu),
      ...dong.map((l) => l.nguoi_phu_trach),
    ]);
    const moiTruoc = <T extends { ngay: string | null; don?: string | null }>(ds: T[]) =>
      [...ds].sort((a, b) =>
        `${b.ngay ?? ''}${b.don ?? ''}`.localeCompare(`${a.ngay ?? ''}${a.don ?? ''}`),
      );
    const raPhieu = (ds: PhieuDt[]) =>
      moiTruoc(ds.filter((p) => trongKy(p.ngay, tu, den))).map((p) => ({
        ...p,
        ten_nguoi_thu: ten(p.nguoi_thu),
      }));
    const lichSu = moiTruoc(
      chia_hoa_hong_theo_dong(dong, phieuHh).filter((l) => trongKy(l.ngay, tu, den)),
    ).map((l) => ({
      ...l,
      gia_thu_khach: l.thanh_tien + l.tien_vat,
      ten_nguoi_phu_trach: ten(l.nguoi_phu_trach),
    }));
    const xn = lichSu.filter((l) => l.ncc_da_thu);
    const cong = <T>(ds: T[], f: (x: T) => number) => ds.reduce((a, x) => a + f(x), 0);
    return {
      ...view(d),
      cong_no: congNo(d, dong, phieu, tu, den),
      dong: moiTruoc(dong.filter((l) => trongKy(l.ngay, tu, den))).map((l) => ({
        ...l,
        gia_thu_khach: l.thanh_tien + l.tien_vat,
      })),
      phieu: raPhieu(phieu.filter((p) => !p.la_hoa_hong)),
      theo_thang: phat_sinh_theo_thang(dong),
      phieu_hoa_hong: raPhieu(phieuHh),
      cho_hoa_hong: don_cho_hoa_hong_ncc(dong, phieuHh),
      lich_su: lichSu,
      lich_su_tong: {
        so_don: new Set(lichSu.map((l) => l.don)).size,
        so_dong: lichSu.length,
        gia_thu_khach: cong(lichSu, (l) => l.gia_thu_khach),
        hhncc: cong(lichSu, (l) => l.hhncc),
        da_nhan: cong(lichSu, (l) => l.da_nhan),
        con_lai: cong(xn, (l) => l.hhncc - l.da_nhan),
        cho_xac_nhan: cong(lichSu, (l) => (l.ncc_da_thu ? 0 : l.hhncc)),
      },
    };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof PartnerBody>,
    ctx: RequestContext,
  ) {
    if (!input.ten_dt) throw invalid('Nhập tên đối tác.');
    const [row] = await tx
      .insert(doiTac)
      .values({
        ...vaoCot<typeof doiTac.$inferInsert>(input, ['cong_no_dau_ky']),
        tenDt: input.ten_dt,
        trangThai: input.trang_thai ?? 'dang_hop_tac',
        code: await nextCode(tx, 'crm.doi_tac'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'doi_tac.tao', entity: 'crm.doi_tac', entityId: row!.id, after: row, ctx },
      tx,
    );
    return view(row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof PartnerBody>,
    ctx: RequestContext,
  ) {
    if (input.ten_dt === null) throw invalid('Nhập tên đối tác.');
    return this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, id, true);
      if (cu.version !== version) throw versionConflict();
      const [row] = await tx
        .update(doiTac)
        .set({
          ...vaoCot<typeof doiTac.$inferInsert>(input, ['cong_no_dau_ky']),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(doiTac.id, id))
        .returning();
      await this.audit.record(
        { actor, action: 'doi_tac.sua', entity: 'crm.doi_tac', entityId: id, before: cu, after: row, ctx }, // prettier-ignore
        tx,
      );
      return view(row!);
    });
  }

  /** Chỉ xóa đối tác chưa dùng ở đâu; đã dùng thì chuyển "Ngừng". */
  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, id, true);
      if (cu.version !== version) throw versionConflict();
      const ma = cu.code;
      const dung = await tx.execute(sql`select 1
        where exists (select 1 from ${chiTietDon} where ${chiTietDon.doiTacCode} = ${ma})
          or exists (select 1 from ${thanhToan} where ${thanhToan.maDoiTuong} = ${ma})
          or exists (select 1 from ${dichVu} where ${dichVu.doiTacCode} = ${ma} and ${dichVu.deletedAt} is null)
          or exists (select 1 from ${gioiThieuDt} where ${gioiThieuDt.doiTacCode} = ${ma})
          or exists (select 1 from ${users} where ${users.doiTacId} = ${id} and ${users.deletedAt} is null)`);
      if (dung.rows.length) {
        throw new ProblemError(
          409,
          'dang_duoc_dung',
          'Đã có dữ liệu liên quan, không xóa được. Hãy chuyển trạng thái "Ngừng".',
        );
      }
      await tx
        .update(doiTac)
        .set({ deletedAt: new Date(), version: cu.version + 1, updatedBy: actor.id })
        .where(eq(doiTac.id, id));
      await this.audit.record(
        { actor, action: 'doi_tac.xoa', entity: 'crm.doi_tac', entityId: id, before: cu, ctx },
        tx,
      );
    });
  }

  private async ghiPhieu(
    tx: DbOrTx,
    actor: UserActor,
    values: Omit<typeof thanhToan.$inferInsert, 'code' | 'createdBy' | 'updatedBy'>,
    action: string,
    ctx: RequestContext,
  ) {
    const [row] = await tx
      .insert(thanhToan)
      .values({
        ...values,
        code: await nextCode(tx, 'fin.thanh_toan'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action, entity: 'fin.thanh_toan', entityId: row!.id, after: row, ctx },
      tx,
    );
    return { id: row!.id, code: row!.code, so_tien: so(row!.soTien), don_hang_id: row!.donHangId };
  }

  private ngayPhieu(v: string | undefined) {
    const homNay = ngay_viet_nam();
    if (v && v > homNay) throw invalid('Ngày phiếu ở tương lai.');
    return v ?? homNay;
  }

  /** `dt_pay_`: phiếu chi trả đối tác, hoặc đối tác hoàn tiền. */
  async pay(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof PartnerPayBody>,
    ctx: RequestContext,
  ) {
    const d = await this.tim(tx, id, true);
    const phieu = await this.ghiPhieu(
      tx,
      actor,
      {
        loai: input.loai,
        doiTuong: 'doi_tac',
        maDoiTuong: d.code,
        ngayTt: this.ngayPhieu(input.ngay),
        soTien: String(input.so_tien),
        hinhThuc: input.hinh_thuc ?? 'chuyen_khoan',
        nguoiThu: actor.id,
        linkChungTu: input.link_chung_tu ?? null,
        ghiChu: input.ghi_chu || `Thanh toán cho ${d.tenDt}`,
      },
      input.loai === 'thu' ? 'doi_tac.hoan_tien' : 'doi_tac.chi_tra',
      ctx,
    );
    return { phieu };
  }

  /** `gt_receive_`: ghi tiền hoa hồng NCC trả, phân bổ đơn cũ trước, rồi tính lại đơn. */
  async receiveCommission(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof ReceiveCommissionBody>,
    ctx: RequestContext,
  ) {
    const d = await this.tim(tx, id, true);
    const ngayTt = this.ngayPhieu(input.ngay);
    // Khóa mọi đơn có dòng NCC thu của đối tác trước khi đọc, để không chen với xác nhận hay thu tiền.
    const ids = [
      ...new Set((await dongDoiTac(tx, d.code)).filter((l) => l.ncc_thu).map((l) => l.don_id)),
    ];
    const don = ids.length
      ? await tx.select().from(donHang).where(inArray(donHang.id, ids)).orderBy(donHang.id).for('update') // prettier-ignore
      : [];
    const dong = await dongDoiTac(tx, d.code);
    const phieuHh = (await phieuDoiTac(tx, d.code)).filter((p) => p.la_hoa_hong);
    const phanBo = phan_bo_hoa_hong_ncc({
      so_tien: input.so_tien,
      don_cho: don_cho_hoa_hong_ncc(dong, phieuHh),
      don: input.ma_don,
      cho_phep_du: input.cho_phep_du,
      ten_doi_tac: d.tenDt,
    });
    const donTheoMa = new Map(don.map((x) => [x.code, x]));
    const dau = input.ghi_chu ? `${input.ghi_chu} – ` : '';
    const phieu = [];
    for (const p of phanBo) {
      const x = p.don ? donTheoMa.get(p.don)! : null;
      phieu.push(
        await this.ghiPhieu(
          tx,
          actor,
          {
            loai: 'thu',
            doiTuong: 'doi_tac',
            maDoiTuong: d.code,
            khoanMuc: KHOAN_MUC_HOA_HONG_GT,
            donHangId: x?.id ?? null,
            khachHangId: x?.khachHangId ?? null,
            ngayTt,
            soTien: String(p.so_tien),
            hinhThuc: input.hinh_thuc ?? 'chuyen_khoan',
            nguoiThu: actor.id,
            linkChungTu: input.link_chung_tu ?? null,
            ghiChu: x
              ? `${dau}Hoa hồng giới thiệu ${d.tenDt} – đơn ${x.code}`
              : `${dau}Hoa hồng ${d.tenDt} nhận trước, chưa gắn đơn`,
          },
          'doi_tac.nhan_hoa_hong',
          ctx,
        ),
      );
    }
    for (const p of phanBo) {
      if (!p.don) continue;
      await capNhatDon(tx, this.audit, {
        actor,
        cur: donTheoMa.get(p.don)!,
        action: 'don_hang.nhan_hoa_hong_ncc',
        ctx,
      });
    }
    return { phieu, ma_don: phanBo.map((p) => p.don).filter((x): x is string => !!x) };
  }
}
