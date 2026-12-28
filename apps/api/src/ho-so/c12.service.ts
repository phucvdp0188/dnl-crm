/**
 * Nhập thông báo C12-TS của cơ quan BHXH vào Nợ BHXH, KPCĐ (menu 22, K33; `TaxData.js:nb_findKH_`,
 * `nb_c12Preview_`, `nb_c12Save_`, `nb_saveCQ_`, `nb_cfg_`). Trình duyệt đọc PDF (`@dnl/domain` `c12.ts`); ở
 * đây nhận khách, tính số ghi sổ và ghi. Nhập lại cùng thông báo cập nhật đúng dòng cũ, không tạo trùng.
 */
import {
  co_dong_kpcd,
  dong_bh_chuyen_ky,
  han_nop_bh,
  la_bhxh,
  ngay_viet_nam,
  nhan_khach_theo_ten,
  tien_kpcd,
  tinh_c12,
  ty_le_kpcd,
  type Ky,
  type NgayNopBh,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { khoaGhi } from '../common/chung.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { coQuanQuanLy, khachHang, noBaoHiem } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { chiKeToan, khachDeGhi } from './chung.js';

const THANG = /^\d{4}-(0[1-9]|1[0-2])$/;
const tien = z.number().int().min(-999_999_999_999_999).max(999_999_999_999_999).default(0);
const tienCo = z.number().int().min(0).max(999_999_999_999_999).default(0);
const chuoi = (max: number) => z.string().trim().max(max).default('');
const ngayHoacTrong = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/)
  .default('');

/** Số liệu đã đọc từ một thông báo (không gửi file). */
const soLieu = {
  ky: z
    .string()
    .regex(/^(\d{4}-(0[1-9]|1[0-2]))?$/)
    .default(''),
  ten_dv: chuoi(300),
  ma_don_vi: chuoi(30),
  ngay_tb: ngayHoacTrong,
  so_ld: z.number().int().min(0).max(1_000_000).default(0),
  quy_luong: tienCo,
  ky_truoc_thieu: tien,
  ky_truoc_thua: tien,
  ky_truoc_lai: tien,
  phat_sinh: tien,
  dieu_chinh: tien,
  lai: tien,
  de_lai: tien,
  da_nop: tien,
  ck_thieu: tien,
  ck_thua: tien,
  ck_lai: tien,
};

export const NoticePreviewBody = z.strictObject({
  items: z
    .array(z.strictObject({ ...soLieu, khach_hang_id: z.uuid().optional() }))
    .min(1)
    .max(30),
});

export const NoticeImportBody = z.strictObject({
  items: z
    .array(
      z.strictObject({
        ...soLieu,
        ky: z.string().regex(THANG, 'Kỳ phải dạng YYYY-MM.'),
        khach_hang_id: z.uuid(),
        /** Lập khoản kinh phí công đoàn; bỏ trống thì theo hồ sơ khách. */
        kpcd: z.boolean().optional(),
        han_doi_chieu: ngayHoacTrong,
        ket_qua: z.array(z.string().max(300)).max(6).default([]),
        cq: z
          .strictObject({
            ten: chuoi(200),
            dia_chi: chuoi(250),
            sdt: chuoi(60),
            stk: chuoi(40),
            nh: chuoi(120),
            stk_kb: chuoi(40),
            kb: chuoi(120),
          })
          .prefault({}),
      }),
    )
    .min(1)
    .max(30),
});

export const InsuranceSettingsBody = z.strictObject({
  han_nop: z.union([z.literal(20), z.literal(30)]).optional(),
  ty_le_kpcd: z.number().gt(0).max(10).optional(),
});

type Khach = typeof khachHang.$inferSelect;
type Dong = typeof noBaoHiem.$inferSelect;
type Muc = z.infer<typeof NoticeImportBody>['items'][number];

const so = (v: string | null) => Number(v ?? 0);
const chuanMa = (s: string | null) => (s ?? '').replace(/\s+/g, '').toUpperCase();
const nhanKy = (ky: string) => `${ky.slice(5, 7)}/${ky.slice(0, 4)}`;
const vn = (s: string) => s.split('-').reverse().join('/');
const dinhTien = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

@Injectable()
export class C12Service {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  /* ---------- Cài đặt `BH_HanNop`, `KPCD_TyLe` ---------- */

  private async doc(tx: DbOrTx): Promise<{ han_nop: NgayNopBh; ty_le_kpcd: number }> {
    return {
      han_nop: (await caiDatChu(tx, 'BH_HanNop', '30')) === '20' ? 20 : 30,
      ty_le_kpcd: ty_le_kpcd(await caiDatChu(tx, 'KPCD_TyLe', '2')),
    };
  }

  async caiDat(actor: UserActor) {
    chiNhanVien(actor);
    return this.doc(this.db);
  }

  async suaCaiDat(
    actor: UserActor,
    input: z.infer<typeof InsuranceSettingsBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.bao_hiem');
      const cu = await this.doc(tx);
      const moi = { ...cu, ...input };
      if (moi.han_nop === cu.han_nop && moi.ty_le_kpcd === cu.ty_le_kpcd) return cu;
      await ghiCaiDat(tx, 'BH_HanNop', String(moi.han_nop), actor.id);
      await ghiCaiDat(tx, 'KPCD_TyLe', String(moi.ty_le_kpcd), actor.id);
      await this.audit.record(
        { actor, action: 'cai_dat.bao_hiem', entity: 'sys.cai_dat', entityId: null, before: cu, after: moi, ctx }, // prettier-ignore
        tx,
      );
      return moi;
    });
  }

  private hanCuaKhach(kh: Khach, macDinh: NgayNopBh, ky: string): string {
    const ngay: NgayNopBh =
      kh.hanNopBh === 'ngay_20' ? 20 : kh.hanNopBh === 'ngay_30' ? 30 : macDinh;
    return han_nop_bh(ky as Ky, ngay);
  }

  private dongCuaKhach(tx: DbOrTx, khachHangId: string, khoa = false) {
    const q = tx
      .select()
      .from(noBaoHiem)
      .where(and(isNull(noBaoHiem.deletedAt), eq(noBaoHiem.khachHangId, khachHangId)))
      .orderBy(noBaoHiem.ky, noBaoHiem.code);
    return khoa ? q.for('update') : q;
  }

  /** `nb_findKH_`: mã đơn vị đã gắn đúng một khách, không thì so tên đơn vị. */
  private async khachTheoMaDonVi(tx: DbOrTx, actor: UserActor, maDonVi: string) {
    const ma = chuanMa(maDonVi);
    if (!ma) return new Set<string>();
    const cua = async (bang: typeof coQuanQuanLy | typeof noBaoHiem) =>
      tx
        .select({ id: bang.khachHangId })
        .from(bang)
        .where(
          and(
            isNull(bang.deletedAt),
            sql`upper(regexp_replace(coalesce(${bang.maDonVi}, ''), '\\s', '', 'g')) = ${ma}`,
          ),
        );
    const ds = [...(await cua(coQuanQuanLy)), ...(await cua(noBaoHiem))];
    return new Set(ds.map((r) => r.id).filter((x): x is string => !!x));
  }

  async preview(actor: UserActor, input: z.infer<typeof NoticePreviewBody>) {
    chiKeToan(actor);
    const khach = await this.db
      .select()
      .from(khachHang)
      .where(
        and(isNull(khachHang.deletedAt), this.scope.khachCondition(actor, sql`crm.khach_hang.id`)),
      )
      .orderBy(asc(khachHang.code));
    const theoId = new Map(khach.map((k) => [k.id, k]));
    const cai = await this.doc(this.db);
    const tom = khach.map((k) => ({ id: k.id, code: k.code, ten_dn: k.tenDn }));
    const items = [];
    for (const it of input.items) {
      let kh: Khach | undefined;
      let nhan_theo: 'chon_tay' | 'ma_don_vi' | 'ten' | null = null;
      let goi_y: typeof tom = [];
      if (it.khach_hang_id) {
        kh = theoId.get(it.khach_hang_id);
        if (kh) nhan_theo = 'chon_tay';
      } else {
        const theoMa = [...(await this.khachTheoMaDonVi(this.db, actor, it.ma_don_vi))].filter(
          (id) => theoId.has(id),
        );
        if (theoMa.length === 1) {
          kh = theoId.get(theoMa[0]!);
          nhan_theo = 'ma_don_vi';
        } else {
          const r = nhan_khach_theo_ten(it.ten_dv, tom);
          goi_y = r.goi_y;
          if (r.chon) {
            kh = theoId.get(r.chon.id);
            nhan_theo = 'ten';
          }
        }
      }
      const c = tinh_c12(it);
      const canh_bao: string[] = [];
      if (!it.ky) canh_bao.push('Không đọc được kỳ (tháng) của thông báo.');
      if (c.lech) {
        canh_bao.push(
          `Số liệu không cân ${dinhTien(c.lech)} đ – ghi theo số "Chuyển kỳ sau" của cơ quan BHXH.`,
        );
      }
      const rows = kh ? await this.dongCuaKhach(this.db, kh.id) : [];
      const cur = rows.find((r) => r.ky === it.ky && la_bhxh(r.khoan));
      const cd = rows.find((r) => r.ky === it.ky && !la_bhxh(r.khoan));
      const co_ky_sau = !!it.ky && rows.some((r) => la_bhxh(r.khoan) && !!r.ky && r.ky > it.ky);
      if (cur?.ngayThongBao && it.ngay_tb && cur.ngayThongBao > it.ngay_tb) {
        canh_bao.push(`Đã có thông báo kỳ này ngày mới hơn (${vn(cur.ngayThongBao)}).`);
      }
      if (co_ky_sau) {
        canh_bao.push(
          'Khách đã có thông báo của kỳ sau: ghi kỳ này có thể mở lại nợ đã được chuyển sang kỳ sau.',
        );
      }
      const kpcd_tien = tien_kpcd(it.quy_luong, cai.ty_le_kpcd);
      items.push({
        khach_hang_id: kh?.id ?? null,
        khach_hang_code: kh?.code ?? null,
        ten_khach_hang: kh?.tenDn ?? null,
        nhan_theo,
        goi_y: goi_y.map((g) => ({ id: g.id, code: g.code, ten: g.ten_dn })),
        so: c,
        hien_tai: cur
          ? {
              id: cur.id,
              con_no: so(cur.conNo),
              trang_thai: cur.trangThai,
              ngay_thong_bao: cur.ngayThongBao,
            }
          : null,
        so_dong_chuyen:
          kh && it.ky
            ? dong_bh_chuyen_ky(
                rows.map((r) => ({ id: r.id, ky: r.ky, khoan: r.khoan, trang_thai: r.trangThai })),
                it.ky as Ky,
              ).length
            : 0,
        han_nop: kh && it.ky ? this.hanCuaKhach(kh, cai.han_nop, it.ky) : null,
        kpcd: kh ? co_dong_kpcd(kh.dongKpcd, kh.coLaoDong, it.so_ld) : false,
        kpcd_tien,
        kpcd_cu: cd ? { id: cd.id, so_phai_nop: so(cd.soPhaiNop), trang_thai: cd.trangThai } : null,
        co_ky_sau,
        canh_bao,
      });
    }
    return { cai_dat: cai, items };
  }

  /** `nb_saveCQ_`: mã đơn vị, tên và tài khoản cơ quan BHXH; chỉ điền ô còn trống. */
  private async luuCoQuan(
    tx: DbOrTx,
    actor: UserActor,
    khachHangId: string,
    it: Muc,
    ctx: RequestContext,
  ) {
    const ma = chuanMa(it.ma_don_vi);
    if (!ma && !it.cq.ten) return;
    const tk = [
      { so: it.cq.stk, nh: it.cq.nh },
      { so: it.cq.stk_kb, nh: it.cq.kb },
    ]
      .map((t) => ({ so: t.so.replace(/\s+/g, ''), nh: t.nh, ten: it.cq.ten.slice(0, 160) }))
      .filter((t) => /^[0-9A-Za-z.-]{4,40}$/.test(t.so));
    const [cu] = await tx
      .select()
      .from(coQuanQuanLy)
      .where(
        and(
          isNull(coQuanQuanLy.deletedAt),
          eq(coQuanQuanLy.khachHangId, khachHangId),
          eq(coQuanQuanLy.loai, 'Bảo hiểm xã hội'),
        ),
      )
      .orderBy(coQuanQuanLy.thuTu, coQuanQuanLy.code)
      .limit(1)
      .for('update');
    const moi = {
      tenCoQuan: it.cq.ten || null,
      maDonVi: ma || null,
      sdt: it.cq.sdt || null,
      diaChi: it.cq.dia_chi || null,
      taiKhoan: tk.length ? tk : null,
    };
    if (!cu) {
      const [row] = await tx
        .insert(coQuanQuanLy)
        .values({
          ...moi,
          code: await nextCode(tx, 'crm.co_quan_quan_ly'),
          khachHangId,
          loai: 'Bảo hiểm xã hội',
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();
      await this.audit.record(
        { actor, action: 'co_quan.tao', entity: 'crm.co_quan_quan_ly', entityId: row!.id, after: row, ctx }, // prettier-ignore
        tx,
      );
      return;
    }
    const doi: Partial<typeof moi> = {};
    if (moi.tenCoQuan && !cu.tenCoQuan) doi.tenCoQuan = moi.tenCoQuan;
    if (moi.maDonVi && !cu.maDonVi) doi.maDonVi = moi.maDonVi;
    if (moi.sdt && !cu.sdt) doi.sdt = moi.sdt;
    if (moi.diaChi && !cu.diaChi) doi.diaChi = moi.diaChi;
    if (moi.taiKhoan && !(Array.isArray(cu.taiKhoan) && cu.taiKhoan.length)) {
      doi.taiKhoan = moi.taiKhoan;
    }
    if (!Object.keys(doi).length) return;
    const [row] = await tx
      .update(coQuanQuanLy)
      .set({ ...doi, version: cu.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(coQuanQuanLy.id, cu.id))
      .returning();
    await this.audit.record(
      { actor, action: 'co_quan.sua', entity: 'crm.co_quan_quan_ly', entityId: cu.id, before: cu, after: row, ctx }, // prettier-ignore
      tx,
    );
  }

  private async ghiDong(
    tx: DbOrTx,
    actor: UserActor,
    cu: Dong | undefined,
    moi: Partial<typeof noBaoHiem.$inferInsert>,
    ctx: RequestContext,
  ): Promise<Dong> {
    const [row] = cu
      ? await tx
          .update(noBaoHiem)
          .set({ ...moi, version: cu.version + 1, updatedAt: new Date(), updatedBy: actor.id })
          .where(eq(noBaoHiem.id, cu.id))
          .returning()
      : await tx
          .insert(noBaoHiem)
          .values({
            ...moi,
            code: await nextCode(tx, 'fin.no_bao_hiem'),
            createdBy: actor.id,
            updatedBy: actor.id,
          })
          .returning();
    await this.audit.record(
      { actor, action: 'no_bao_hiem.tu_c12', entity: 'fin.no_bao_hiem', entityId: row!.id, before: cu, after: row, ctx }, // prettier-ignore
      tx,
    );
    return row!;
  }

  async import(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof NoticeImportBody>,
    ctx: RequestContext,
  ) {
    chiKeToan(actor);
    const khachTheo = new Map<string, Khach>();
    for (const id of [...new Set(input.items.map((i) => i.khach_hang_id))].sort()) {
      khachTheo.set(id, await khachDeGhi(tx, this.scope, actor, id));
      await khoaGhi(tx, `ho_so.${id}`);
    }
    const cai = await this.doc(tx);
    const out = {
      so_dong: 0,
      so_chuyen: 0,
      so_kpcd: 0,
      items: [] as { khach_hang_id: string; ky: string; id: string; version: number }[],
      khoan_no_ids: [] as string[],
    };
    // Kỳ cũ ghi trước, để thông báo kỳ sau trong cùng lượt chuyển được nợ của nó.
    const thuTu = input.items
      .map((it, i) => ({ it, i }))
      .sort((a, b) => a.it.ky.localeCompare(b.it.ky) || a.i - b.i);
    for (const { it, i } of thuTu) {
      const kh = khachTheo.get(it.khach_hang_id)!;
      const c = tinh_c12(it);
      const han = this.hanCuaKhach(kh, cai.han_nop, it.ky);
      const rows = await this.dongCuaKhach(tx, kh.id, true);
      const cur = rows.find((r) => r.ky === it.ky && la_bhxh(r.khoan));
      const maDonVi = chuanMa(it.ma_don_vi) || null;
      const ghiChu = [
        `Nhập từ thông báo C12-TS${it.ngay_tb ? ` ngày ${vn(it.ngay_tb)}` : ''}`,
        c.so_thua ? `nộp thừa ${dinhTien(c.so_thua)} đ chuyển kỳ sau` : '',
        c.lech ? `lệch ${dinhTien(c.lech)} đ` : '',
      ]
        .filter(Boolean)
        .join('; ');
      const row = await this.ghiDong(
        tx,
        actor,
        cur,
        {
          khachHangId: kh.id,
          ky: it.ky,
          khoan: 'bhxh_bhyt_bhtn',
          soLaoDong: it.so_ld,
          soPhaiNop: String(c.so_phai_nop),
          soDaNop: String(c.so_da_nop),
          conNo: String(c.con_no),
          hanNop: han,
          trangThai: c.con_no > 0 ? 'con_no' : 'da_nop_du',
          kyTruocNo: String(c.ky_truoc_no),
          phatSinh: String(c.phat_sinh),
          tienLai: String(c.tien_lai),
          soThua: String(c.so_thua),
          quyLuong: String(it.quy_luong),
          // Giữ tên khóa của hệ cũ để khớp dữ liệu đã chuyển.
          chiTiet: {
            kyTruocThieu: it.ky_truoc_thieu,
            kyTruocThua: it.ky_truoc_thua,
            kyTruocLai: it.ky_truoc_lai,
            phatSinh: it.phat_sinh,
            dieuChinh: it.dieu_chinh,
            lai: it.lai,
            deLai: it.de_lai,
            daNop: c.so_da_nop,
            ckThieu: it.ck_thieu,
            ckThua: c.so_thua,
            ckLai: it.ck_lai,
            coQuan: it.cq.ten,
            hanDoiChieu: it.han_doi_chieu,
            ketQua: it.ket_qua,
          },
          maDonVi,
          ngayThongBao: it.ngay_tb || ngay_viet_nam(),
          ghiChu: ghiChu.slice(0, 2000),
        },
        ctx,
      );
      out.so_dong += 1;
      out.items[i] = { khach_hang_id: kh.id, ky: it.ky, id: row.id, version: row.version };
      out.khoan_no_ids.push(row.id);

      // Nợ các kỳ trước đã được thông báo này mang sang.
      const chuyen = dong_bh_chuyen_ky(
        rows.map((r) => ({ id: r.id, ky: r.ky, khoan: r.khoan, trang_thai: r.trangThai, cu: r })),
        it.ky as Ky,
      );
      for (const { cu } of chuyen) {
        const note = [`Chuyển sang thông báo C12 kỳ ${nhanKy(it.ky)}`, cu.ghiChu].filter(Boolean);
        await this.ghiDong(
          tx,
          actor,
          cu,
          { trangThai: 'da_chuyen_ky_sau', conNo: '0', ghiChu: note.join('; ').slice(0, 2000) },
          ctx,
        );
        out.so_chuyen += 1;
      }

      const coCd = it.kpcd ?? co_dong_kpcd(kh.dongKpcd, kh.coLaoDong, it.so_ld);
      if (kh.dongKpcd === null && it.kpcd !== undefined) {
        const [moi] = await tx
          .update(khachHang)
          .set({
            dongKpcd: coCd,
            version: kh.version + 1,
            updatedAt: new Date(),
            updatedBy: actor.id,
          }) // prettier-ignore
          .where(eq(khachHang.id, kh.id))
          .returning();
        await this.audit.record(
          { actor, action: 'khach_hang.dong_kpcd', entity: 'crm.khach_hang', entityId: kh.id, before: { dong_kpcd: null }, after: { dong_kpcd: coCd }, ctx }, // prettier-ignore
          tx,
        );
        khachTheo.set(kh.id, moi!);
      }
      const phaiNop = tien_kpcd(it.quy_luong, cai.ty_le_kpcd);
      if (coCd && phaiNop > 0) {
        const cd = rows.find((r) => r.ky === it.ky && !la_bhxh(r.khoan));
        // Khoản đã có người ghi số nộp hoặc đã đóng thì giữ nguyên.
        if (!cd || (!(so(cd.soDaNop) > 0) && cd.trangThai === 'con_no')) {
          const moi = await this.ghiDong(
            tx,
            actor,
            cd,
            {
              ...(cd
                ? {}
                : {
                    khachHangId: kh.id,
                    ky: it.ky,
                    khoan: 'kinh_phi_cong_doan',
                    soDaNop: '0',
                  }),
              soLaoDong: it.so_ld,
              soPhaiNop: String(phaiNop),
              conNo: String(phaiNop),
              trangThai: 'con_no',
              quyLuong: String(it.quy_luong),
              hanNop: han,
              maDonVi,
              ghiChu: `Tự lập: ${cai.ty_le_kpcd}% × quỹ lương đóng BHXH ${dinhTien(it.quy_luong)} đ (thông báo C12 kỳ ${nhanKy(it.ky)})`,
            },
            ctx,
          );
          out.so_kpcd += 1;
          out.khoan_no_ids.push(moi.id);
        }
      }
      await this.luuCoQuan(tx, actor, kh.id, it, ctx);
    }
    // Một dòng có thể bị sửa tiếp trong cùng lượt: đọc lại phiên bản, và chỉ trả khoản còn nợ.
    const cuoi = await tx
      .select({ id: noBaoHiem.id, version: noBaoHiem.version, conNo: noBaoHiem.conNo })
      .from(noBaoHiem)
      .where(sql`${noBaoHiem.id} = any(${`{${out.khoan_no_ids.join(',')}}`}::uuid[])`)
      .orderBy(noBaoHiem.code);
    for (const d of out.items) d.version = cuoi.find((r) => r.id === d.id)!.version;
    out.khoan_no_ids = cuoi.filter((r) => so(r.conNo) > 0).map((r) => r.id);
    return out;
  }
}
