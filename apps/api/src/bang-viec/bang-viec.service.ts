/**
 * Bảng việc tháng, viết lại `BangViec.js:bv_board_`, `bv_team_`, `bv_company_`, `bv_attention_`,
 * `bv_canSee_`. Chốt điểm tháng là mới ở hệ mới (ADR-008 mục 3.6, `ops.diem_bang_viec`).
 */
import {
  bang_cua_nhan_vien,
  viec_trong_thang,
  khach_can_chu_y,
  LoiNghiepVu,
  ngay_viet_nam,
  nhom_toan_cong_ty,
  tong_hop_bang,
  type BangNhanVien,
  type CauHinhBangViec,
  type OBang,
  type RuiRoCuaKhach,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { invalid, khoaGhi, outOfScope } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { diemBangViec, khachHang, ruiRoNo } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  diemThang,
  nguoiCoKhach,
  nhanVienCongTy,
  thanhVien,
  type DiemDayDu,
  type NguoiTrongCay,
  type ThangDaNap,
} from './du-lieu-thang.js';
import { DuyetViecService } from './duyet-viec.service.js';

const KY = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const BoardQuery = z.object({ ky: KY.optional(), nhan_vien_id: z.uuid().optional() });
export const KyQuery = z.object({ ky: KY.optional() });
export const CloseMonthBody = z.strictObject({ ky: KY });

const kyHienTai = () => ngay_viet_nam().slice(0, 7);

type Chot = typeof diemBangViec.$inferSelect;

/** Điểm trả về: bản đã chốt nếu có, không thì điểm tạm tính. */
function raDiem(d: DiemDayDu, chot: Chot | undefined) {
  if (chot) {
    const ct = (chot.chiTiet ?? {}) as Partial<DiemDayDu>;
    return {
      diem: Number(chot.diem),
      xep_loai: chot.xepLoai,
      tam_tinh: false,
      chot_luc: chot.chotLuc.toISOString(),
      nhom: ct.co_ban?.nhom ?? [],
      chat_luong: ct.co_ban?.chat_luong ?? null,
      w_cl_thuc: ct.co_ban?.w_cl_thuc ?? null,
      quan_ly: ct.kpi?.quan_ly ?? null,
      diem_duyet: ct.diem_duyet ?? null,
      so_thanh_vien: ct.thanh_vien?.length ?? 0,
    };
  }
  return {
    diem: d.kpi.diem,
    xep_loai: d.kpi.xep_loai,
    tam_tinh: true,
    chot_luc: null,
    nhom: d.co_ban.nhom,
    chat_luong: d.co_ban.chat_luong,
    w_cl_thuc: d.co_ban.w_cl_thuc,
    quan_ly: d.kpi.quan_ly,
    diem_duyet: d.diem_duyet,
    so_thanh_vien: d.thanh_vien.length,
  };
}

const quaHan = (b: BangNhanVien) =>
  b.hang.reduce(
    (n, h) => n + Object.values(h.o).filter((o) => o.st === 'over' || o.st === 'over7').length,
    0,
  );

@Injectable()
export class BangViecService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly duyet: DuyetViecService,
  ) {}

  /** `bv_canSee_`: chính mình; người khác cần `BV_XEMNHOM` và nằm trong phạm vi người dùng. */
  private async kiemXem(actor: UserActor, nv: string) {
    chiNhanVien(actor);
    if (nv === actor.id) return;
    if (
      !can(actor, 'BV_XEMNHOM') ||
      !(await this.scope.userIdsInScope(actor, this.db)).includes(nv)
    ) {
      throw outOfScope('Bạn không có quyền xem bảng việc của nhân viên này.');
    }
  }

  private async chotCua(tx: DbOrTx, ky: string, ids: readonly string[]) {
    const ds = ids.length
      ? await tx
          .select()
          .from(diemBangViec)
          .where(and(eq(diemBangViec.ky, ky), inArray(diemBangViec.nguoiDungId, [...ids])))
      : [];
    return new Map(ds.map((r) => [r.nguoiDungId, r]));
  }

  /** Tên và mã khách cho các id ngoài phần đã nạp (việc của nhân viên ở khách người khác phụ trách). */
  private async tenKhach(tx: DbOrTx, thang: ThangDaNap, ids: readonly (string | null)[]) {
    const thieu = [...new Set(ids.filter((x): x is string => !!x && !thang.khach.has(x)))];
    const them = thieu.length
      ? await tx
          .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, thieu))
      : [];
    const m = new Map([...thang.khach.values()].map((k) => [k.id, { code: k.code, ten: k.ten }]));
    for (const k of them) m.set(k.id, { code: k.code, ten: k.ten ?? '' });
    return (id: string | null) => (id ? (m.get(id) ?? null) : null);
  }

  /** Ô ra API: thêm id việc; số tiền ô phí chỉ cho người có `CN_XEM`. */
  private raO(actor: UserActor, thang: ThangDaNap) {
    const xemTien = can(actor, 'CN_XEM');
    return (o: OBang) => {
      const { con_lai, ...con } = o as OBang & { con_lai?: number };
      return {
        ...con,
        ...(xemTien && con_lai !== undefined ? { con_lai } : {}),
        viec_id: o.ma_viec ? (thang.viec_id.get(o.ma_viec) ?? null) : null,
      };
    };
  }

  private dauBang(cfg: CauHinhBangViec) {
    const cot = cfg.cot.filter((c) => c.bat);
    return {
      cot,
      nhom: cfg.nhom.filter((g) => g.bat).map((g) => ({ id: g.id, ten: g.ten })),
      cot_ra: cot.map((c) => ({
        id: c.id,
        ten: c.ten,
        nhom: c.nhom,
        loai: c.loai,
        duyet: c.duyet,
      })),
    };
  }

  /** Hồ sơ rủi ro nợ đang mở của các khách. */
  private async ruiRo(tx: DbOrTx, khIds: readonly string[]) {
    const ds = khIds.length
      ? await tx
          .select({ kh: ruiRoNo.khachHangId, muc: ruiRoNo.muc, tt: ruiRoNo.trangThai })
          .from(ruiRoNo)
          .where(
            and(
              inArray(ruiRoNo.khachHangId, [...khIds]),
              isNull(ruiRoNo.deletedAt),
              ne(ruiRoNo.trangThai, 'da_giai_quyet'),
            ),
          )
      : [];
    return new Map<string, RuiRoCuaKhach>(ds.map((r) => [r.kh, { muc: r.muc, trang_thai: r.tt }]));
  }

  /** `bv_board_`: ma trận khách × cột của một nhân viên, tổng hợp và điểm. */
  async board(actor: UserActor, q: z.infer<typeof BoardQuery>) {
    const ky = q.ky ?? kyHienTai();
    const nv = q.nhan_vien_id ?? actor.id;
    await this.kiemXem(actor, nv);
    const homNay = ngay_viet_nam();
    const { thang, diem, ds } = await diemThang(this.db, { ky, hom_nay: homNay, nv: [nv] });
    const bang = bang_cua_nhan_vien(nv, thang.dl);
    const { cot, nhom, cot_ra } = this.dauBang(thang.cfg);
    const th = tong_hop_bang(bang, cot);
    const raO = this.raO(actor, thang);
    const kh = await this.tenKhach(this.db, thang, [
      ...bang.khac.map((o) => o.ma_kh),
      ...th.can_lam.map((x) => x.ma_kh),
    ]);
    const chot = (await this.chotCua(this.db, ky, [nv])).get(nv);
    const choDuyet = can(actor, 'BV_DUYET') ? (await this.duyet.hangCho(actor)).length : 0;
    return {
      ky,
      nhan_vien_id: nv,
      ten_nhan_vien: ds.get(nv)?.ho_ten ?? null,
      cau_hinh_tu_ky: thang.tu_ky,
      pmkt_mau: thang.cfg.pmkt_mau || null,
      nhom,
      cot: cot_ra,
      hang: bang.hang.map((h) => ({
        khach_hang_id: h.ma_kh,
        ma_khach_hang: kh(h.ma_kh)?.code ?? null,
        ten_khach_hang: h.ten,
        loai: h.loai,
        xong: h.xong,
        tong: h.tong,
        nang_nhat: h.nang_nhat,
        o: Object.fromEntries(Object.entries(h.o).map(([k, o]) => [k, raO(o)])),
      })),
      khac: bang.khac.map(({ ma_kh, cot: c, ...o }) => ({
        ...raO(o),
        cot: c,
        khach_hang_id: ma_kh,
        ten_khach_hang: kh(ma_kh)?.ten ?? null,
      })),
      tong: th.tong,
      tong_cot: th.cot,
      can_lam: th.can_lam.map((x) => ({
        khach_hang_id: x.ma_kh,
        ten_khach_hang: x.ten_kh ?? kh(x.ma_kh)?.ten ?? null,
        cot: x.cot,
        st: x.st,
        ma_viec: x.ma_viec,
        viec_id: x.ma_viec ? (thang.viec_id.get(x.ma_viec) ?? null) : null,
      })),
      diem: raDiem(diem.get(nv)!, chot),
      cho_duyet: choDuyet,
    };
  }

  /** Nhân viên có khách đang hợp tác trong `ids`, sắp theo tên (`bv_meta_.nhanVien`). */
  /**
   * Người của một tháng: có khách đang hợp tác (trong `pham_vi`), cộng người đã chốt điểm tháng đó (trong
   * `pham_vi`), để tháng đã chốt không mất người khi khách đổi người phụ trách sau đó.
   */
  private async nguoiCuaThang(
    tx: DbOrTx,
    ky: string,
    ds: ReadonlyMap<string, NguoiTrongCay>,
    coKhach: ReadonlySet<string>,
    pham_vi: readonly string[],
  ) {
    const trong = new Set(pham_vi);
    const chot = await tx
      .select({ id: diemBangViec.nguoiDungId })
      .from(diemBangViec)
      .where(eq(diemBangViec.ky, ky));
    const them = chot.map((r) => r.id).filter((id) => trong.has(id) && ds.has(id));
    return [...new Set([...this.coKhachTrong(ds, coKhach, pham_vi), ...them])].sort((a, b) =>
      ds.get(a)!.ho_ten.localeCompare(ds.get(b)!.ho_ten),
    );
  }

  private coKhachTrong(
    ds: ReadonlyMap<string, NguoiTrongCay>,
    coKhach: ReadonlySet<string>,
    ids: readonly string[],
  ) {
    return ids
      .filter((id) => coKhach.has(id) && ds.has(id))
      .sort((a, b) => ds.get(a)!.ho_ten.localeCompare(ds.get(b)!.ho_ten));
  }

  /** Dòng tab Nhóm / Toàn công ty của một nhân viên. */
  private dongNhanVien(
    id: string,
    thang: ThangDaNap,
    d: DiemDayDu,
    chot: Chot | undefined,
    ds: ReadonlyMap<string, NguoiTrongCay>,
  ) {
    const bang = bang_cua_nhan_vien(id, thang.dl);
    // Tháng đã chốt: số theo nhóm và điểm cùng lấy từ bản chốt; `so_khach`, `qua_han` là hiện trạng.
    const diem = raDiem(d, chot);
    return {
      bang,
      dong: {
        nhan_vien_id: id,
        ho_ten: ds.get(id)?.ho_ten ?? '',
        so_khach: bang.hang.length,
        nhom: Object.fromEntries(
          diem.nhom.map((g) => [g.id, { xong: g.xong, tong: g.tong, fail: g.fail, diem: g.diem }]),
        ),
        diem: diem.diem,
        xep_loai: diem.xep_loai,
        tam_tinh: diem.tam_tinh,
        qua_han: quaHan(bang),
        la_quan_ly: !!diem.quan_ly,
      },
    };
  }

  private async chuY(
    thang: ThangDaNap,
    cac: { nv: string; bang: BangNhanVien }[],
    cot: CauHinhBangViec['cot'],
  ) {
    const rr = await this.ruiRo(this.db, [...thang.khach.keys()]);
    return khach_can_chu_y(
      cac.map((x) => ({ nv: x.nv, hang: x.bang.hang })),
      cot,
      rr,
    ).map((k) => ({
      khach_hang_id: k.ma_kh,
      ma_khach_hang: thang.khach.get(k.ma_kh)?.code ?? null,
      ten_khach_hang: k.ten,
      nhan_vien_id: k.nv,
      ly_do: k.ly_do,
      qua_han: k.qua_han,
    }));
  }

  /** `bv_team_`: nhân viên trong phạm vi × nhóm việc, khách cần chú ý, việc chờ mình duyệt. */
  async team(actor: UserActor, q: z.infer<typeof KyQuery>) {
    chiNhanVien(actor);
    const ky = q.ky ?? kyHienTai();
    const ds = await nhanVienCongTy(this.db);
    const coKhach = await nguoiCoKhach(this.db);
    const ids = await this.nguoiCuaThang(
      this.db,
      ky,
      ds,
      coKhach,
      await this.scope.userIdsInScope(actor, this.db),
    );
    const { thang, diem } = await diemThang(this.db, { ky, hom_nay: ngay_viet_nam(), nv: ids, ds });
    const chot = await this.chotCua(this.db, ky, ids);
    const cac = ids.map((id) => ({
      nv: id,
      ...this.dongNhanVien(id, thang, diem.get(id)!, chot.get(id), ds),
    }));
    return {
      ky,
      nhom: this.dauBang(thang.cfg).nhom,
      hang: cac.map((x) => x.dong),
      chu_y: await this.chuY(thang, cac, this.dauBang(thang.cfg).cot),
      cho_duyet: can(actor, 'BV_DUYET') ? await this.duyet.hangCho(actor) : [],
    };
  }

  /**
   * `bv_company_`: mọi nhân viên có khách đang hợp tác, gom theo nhóm (người có thành viên đứng đầu nhóm,
   * người khác theo quản lý trực tiếp). Quyền `BV_XEMCTY` là xem toàn công ty, không lọc theo phạm vi.
   */
  async company(actor: UserActor, q: z.infer<typeof KyQuery>) {
    chiNhanVien(actor);
    const ky = q.ky ?? kyHienTai();
    const ds = await nhanVienCongTy(this.db);
    const coKhach = await nguoiCoKhach(this.db);
    const ids = await this.nguoiCuaThang(this.db, ky, ds, coKhach, [...ds.keys()]);
    const { thang, diem } = await diemThang(this.db, { ky, hom_nay: ngay_viet_nam(), nv: ids, ds });
    const chot = await this.chotCua(this.db, ky, ids);
    const { nhom, cot } = this.dauBang(thang.cfg);
    const dong = new Map(
      ids.map((id) => [id, this.dongNhanVien(id, thang, diem.get(id)!, chot.get(id), ds)]),
    );
    const gom = nhom_toan_cong_ty(
      ids.map((id) => ({
        id,
        // Tháng đã chốt: nhóm theo thành viên lúc chốt.
        co_thanh_vien:
          (
            (chot.get(id)?.chiTiet as DiemDayDu | undefined)?.thanh_vien ??
            thanhVien(id, ds, coKhach)
          ).length > 0,
        quan_ly_truc_tiep: ds.get(id)?.quan_ly_truc_tiep ?? null,
      })),
    );
    const doi = [...gom.entries()].map(([truong, tv]) => {
      const tong: Record<string, { xong: number; tong: number; fail: number }> = {};
      for (const g of nhom) tong[g.id] = { xong: 0, tong: 0, fail: 0 };
      const thanh_vien = tv.map((id) => dong.get(id)!.dong);
      for (const m of thanh_vien) {
        for (const [g, x] of Object.entries(m.nhom)) {
          if (!tong[g]) continue;
          tong[g].xong += x.xong;
          tong[g].tong += x.tong;
          tong[g].fail += x.fail;
        }
      }
      const tb = thanh_vien.length
        ? Math.round((thanh_vien.reduce((a, m) => a + m.diem, 0) / thanh_vien.length) * 10) / 10
        : null;
      return {
        truong_nhom_id: truong,
        ten: `Nhóm ${ds.get(truong)?.ho_ten ?? ''}`.trim(),
        nhom: tong,
        diem: tb,
        thanh_vien: thanh_vien.sort((a, b) => b.diem - a.diem),
      };
    });
    doi.sort((a, b) => a.ten.localeCompare(b.ten));
    return {
      ky,
      nhom,
      doi,
      chu_y: await this.chuY(
        thang,
        ids.map((id) => ({ nv: id, bang: dong.get(id)!.bang })),
        cot,
      ),
    };
  }

  async reviewQueue(actor: UserActor) {
    chiNhanVien(actor);
    return { rows: await this.duyet.hangCho(actor) };
  }

  /**
   * Chốt điểm một tháng đã qua cho mọi nhân viên có khách trong phạm vi người chốt. Người đã chốt giữ
   * nguyên (chưa có "bỏ chốt"). Điểm chốt kèm chi tiết và `tu_ky` của cấu hình đã dùng.
   */
  async closeMonth(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof CloseMonthBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const { ky } = input;
    if (ky >= kyHienTai()) throw invalid('Chỉ chốt điểm tháng đã qua.');
    await khoaGhi(tx, `diem_bang_viec.${ky}`);
    const ds = await nhanVienCongTy(tx);
    const coKhach = await nguoiCoKhach(tx);
    const ids = this.coKhachTrong(ds, coKhach, await this.scope.userIdsInScope(actor, tx));
    const daCo = await this.chotCua(tx, ky, ids);
    const can = ids.filter((id) => !daCo.has(id));
    if (!can.length) return { ky, da_chot: 0, da_co: daCo.size };
    const { thang, diem } = await diemThang(tx, { ky, hom_nay: ngay_viet_nam(), nv: can, ds });
    // Không đóng băng điểm khi còn việc đang chờ duyệt mà điểm tháng này xét tới: chọn bằng chính
    // `viec_trong_thang` trên dữ liệu vừa nạp (hạn trong tháng và việc tồn), của người được chốt và
    // thành viên tính vào điểm quản lý của họ.
    const nguoi = new Set(can.flatMap((id) => [id, ...diem.get(id)!.thanh_vien]));
    const cho = viec_trong_thang(thang.dl.viec, ky, thang.dl.hom_nay)
      .map((o) => o.viec)
      .filter(
        (v) => v.trang_thai === 'cho_duyet' && !!v.nguoi_thuc_hien && nguoi.has(v.nguoi_thuc_hien),
      )
      .sort((a, b) => a.code.localeCompare(b.code));
    if (cho.length) {
      const ma = cho.map((c) => c.code);
      throw new LoiNghiepVu(
        'con_viec_cho_duyet',
        `Còn ${ma.length} việc của tháng ${ky} đang chờ duyệt (${ma.slice(0, 10).join(', ')}${ma.length > 10 ? ', …' : ''}). Xác nhận hoặc trả lại trước khi chốt điểm.`,
      );
    }
    const rows = await tx
      .insert(diemBangViec)
      .values(
        can.map((id) => {
          const d = diem.get(id)!;
          return {
            ky,
            nguoiDungId: id,
            diem: String(d.kpi.diem),
            xepLoai: d.kpi.xep_loai,
            chiTiet: d,
            cauHinhTuKy: thang.tu_ky,
            chotBoi: actor.id,
          };
        }),
      )
      .onConflictDoNothing()
      .returning({ id: diemBangViec.id });
    await this.audit.record(
      {
        actor,
        action: 'diem_bang_viec.chot',
        entity: 'ops.diem_bang_viec',
        entityId: null,
        after: { ky, so_nguoi: rows.length },
        ctx,
      },
      tx,
    );
    return { ky, da_chot: rows.length, da_co: daCo.size };
  }
}
