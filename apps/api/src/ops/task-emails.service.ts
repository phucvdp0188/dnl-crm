/**
 * Email khách theo công việc trong app (`MailKH.js:mk_status_`, `mk_send_`, `mk_bulkList_`, `mk_bulkSend_`,
 * `mk_cfg_`, `mk_cfgSave_`). Việc ngoài phạm vi của người gọi: 404. Nhật ký thay đổi không chứa địa chỉ hay
 * nội dung thư; hai thứ đó chỉ nằm ở `ops.cong_viec_email_kh` và `sys.tin_di`.
 */
import {
  BIEN_MAU_EMAIL,
  ngay_viet_nam,
  quy_tac_gui_email,
  quyet_dinh_gui_email,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNotNull, isNull, notInArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, notFound, tenNguoiDung } from '../common/chung.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congViec, congViecEmailKh, khachHang, mauCongViec } from '../db/schema/index.js';
import type { EmailSender } from '../tich-hop/email/email-sender.js';
import { taoCongGui } from '../tich-hop/email/smtp-email-sender.js';
import { conLaiDeXep, khoaHanMuc } from '../tich-hop/hang-doi/han-muc.js';
import {
  CHE_DO_EMAIL,
  docCaiDatEmailCV,
  dungBanNhap,
  lichSuThang,
  ma_che_do,
  maMau,
  mauCuaViec,
  nguoiNhanMacDinh,
  TOI_DA_NGUOI_NHAN,
  xepEmailCongViec,
  type CongViecRow,
  type KieuGui,
  type MauViecRow,
  type NgoCanhGui,
} from './email-cong-viec.js';
import { TasksService } from './tasks.service.js';

/** `mk_bulkSend_`: tối đa 50 việc mỗi lần bấm. */
const TOI_DA_HANG_LOAT = 50;
const DONG = ['hoan_thanh', 'huy'];

export const TaskEmailSendBody = z.strictObject({
  /** Bỏ trống thì gửi tới địa chỉ mặc định của khách. */
  den: z.string().trim().max(500).optional(),
  tieu_de: z.string().trim().min(1, 'Tiêu đề email không được trống.').max(250),
  noi_dung: z.string().trim().min(1, 'Nội dung email không được trống.').max(8000),
  /** Bắt buộc từ lần 2 trong tháng và khi Quản lý gửi vượt giới hạn. */
  xac_nhan: z.boolean().default(false),
});
export const TaskEmailBulkQuery = z.object({
  mau_id: z.uuid(),
  ky: z.string().trim().max(20).optional(),
});
export const TaskEmailBulkBody = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(TOI_DA_HANG_LOAT),
  xac_nhan: z.boolean().default(false),
});
export const TaskEmailSettingsBody = z.strictObject({
  tu_dong: z.boolean().optional(),
  toi_da_thang: z.number().int().min(1).max(31).optional(),
  cach_ngay: z.number().int().min(0).max(31).optional(),
  tu_dong_moi_ngay: z.number().int().min(1).max(1000).optional(),
  giu_lai: z.number().int().min(0).max(10_000).optional(),
});

const TEN_CAI_DAT = {
  tu_dong: 'EmailCV_TuDong',
  toi_da_thang: 'EmailCV_ToiDaThang',
  cach_ngay: 'EmailCV_CachNgay',
  tu_dong_moi_ngay: 'EmailCV_TuDongMoiNgay',
  giu_lai: 'EmailCV_GiuLai',
} as const;

const loi409 = (ma: string, thong_bao: string) => new ProblemError(409, ma, thong_bao);
const CHUA_BAT = () => loi409('email_chua_bat', 'Hệ thống chưa bật gửi email.');
const HET_HAN_MUC = 'Đã hết hạn mức email hôm nay.';

type ViecCoKhach = CongViecRow & { khachHangId: string };

@Injectable()
export class TaskEmailsService {
  private readonly cong: EmailSender | undefined;
  private readonly webUrl: string;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) env: Env,
    private readonly tasks: TasksService,
    private readonly audit: AuditService,
  ) {
    this.cong = taoCongGui(env);
    this.webUrl = env.WEB_BASE_URL;
  }

  private nguCanh(actor: UserActor): NgoCanhGui {
    return { webUrl: this.webUrl, homNay: ngay_viet_nam(), xemNo: actor.mang !== 'phap_ly' };
  }

  private async viec(tx: DbOrTx, actor: UserActor, id: string): Promise<ViecCoKhach> {
    const cv = await this.tasks.find(actor, id, tx);
    if (!cv.khachHangId) {
      throw loi409('cong_viec_khong_co_khach', 'Công việc không gắn khách hàng.');
    }
    return { ...cv, khachHangId: cv.khachHangId };
  }

  /** `mk_rule_`: chỉ Quản lý và Admin được vượt giới hạn tháng. */
  private async quyTac(tx: DbOrTx, actor: UserActor, cv: ViecCoKhach, mau: MauViecRow | null) {
    const thang = ngay_viet_nam().slice(0, 7);
    const mauCode = maMau(cv, mau);
    const lichSu = await lichSuThang(tx, cv, mauCode, thang);
    const duocVuot = actor.roleCode === 'QL' || actor.roleCode === 'AD';
    const qt = quy_tac_gui_email(lichSu, new Date(), duocVuot, await docCaiDatEmailCV(tx));
    return { thang, mauCode, qt, lichSu };
  }

  /** `mk_status_`: trạng thái và bản nháp lần gửi tiếp theo. */
  async trangThai(actor: UserActor, id: string) {
    const cv = await this.viec(this.db, actor, id);
    const mau = await mauCuaViec(this.db, cv);
    const { thang, mauCode, qt } = await this.quyTac(this.db, actor, cv, mau);
    const nhap = await dungBanNhap(this.db, cv, mau, qt.lan_tiep, this.nguCanh(actor));
    const den = (await nguoiNhanMacDinh(this.db, [cv.khachHangId])).get(cv.khachHangId) ?? '';
    const lichSu = await this.db
      .select()
      .from(congViecEmailKh)
      .where(
        and(
          eq(congViecEmailKh.khachHangId, cv.khachHangId),
          isNull(congViecEmailKh.deletedAt),
          or(
            eq(congViecEmailKh.congViecId, cv.id),
            mauCode
              ? and(eq(congViecEmailKh.mauCongViecCode, mauCode), eq(congViecEmailKh.thang, thang))
              : undefined,
          ),
        ),
      )
      .orderBy(desc(congViecEmailKh.luc), desc(congViecEmailKh.code))
      .limit(20);
    const ten = await tenNguoiDung(
      this.db,
      lichSu.map((r) => r.nguoiGui),
    );
    return {
      cong_viec_id: cv.id,
      khach_hang_id: cv.khachHangId,
      ten_khach: nhap.ten_khach,
      che_do: ma_che_do(mau?.emailKhCheDo ?? null),
      co_mau: !!mau?.emailKhNoiDung?.trim(),
      ngay_tu_gui: mau?.emailKhNgayGui ?? null,
      den,
      tieu_de: nhap.tieu_de,
      noi_dung: nhap.noi_dung,
      thieu_so_no: nhap.thieu_so_no,
      thang,
      da_gui: qt.da_gui,
      lan_tiep: qt.lan_tiep,
      toi_da: qt.toi_da,
      chan: qt.chan,
      vuot: qt.vuot,
      gan_day: qt.gan_day,
      canh_bao: qt.canh_bao,
      bat_gui: !!this.cong,
      han_muc_con_lai: this.cong ? await conLaiDeXep(this.db, this.cong.gioiHanNgay) : null,
      lich_su: lichSu.map((r) => ({
        id: r.id,
        luc: r.luc?.toISOString() ?? null,
        lan_gui: r.lanGui,
        thang: r.thang,
        kieu: r.kieu,
        nguoi_gui: ten(r.nguoiGui),
        gui_toi: r.guiToi,
        tieu_de: r.tieuDe,
        ket_qua: r.ketQua,
      })),
    };
  }

  private nhatKy(
    tx: DbOrTx,
    actor: UserActor,
    cvId: string,
    lan: number,
    kieu: KieuGui,
    ctx: RequestContext,
  ) {
    return this.audit.record(
      {
        actor,
        action: 'cong_viec.email_khach',
        entity: 'ops.cong_viec',
        entityId: cvId,
        after: { lan, kieu },
        ctx,
      },
      tx,
    );
  }

  /** `mk_send_`: gửi tay. */
  async gui(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof TaskEmailSendBody>,
    ctx: RequestContext,
  ) {
    const cong = this.cong;
    if (!cong) throw CHUA_BAT();
    await khoaHanMuc(tx);
    const cv = await this.viec(tx, actor, id);
    const mau = await mauCuaViec(tx, cv);
    const { thang, mauCode, qt } = await this.quyTac(tx, actor, cv, mau);
    const quyet = quyet_dinh_gui_email(qt, 'thu_cong', input.xac_nhan);
    if (quyet === 'chan') throw loi409('vuot_gioi_han', qt.canh_bao);
    if (quyet === 'can_xac_nhan') {
      throw loi409('can_xac_nhan', `Lần gửi thứ ${qt.lan_tiep} trong tháng. ${qt.canh_bao}`);
    }
    const den =
      input.den || (await nguoiNhanMacDinh(tx, [cv.khachHangId])).get(cv.khachHangId) || '';
    if (!den) throw invalid('Khách chưa có email, cập nhật email trong hồ sơ khách.');
    if (den.split(/[,;]/).filter((x) => x.trim()).length > TOI_DA_NGUOI_NHAN) {
      throw invalid(`Tối đa ${TOI_DA_NGUOI_NHAN} người nhận.`);
    }
    const nhap = await dungBanNhap(tx, cv, mau, qt.lan_tiep, this.nguCanh(actor));
    // Mẫu cần số nợ mà không có: bản nháp còn chỗ trống, không cho gửi nguyên như vậy.
    if (nhap.thieu_so_no && input.noi_dung === nhap.noi_dung) {
      throw loi409(
        'thieu_so_no',
        'Không có khoản nợ để điền vào thư. Gắn khoản nợ hoặc sửa nội dung trước khi gửi.',
      );
    }
    const r = await xepEmailCongViec(tx, cong, {
      cv,
      mauCode,
      lan: qt.lan_tiep,
      thang,
      den,
      tieu_de: input.tieu_de,
      noi_dung: input.noi_dung,
      kieu: 'Thủ công',
      nguoi: { id: actor.id, email: actor.email },
      emailNv: nhap.nhan_vien?.email ?? null,
      chua: 0,
    });
    if (r.kq === 'dia_chi_sai') throw invalid('Địa chỉ email người nhận không hợp lệ.');
    if (r.kq === 'het_han_muc') throw loi409('het_han_muc', HET_HAN_MUC);
    await this.nhatKy(tx, actor, cv.id, r.lan, 'Thủ công', ctx);
    return { id: r.id, lan: r.lan, ok: r.kq === 'da_xep', ket_qua: r.ket_qua };
  }

  /**
   * Email của `bs_noNotice_`: chỉ gửi lần đầu trong tháng, không gửi thư còn thiếu số nợ. Trả câu mô tả kết quả
   * thay vì ném lỗi; người gọi giữ `khoaHanMuc` và bọc trong giao dịch con.
   */
  async guiLanDau(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    ctx: RequestContext,
  ): Promise<{ email: string; da_gui: boolean }> {
    const khong = (email: string) => ({ email, da_gui: false });
    if (!this.cong) return khong('Chưa bật gửi email.');
    const cv = await this.viec(tx, actor, id);
    const mau = await mauCuaViec(tx, cv);
    if (!mau?.emailKhNoiDung?.trim()) return khong('Mẫu việc chưa có nội dung email.');
    const den = (await nguoiNhanMacDinh(tx, [cv.khachHangId])).get(cv.khachHangId) ?? '';
    if (!den) return khong('Khách chưa có email.');
    const { qt } = await this.quyTac(tx, actor, cv, mau);
    if (qt.da_gui) return khong(`Tháng này đã gửi ${qt.da_gui} lần – mở việc để gửi nhắc.`);
    const nhap = await dungBanNhap(tx, cv, mau, qt.lan_tiep, this.nguCanh(actor));
    if (nhap.thieu_so_no) return khong('Không có khoản nợ để điền vào thư.');
    const r = await this.gui(
      tx,
      actor,
      id,
      { den, tieu_de: nhap.tieu_de, noi_dung: nhap.noi_dung, xac_nhan: false },
      ctx,
    );
    return r.ok
      ? { email: `Đã xếp gửi tới ${den}`, da_gui: true }
      : khong(r.ket_qua ?? 'Chưa gửi.');
  }

  /** `mk_bulkList_`: việc còn mở của một mẫu, kèm số lần đã gửi trong tháng. */
  async danhSach(actor: UserActor, q: z.infer<typeof TaskEmailBulkQuery>) {
    chiNhanVien(actor);
    const [mau] = await this.db
      .select()
      .from(mauCongViec)
      .where(and(eq(mauCongViec.id, q.mau_id), isNull(mauCongViec.deletedAt)));
    if (!mau) throw notFound('Không tìm thấy mẫu việc.');
    const thang = ngay_viet_nam().slice(0, 7);
    const viec = await this.db
      .select()
      .from(congViec)
      .where(
        and(
          this.tasks.trongPhamVi(actor),
          or(
            eq(congViec.mauCongViecId, mau.id),
            and(isNull(congViec.mauCongViecId), eq(congViec.mauCongViecCode, mau.code)),
          ),
          isNotNull(congViec.khachHangId),
          or(isNull(congViec.trangThai), notInArray(congViec.trangThai, ['hoan_thanh', 'huy'])),
        ),
      );
    const cac_ky = [...new Set(viec.map((v) => v.ky).filter((k): k is string => !!k))]
      .sort()
      .reverse();
    const ky = q.ky ?? cac_ky[0] ?? '';
    const chon = viec.filter((v) => !ky || v.ky === ky);
    const khachIds = [...new Set(chon.map((v) => v.khachHangId!))];
    const den = await nguoiNhanMacDinh(this.db, khachIds);
    const khs = khachIds.length
      ? await this.db
          .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, khachIds))
      : [];
    const daGui = khachIds.length
      ? await this.db
          .select()
          .from(congViecEmailKh)
          .where(
            and(
              inArray(congViecEmailKh.khachHangId, khachIds),
              eq(congViecEmailKh.mauCongViecCode, mau.code),
              eq(congViecEmailKh.thang, thang),
              isNull(congViecEmailKh.deletedAt),
            ),
          )
          .orderBy(asc(congViecEmailKh.luc))
      : [];
    const ten = await tenNguoiDung(
      this.db,
      chon.map((v) => v.nguoiThucHien),
    );
    const rows = chon.map((v) => {
      const kh = khs.find((k) => k.id === v.khachHangId);
      const lan = daGui.filter(
        (l) => l.khachHangId === v.khachHangId && !(l.ketQua ?? '').startsWith('Lỗi'),
      );
      return {
        cong_viec_id: v.id,
        code: v.code,
        khach_hang_id: v.khachHangId!,
        ten_khach: kh?.ten ?? kh?.code ?? '',
        email: den.get(v.khachHangId!) ?? '',
        ky: v.ky,
        han_xu_ly: v.hanXuLy,
        trang_thai: v.trangThai,
        nguoi_thuc_hien: ten(v.nguoiThucHien),
        da_gui: lan.length,
        lan_cuoi: lan.at(-1)?.luc?.toISOString() ?? null,
      };
    });
    rows.sort(
      (a, b) =>
        a.da_gui - b.da_gui ||
        a.ten_khach.localeCompare(b.ten_khach, 'vi') ||
        a.code.localeCompare(b.code),
    );
    const mauCoEmail = await this.db
      .select({ id: mauCongViec.id, ten_viec: mauCongViec.tenViec })
      .from(mauCongViec)
      .where(
        and(
          isNull(mauCongViec.deletedAt),
          eq(mauCongViec.kichHoat, true),
          isNotNull(mauCongViec.emailKhNoiDung),
          inArray(mauCongViec.emailKhCheDo, [CHE_DO_EMAIL.nhan_vien, CHE_DO_EMAIL.tu_dong]),
        ),
      )
      .orderBy(asc(mauCongViec.code));
    const cd = await docCaiDatEmailCV(this.db);
    return {
      mau: {
        id: mau.id,
        ten_viec: mau.tenViec,
        che_do: ma_che_do(mau.emailKhCheDo),
        co_noi_dung: !!mau.emailKhNoiDung?.trim(),
      },
      ky,
      cac_ky,
      thang,
      toi_da: cd.toi_da_thang,
      bat_gui: !!this.cong,
      han_muc_con_lai: this.cong ? await conLaiDeXep(this.db, this.cong.gioiHanNgay) : null,
      mau_co_email: mauCoEmail,
      rows,
    };
  }

  /** `mk_bulkSend_`: gửi theo nội dung mẫu. Việc không gửi được nêu lý do, không làm hỏng việc khác. */
  async guiHangLoat(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof TaskEmailBulkBody>,
    ctx: RequestContext,
  ) {
    const cong = this.cong;
    if (!cong) throw CHUA_BAT();
    chiNhanVien(actor);
    await khoaHanMuc(tx);
    const boQua: { cong_viec_id: string; ly_do: string }[] = [];
    const loi: { cong_viec_id: string; ly_do: string }[] = [];
    let daXep = 0;
    let het = false;
    for (const id of new Set(input.ids)) {
      const bo = (ly_do: string) => boQua.push({ cong_viec_id: id, ly_do });
      if (het) {
        bo(HET_HAN_MUC);
        continue;
      }
      const [cv] = await tx
        .select()
        .from(congViec)
        .where(and(eq(congViec.id, id), this.tasks.trongPhamVi(actor)));
      if (!cv?.khachHangId) {
        bo('Không tìm thấy công việc gắn khách trong phạm vi.');
        continue;
      }
      if (cv.trangThai && DONG.includes(cv.trangThai)) {
        bo('Công việc đã đóng.');
        continue;
      }
      const viec = { ...cv, khachHangId: cv.khachHangId };
      const mau = await mauCuaViec(tx, viec);
      if (!mau?.emailKhNoiDung?.trim()) {
        bo('Mẫu việc chưa có nội dung email.');
        continue;
      }
      const { thang, mauCode, qt } = await this.quyTac(tx, actor, viec, mau);
      const quyet = quyet_dinh_gui_email(qt, 'thu_cong', input.xac_nhan);
      if (quyet === 'chan') {
        bo(qt.canh_bao);
        continue;
      }
      if (quyet === 'can_xac_nhan') {
        bo(`Tháng này đã gửi ${qt.da_gui} lần.`);
        continue;
      }
      const den = (await nguoiNhanMacDinh(tx, [viec.khachHangId])).get(viec.khachHangId);
      if (!den) {
        bo('Khách chưa có email.');
        continue;
      }
      const nhap = await dungBanNhap(tx, viec, mau, qt.lan_tiep, this.nguCanh(actor));
      if (nhap.thieu_so_no) {
        bo('Không có khoản nợ để điền vào thư.');
        continue;
      }
      const r = await xepEmailCongViec(tx, cong, {
        cv: viec,
        mauCode,
        lan: qt.lan_tiep,
        thang,
        den,
        tieu_de: nhap.tieu_de,
        noi_dung: nhap.noi_dung,
        kieu: 'Hàng loạt',
        nguoi: { id: actor.id, email: actor.email },
        emailNv: nhap.nhan_vien?.email ?? null,
        chua: 0,
      });
      if (r.kq === 'dia_chi_sai') {
        loi.push({ cong_viec_id: id, ly_do: 'Địa chỉ email của khách không hợp lệ.' });
      } else if (r.kq === 'het_han_muc') {
        het = true;
        bo(HET_HAN_MUC);
      } else {
        await this.nhatKy(tx, actor, id, r.lan, 'Hàng loạt', ctx);
        if (r.kq === 'da_xep') daXep++;
        else loi.push({ cong_viec_id: id, ly_do: r.ket_qua });
      }
    }
    return { da_xep: daXep, bo_qua: boQua, loi };
  }

  private async caiDatView(tx: DbOrTx) {
    return {
      ...(await docCaiDatEmailCV(tx)),
      bat_gui: !!this.cong,
      ten_cong_ty: await caiDatChu(tx, 'TenCongTy'),
      bien: BIEN_MAU_EMAIL.map(([ten, nhan]) => ({ ten, nhan })),
    };
  }

  caiDat(actor: UserActor) {
    chiNhanVien(actor);
    return this.caiDatView(this.db);
  }

  async suaCaiDat(
    actor: UserActor,
    input: z.infer<typeof TaskEmailSettingsBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      const truoc = await docCaiDatEmailCV(tx);
      for (const [k, v] of Object.entries(input)) {
        if (v === undefined) continue;
        await ghiCaiDat(tx, TEN_CAI_DAT[k as keyof typeof TEN_CAI_DAT], String(v), actor.id);
      }
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.email_cong_viec',
          entity: 'sys.cai_dat',
          before: truoc,
          after: input,
          ctx,
        },
        tx,
      );
      return this.caiDatView(tx);
    });
  }
}
