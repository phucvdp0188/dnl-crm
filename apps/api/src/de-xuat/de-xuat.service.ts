/** Gửi và duyệt đề xuất (`Workflow.js:dx_save_`, `dx_act_`, `dx_finish_`). */
import {
  can_chi_tien,
  can_chon_tam_ung,
  chuan_bieu_mau,
  con_du_tam_ung,
  duoc_rut,
  dung_cap_duyet,
  kiem_chi_ho,
  luc_ghi_no,
  nguoi_dang_cho,
  tieu_de_de_xuat,
  xu_ly_duyet,
  type DangDuyet,
  type NguoiDanhBa,
  type ThaoTacDuyet,
  type TrangThaiDeXuat,
  type VaiTamUng,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { invalid, KH_COLS, notFound, text } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { deXuat, khachHang, loaiDeXuat, users } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import {
  danhBa,
  ghiDeXuat,
  ghiNoChiHo,
  ghiTraoDoi,
  huyNoChiHo,
  khoaDeXuat,
  linkDeXuat,
  tienVn,
  type DeXuat,
} from './de-xuat-chung.js';
import { DeXuatViewService, quyetToanCua } from './de-xuat-view.service.js';
import type { Loai } from './loai-de-xuat.service.js';

const DU_LIEU = z.record(z.string().max(40), z.union([z.string().max(5000), z.number(), z.null()]));
const link = z.union([
  z.url({ protocol: /^https?$/ }).max(1000),
  z.string().regex(/^tep:[0-9a-f-]{36}$/),
  z.literal(''),
  z.null(),
]);

const CHUNG = {
  tieu_de: text(200),
  /** Trường `kh`, `user` nhận id. */
  du_lieu: DU_LIEU,
  tam_ung_id: z.uuid().nullable().optional(),
  file_dinh_kem: link.optional(),
  ghi_chu: text(1000),
};
export const RequestBody = z.strictObject({ loai_id: z.uuid(), ...CHUNG });
export const RequestPatch = z.strictObject({ ...CHUNG, du_lieu: DU_LIEU.optional() });

export const ActionBody = z.strictObject({ ghi_chu: z.string().trim().max(1000).optional() });
export const ForwardBody = z.strictObject({
  den: z.uuid(),
  ghi_chu: z.string().trim().max(1000).optional(),
});

const dangDuyet = (d: DeXuat): DangDuyet => ({
  trang_thai: d.trangThai as TrangThaiDeXuat,
  che_do: d.cheDo as DangDuyet['che_do'],
  nguoi_tao: d.nguoiTao ?? '',
  buoc: d.buoc,
});

interface DauVao {
  tieu_de?: string | null;
  du_lieu: Record<string, unknown>;
  tam_ung_id?: string | null;
  file_dinh_kem?: string | null;
  ghi_chu?: string | null;
}

@Injectable()
export class DeXuatService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly view: DeXuatViewService,
  ) {}

  /** `dx_clean_`, `dx_save_`: kiểm biểu mẫu, khách, nhân viên, tạm ứng; trả các cột sẽ ghi. */
  private async chuanBi(
    tx: DbOrTx,
    actor: UserActor,
    loai: Loai,
    input: DauVao,
    hienTai: DeXuat | null,
  ) {
    const b = chuan_bieu_mau(loai.truong, input.du_lieu);
    kiem_chi_ho(loai.chiHo, b);
    if (loai.canChi && !(Number(b.so_tien) >= 0)) b.so_tien = null;
    let tenKhach: string | null = null;
    for (const id of new Set(b.khach)) {
      const [k] = z.uuid().safeParse(id).success
        ? await tx
            .select({ ten: khachHang.tenDn })
            .from(khachHang)
            .where(and(eq(khachHang.id, id), isNull(khachHang.deletedAt)))
        : [];
      if (!k) throw invalid('Không tìm thấy khách hàng.');
      // Khách đã có trong đề xuất bị trả về thì giữ được dù đã chuyển người phụ trách.
      if (id !== hienTai?.khachHangId) {
        await this.scope.assertCustomer(actor, khachHang, KH_COLS, id, tx);
      }
      if (id === b.ma_kh) tenKhach = k.ten;
    }
    const ba = await danhBa(tx);
    for (const n of b.nhan_vien) {
      if (!ba.some((u) => u.id === n.id && u.hoat_dong)) {
        throw invalid(`"${n.truong}": nhân viên không hợp lệ.`);
      }
    }

    const vai = loai.vaiTamUng as VaiTamUng;
    let tamUngId: string | null = null;
    if (can_chon_tam_ung(vai, b.du_lieu)) {
      tamUngId = input.tam_ung_id ?? hienTai?.tamUngId ?? null;
      if (!tamUngId) throw invalid('Chọn phiếu tạm ứng để trừ.');
      const [tu] = await tx
        .select()
        .from(deXuat)
        .where(and(eq(deXuat.id, tamUngId), isNull(deXuat.deletedAt)));
      if (
        !tu ||
        tu.nguoiTao !== actor.id ||
        tu.vaiTamUng !== 'tam_ung' ||
        tu.trangThai !== 'da_chi'
      ) {
        throw invalid('Phiếu tạm ứng phải là của bạn và đã được chi.');
      }
      const qt = await quyetToanCua(tx, [tu.id]);
      if (!(con_du_tam_ung(Number(tu.soTien ?? 0), qt(tu.id)) > 0)) {
        throw new ProblemError(409, 'tam_ung_het', 'Phiếu tạm ứng này đã được quyết toán hết.');
      }
    }

    const [toi] = await tx.select({ ten: users.hoTen }).from(users).where(eq(users.id, actor.id));
    const file =
      input.file_dinh_kem === undefined
        ? (hienTai?.fileDinhKem ?? null)
        : input.file_dinh_kem || null;
    await kiemThamChieuTep(tx, 'de_xuat', hienTai?.id ?? null, [file]);
    const buoc = dung_cap_duyet(loai.luongDuyet, actor.id, ba);
    const nguoiDuyet = nguoi_dang_cho('cho_duyet', loai.cheDo as DangDuyet['che_do'], buoc);
    return {
      ba,
      cot: {
        tenLoai: loai.tenLoai,
        tieuDe:
          input.tieu_de ||
          tieu_de_de_xuat({
            ten_loai: loai.tenLoai,
            so_tien: b.so_tien,
            ten_khach: tenKhach,
            tu_ngay: b.tu_ngay,
            den_ngay: b.den_ngay,
            ho_ten: toi!.ten,
          }),
        ngayGui: new Date(),
        duLieu: b.du_lieu,
        soTien: b.so_tien === null ? null : String(Math.round(b.so_tien)),
        khachHangId: b.ma_kh,
        tuNgay: b.tu_ngay,
        denNgay: b.den_ngay,
        cheDo: loai.cheDo,
        chiHo: loai.chiHo,
        canChi: loai.canChi,
        vaiTamUng: loai.vaiTamUng,
        buoc,
        nguoiDuyet,
        trangThai: 'cho_duyet',
        ngayXong: null,
        tamUngId,
        fileDinhKem: file,
        ghiChu: input.ghi_chu === undefined ? (hienTai?.ghiChu ?? null) : input.ghi_chu,
      },
    };
  }

  /** Sau khi gửi: báo người duyệt; không còn cấp nào thì duyệt ngay. */
  private async sauKhiGui(tx: DbOrTx, actor: UserActor, d: DeXuat, ctx: RequestContext) {
    if (!d.nguoiDuyet.length) {
      return this.ketThuc(tx, actor, d, await danhBa(tx), ctx);
    }
    await guiThongBao(tx, {
      den: d.nguoiDuyet,
      nguoiGui: actor.id,
      loai: 'dx',
      tieuDe: `Cần duyệt: ${d.tieuDe}`,
      noiDung: `${d.soTien ? `Số tiền: ${tienVn(Number(d.soTien))} đ. ` : ''}Người đề xuất: ${actor.hoTen}`,
      link: linkDeXuat(d.id),
    });
    return d;
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof RequestBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const [loai] = await tx
      .select()
      .from(loaiDeXuat)
      .where(and(eq(loaiDeXuat.id, input.loai_id), isNull(loaiDeXuat.deletedAt)));
    if (!loai) throw invalid('Không tìm thấy loại đề xuất.');
    if (!loai.kichHoat) throw invalid('Loại đề xuất này đã ngừng sử dụng.');
    const { cot } = await this.chuanBi(tx, actor, loai, input, null);
    const [row] = await tx
      .insert(deXuat)
      .values({
        ...cot,
        loaiId: loai.id,
        code: await nextCode(tx, 'ops.de_xuat'),
        nguoiTao: actor.id,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'de_xuat.tao', entity: 'ops.de_xuat', entityId: row!.id, after: row, ctx },
      tx,
    );
    return this.view.chiTiet(tx, actor, await this.sauKhiGui(tx, actor, row!, ctx));
  }

  /** Người đề xuất bổ sung rồi gửi lại: duyệt lại từ đầu. */
  async update(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof RequestPatch>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const cur = await khoaDeXuat(tx, this.scope, actor, id, version);
    if (cur.nguoiTao !== actor.id || cur.trangThai !== 'can_bo_sung') {
      throw new ProblemError(
        409,
        'khong_sua_duoc',
        'Chỉ người đề xuất được sửa khi đề xuất đang ở trạng thái "Cần bổ sung".',
      );
    }
    const [loai] = await tx.select().from(loaiDeXuat).where(eq(loaiDeXuat.id, cur.loaiId));
    const { cot } = await this.chuanBi(
      tx,
      actor,
      loai!,
      {
        ...input,
        // Không gửi tiêu đề thì dựng lại theo dữ liệu mới.
        du_lieu: input.du_lieu ?? cur.duLieu,
      },
      cur,
    );
    const sau = await ghiDeXuat(tx, this.audit, actor, cur, cot, 'de_xuat.gui_lai', ctx);
    await ghiTraoDoi(tx, id, actor.id, 'Đã bổ sung và gửi lại đề xuất.');
    return this.view.chiTiet(tx, actor, await this.sauKhiGui(tx, actor, sau, ctx));
  }

  /** `dx_finish_`: đủ cấp duyệt. */
  private async ketThuc(
    tx: DbOrTx,
    actor: UserActor,
    cur: DeXuat,
    ba: readonly NguoiDanhBa[],
    ctx: RequestContext,
  ): Promise<DeXuat> {
    const no =
      luc_ghi_no(cur.canChi) === 'duyet' ? await ghiNoChiHo(tx, this.audit, actor, cur, ctx) : null;
    const d = await ghiDeXuat(
      tx,
      this.audit,
      actor,
      cur,
      { trangThai: 'da_duyet', nguoiDuyet: [], ngayXong: new Date(), congNoId: no?.id ?? null },
      'de_xuat.du_cap',
      ctx,
    );
    const msg = no ? ` Đã ghi công nợ ${no.code} cho khách ${tienVn(no.soTien)} đ.` : '';
    await ghiTraoDoi(tx, d.id, null, `Đề xuất đã được duyệt đủ các cấp.${msg}`);
    await guiThongBao(tx, {
      den: [d.nguoiTao],
      // Người duyệt cấp cuối có thể chính là người đề xuất (tự duyệt khi không còn ai): vẫn báo.
      nguoiGui: null,
      loai: 'dx',
      tieuDe: `Đã duyệt: ${d.tieuDe}`,
      noiDung: msg.trim() || 'Đề xuất của bạn đã được duyệt.',
      link: linkDeXuat(d.id),
    });
    const soTien = d.soTien === null ? null : Number(d.soTien);
    if (can_chi_tien({ can_chi: d.canChi, so_tien: soTien, trang_thai: 'da_duyet' })) {
      await guiThongBao(tx, {
        den: ba
          .filter((u) => u.hoat_dong && u.vai_tro !== 'AD' && u.quyen.has('DX_CHI'))
          .map((u) => u.id),
        nguoiGui: actor.id,
        loai: 'dx',
        tieuDe: `Cần chi tiền: ${d.tieuDe}`,
        noiDung: `${tienVn(soTien!)} đ – đã duyệt đủ cấp`,
        link: linkDeXuat(d.id),
      });
    }
    return d;
  }

  /** Duyệt, từ chối, trả về, chuyển tiếp (`dx_act_`). */
  async act(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    thaoTac: ThaoTacDuyet,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const cur = await khoaDeXuat(tx, this.scope, actor, id, version);
    const ba = await danhBa(tx);
    const kq = xu_ly_duyet(dangDuyet(cur), actor.id, thaoTac, new Date().toISOString(), ba);
    const gc = (thaoTac.ghi_chu ?? '').trim();
    const link = linkDeXuat(id);
    const bao = (den: readonly (string | null)[], tieuDe: string, noiDung: string) =>
      guiThongBao(tx, { den, nguoiGui: actor.id, loai: 'dx', tieuDe, noiDung, link });
    let d = await ghiDeXuat(
      tx,
      this.audit,
      actor,
      cur,
      {
        buoc: kq.buoc,
        nguoiDuyet: kq.nguoi_duyet,
        trangThai: kq.trang_thai === 'da_duyet' ? cur.trangThai : kq.trang_thai,
        ...(kq.trang_thai === 'tu_choi' && { ngayXong: new Date() }),
      },
      `de_xuat.${thaoTac.act}`,
      ctx,
    );

    if (thaoTac.act === 'chuyen') {
      const [to] = await tx
        .select({ ten: users.hoTen })
        .from(users)
        .where(eq(users.id, thaoTac.den));
      await ghiTraoDoi(
        tx,
        id,
        actor.id,
        `Chuyển tiếp cấp "${kq.cap}" cho ${to!.ten}.${gc ? ` ${gc}` : ''}`,
      );
      await bao([thaoTac.den], `${actor.hoTen} chuyển đề xuất cho bạn duyệt: ${d.tieuDe}`, gc);
      await bao([d.nguoiTao], `Đề xuất được chuyển tiếp cho ${to!.ten}`, d.tieuDe);
    } else if (thaoTac.act !== 'duyet') {
      const tuChoi = thaoTac.act === 'tu_choi';
      await ghiTraoDoi(tx, id, actor.id, `${tuChoi ? 'Từ chối' : 'Yêu cầu bổ sung'}: ${gc}`);
      await bao(
        [d.nguoiTao],
        `${tuChoi ? 'Bị từ chối' : 'Cần bổ sung'}: ${d.tieuDe}`,
        `${actor.hoTen}: ${gc}`,
      );
    } else {
      await ghiTraoDoi(tx, id, actor.id, `Duyệt cấp "${kq.cap}".${gc ? ` ${gc}` : ''}`);
      if (kq.trang_thai === 'da_duyet') {
        d = await this.ketThuc(tx, actor, d, ba, ctx);
      } else {
        await bao(
          kq.nguoi_duyet.filter((u) => !cur.nguoiDuyet.includes(u)),
          `Cần duyệt: ${d.tieuDe}`,
          `Đã qua cấp "${kq.cap}" (${actor.hoTen})`,
        );
        await bao([d.nguoiTao], `${actor.hoTen} đã duyệt cấp "${kq.cap}"`, d.tieuDe);
      }
    }
    return this.view.chiTiet(tx, actor, d);
  }

  /**
   * Hủy: người đề xuất rút khi chưa cấp nào duyệt; người có `DX_CHI` hủy đề xuất đã duyệt chưa chi
   * (bắt buộc lý do, bỏ luôn khoản nợ chi hộ chưa thu).
   */
  async cancel(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ActionBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const cur = await khoaDeXuat(tx, this.scope, actor, id, version);
    const gc = input.ghi_chu ?? '';
    const rut = duoc_rut(dangDuyet(cur), actor.id);
    const soTien = cur.soTien === null ? null : Number(cur.soTien);
    const coTien =
      !!cur.congNoId ||
      can_chi_tien({
        can_chi: cur.canChi,
        so_tien: soTien,
        trang_thai: cur.trangThai as TrangThaiDeXuat,
      });
    const keToan = !rut && can(actor, 'DX_CHI') && cur.trangThai === 'da_duyet' && coTien;
    if (!rut && !keToan) {
      throw new ProblemError(
        409,
        'khong_huy_duoc',
        'Đề xuất đã được duyệt một phần hoặc đã kết thúc, không hủy được. Trao đổi với người duyệt.',
      );
    }
    if (keToan && !gc) throw invalid('Ghi lý do hủy.');
    if (cur.congNoId) await huyNoChiHo(tx, this.audit, actor, cur.congNoId, ctx);
    const d = await ghiDeXuat(
      tx,
      this.audit,
      actor,
      cur,
      { trangThai: 'da_huy', nguoiDuyet: [], ngayXong: new Date(), congNoId: null },
      'de_xuat.huy',
      ctx,
      { ly_do: gc },
    );
    await ghiTraoDoi(tx, id, actor.id, `Đã hủy đề xuất.${gc ? ` ${gc}` : ''}`);
    await guiThongBao(tx, {
      den: rut ? cur.nguoiDuyet : [cur.nguoiTao],
      nguoiGui: actor.id,
      loai: 'dx',
      tieuDe: `Đã hủy: ${d.tieuDe}`,
      noiDung: gc,
      link: linkDeXuat(id),
    });
    return this.view.chiTiet(tx, actor, d);
  }

  /** Người nhận chuyển tiếp chọn được: nhân viên đang làm, không phải mình hay người đề xuất. */
  async forwardTargets(actor: UserActor, id: string) {
    const d = await this.view.get(actor, id);
    if (!d.quyen.duyet) throw notFound();
    const ids = (await danhBa(this.db))
      .filter(
        (u) =>
          u.hoat_dong && u.id !== actor.id && u.id !== d.nguoi_tao && !d.nguoi_duyet.includes(u.id),
      )
      .map((u) => u.id);
    const rows = ids.length
      ? await this.db
          .select({ id: users.id, ho_ten: users.hoTen })
          .from(users)
          .where(inArray(users.id, ids))
          .orderBy(users.hoTen, users.id)
      : [];
    return { rows };
  }
}
