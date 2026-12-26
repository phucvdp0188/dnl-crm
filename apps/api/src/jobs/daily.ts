/**
 * Việc hằng ngày của pilot, thay các bước tương ứng trong `Setup.js:chayHangNgay`: báo giá hết
 * hiệu lực và trạng thái hợp đồng (`contract_refresh_`), nhắc hẹn cơ hội (`ch_daily_`, trong app
 * thay email). Chạy lại trong ngày không đổi gì thêm.
 * Bước `lap_cong_no` (ADR-007 mục 5, Q11): lập phí tháng trước, transaction và khóa riêng, chỉ chạy khi
 * cài đặt `LapPhiTuDong` bật — mặc định tắt đến khi chuyển hẳn module, để hai hệ không cùng lập phí.
 * Bước `nhac_no` (Q14) và `rui_ro_no` (Q16), lát S7e: mỗi bước một transaction, một khóa, tự bắt lỗi; mặc định tắt
 * (`NhacNo_CauHinh.bat`, `RuiRoNo_CauHinh.bat`). Thư được xếp vào `sys.tin_di`, `TinDiWorker` trong tiến trình API gửi;
 * không có cổng (`EMAIL_CHE_DO=tat`) thì không xếp và không ghi là đã gửi.
 * Bước `tin_di` (S7-M3 lát b): đóng tin kẹt hoặc quá hạn, xóa nội dung tin quá 90 ngày. Luôn chạy.
 * Bước `sinh_viec_dinh_ky` (S7-M2, Q1): thay `task_generate_`, transaction riêng, chỉ chạy khi cài đặt `SinhViecTuDong`
 * bật — mặc định tắt đến khi chuyển hẳn module, để hai hệ không cùng sinh việc.
 * Bước `nhac_bao_cao` (S7-M2 lát e, Q10): thay `bc_reminders_`, chỉ thông báo trong app, transaction riêng, chỉ chạy
 * khi cài đặt `NhacBaoCaoTuDong` bật — mặc định tắt đến khi chuyển hẳn module, để hai hệ không cùng nhắc.
 * Bước `giu_ket_noi_zalo` (S7-M3 lát e, Z50–Z54): xếp tin nhắc khách sắp hết cửa sổ Zalo, hẹn trong khung giờ gửi;
 * chỉ khi Zalo bật, OA đã kết nối và cài đặt `ZaloGiuKetNoi` bật.
 * Bước `nhac_gia_han` (S18): thay `cks_reminders_`, `gh_tasks_`; tạo việc và thông báo trong app (không email), chỉ chạy
 * khi cài đặt `NhacGiaHanTuDong` bật — mặc định tắt đến khi chuyển hẳn module.
 * Bước `nhac_hddt` (K08): thay `hddt_reminders_`; khách còn dưới 50 số hóa đơn điện tử thì tạo việc và thông báo
 * trong app, chỉ khi cài đặt `NhacHddtTuDong` bật — mặc định tắt.
 * Bước `nhac_bao_cao_nv` (K23): thay `bcnv_reminders_`, chỉ thông báo trong app; chỉ khi `NhacBaoCaoNvTuDong`
 * bật — mặc định tắt đến khi công ty dùng menu 25 trên hệ mới.
 * Bước `canh_bao_sao_luu` (K30): script sao lưu báo lỗi hoặc quá 36 giờ thì báo Admin trong app. Chưa từng ghi
 * nhận thì không báo. Cuối job ghi thời điểm chạy và bước lỗi (`JobsHangNgayLanCuoi`).
 * Bước `email_khach_cong_viec` (S7-M3 lát f): thay `mk_daily_`; xếp thư lần 1 trong tháng cho việc của mẫu đặt
 * "Tự động", chỉ khi cài đặt `EmailCV_TuDong` bật — mặc định tắt đến khi chuyển hẳn, để hai hệ không cùng gửi.
 */
import { xoaNoiDungZalo } from '../tich-hop/zalo/giu-noi-dung.js';
import { LoiZalo } from '../tich-hop/zalo/zalo-client.js';
import { xepGiuKetNoi } from '../tich-hop/zalo/giu-ket-noi.js';
import type { ZaloCtx } from '../tich-hop/zalo/zalo-ctx.js';
import { bao_gia_qua_han, ngay_viet_nam, trang_thai_theo_han } from '@dnl/domain';
import { and, eq, inArray, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { lapPhiTuDongBat } from '../cong-no/boi-canh.js';
import type { EmailSender } from '../cong-no/email-sender.js';
import { lapPhiThang, thangTruoc } from '../cong-no/lap-phi.js';
import { nhacNoTuDong } from '../cong-no/nhac-no.service.js';
import { ruiRoTuDong } from '../cong-no/rui-ro.service.js';
import { defineSystemActor } from '../auth/system-actor.js';
import { khoaGhi } from '../common/chung.js';
import { caiDatBat } from '../common/du-lieu.js';
import { guiThongBao } from '../common/thong-bao.js';
import { dongPushQuaHan, xoaPushTokenCu } from '../notifications/push-sender.service.js';
import type { Db } from '../db/client.js';
import { baoGia, coHoi, hopDong, khachHang } from '../db/schema/index.js';
import { sinhViecDinhKy } from '../viec-dinh-ky/sinh-viec.js';
import { dongTinQuaHan, xoaNoiDungCu } from '../tich-hop/hang-doi/tin-di.worker.js';
import { nhacBaoCao } from '../bao-cao/nhac-bao-cao.js';
import { nhacGiaHan } from '../gia-han-dich-vu/viec-nhac.js';
import { nhacHddt } from '../ho-so/nhac-hddt.js';
import { nhacNopBaoCaoNv } from '../ban-giao/nhac-nop.js';
import { guiKhaoSatTuDong } from '../khao-sat/gui.js';
import { guiEmailCongViecTuDong } from '../ops/email-cong-viec.js';
import { canhBaoSaoLuu } from '../suc-khoe/canh-bao-sao-luu.js';
import { ghiLanChayJob } from '../suc-khoe/trang-thai.js';

const ACTOR = defineSystemActor('jobs-daily', ['HD_SUA', 'CO_HOI', 'CN_LAP', 'CN_THU', 'CN_DUYET']);

export interface KetQuaHangNgay {
  bao_gia_het_hieu_luc: number;
  hop_dong_doi_trang_thai: number;
  thong_bao_hen: number;
  push_token_het_han: number;
  push_dong_qua_han: number;
  /** Cài đặt `LapPhiTuDong` có bật không (Q11). */
  lap_cong_no_bat: boolean;
  /** Số dòng công nợ vừa lập cho tháng trước (0 khi tắt hoặc đã lập đủ). */
  cong_no_da_lap: number;
  /** Bước lập phí lỗi (đã rollback riêng bước này). */
  lap_cong_no_loi: boolean;
  nhac_no_bat: boolean;
  /** Thư nhắc nợ đã xếp vào hàng đợi. */
  nhac_no_da_xep: number;
  nhac_no_loi: boolean;
  /** Tin kẹt hoặc quá hạn vừa đóng. */
  tin_di_da_dong: number;
  /** Tin vừa xóa nội dung (quá 90 ngày). */
  tin_di_da_xoa_noi_dung: number;
  tin_di_loi: boolean;
  zalo_token_bat: boolean;
  zalo_token_da_lam_moi: boolean;
  /** Mã ngắn của lỗi làm mới token; không kèm thông điệp. */
  zalo_token_loi: string | null;
  zalo_noi_dung_da_xoa: number;
  /** Tin giữ kết nối Zalo vừa xếp. */
  zalo_giu_ket_noi: number;
  zalo_giu_ket_noi_loi: boolean;
  /** Cài đặt `EmailCV_TuDong` có bật không. */
  email_cv_bat: boolean;
  /** Thư theo công việc đã xếp vào hàng đợi. */
  email_cv_da_xep: number;
  email_cv_loi: boolean;
  /** Công tắc `bat` của `KhaoSat_CauHinh` (K28). */
  khao_sat_bat: boolean;
  khao_sat_da_gui: number;
  khao_sat_loi: boolean;
  rui_ro_bat: boolean;
  /** Hồ sơ mở, lên mức hoặc đồng bộ (đóng, hạ mức) trong lần chạy này. */
  rui_ro_da_xu_ly: number;
  rui_ro_loi: boolean;
  /** Cài đặt `SinhViecTuDong` có bật không. */
  sinh_viec_bat: boolean;
  viec_da_sinh: number;
  chung_tu_da_sinh: number;
  sinh_viec_loi: boolean;
  /** Cài đặt `NhacBaoCaoTuDong` có bật không. */
  nhac_bao_cao_bat: boolean;
  nhac_bao_cao_da_tao: number;
  nhac_bao_cao_loi: boolean;
  /** Cài đặt `NhacGiaHanTuDong` có bật không (S18). */
  nhac_gia_han_bat: boolean;
  /** Việc nhắc gia hạn chữ ký số, dịch vụ có thời hạn vừa tạo. */
  nhac_gia_han_viec: number;
  nhac_gia_han_thong_bao: number;
  nhac_gia_han_loi: boolean;
  /** Cài đặt `NhacHddtTuDong` có bật không (K08). */
  nhac_hddt_bat: boolean;
  nhac_hddt_viec: number;
  nhac_hddt_thong_bao: number;
  nhac_hddt_loi: boolean;
  /** Thông báo gửi Admin vì sao lưu lỗi hoặc quá hạn (K30). */
  canh_bao_sao_luu: number;
  canh_bao_sao_luu_loi: boolean;
  /** Cài đặt `NhacBaoCaoNvTuDong` có bật không (K23). */
  nhac_bao_cao_nv_bat: boolean;
  nhac_bao_cao_nv_thong_bao: number;
  nhac_bao_cao_nv_loi: boolean;
}

export interface PhuThuocHangNgay {
  email?: EmailSender;
  /** Có khi `ZALO_CHE_DO` khác `tat` (CLI dựng từ env). */
  zalo?: ZaloCtx;
  /** Địa chỉ web ghi trong tin giữ kết nối và link khảo sát. */
  webUrl?: string;
  /** `JWT_ACCESS_SECRET`: khóa ký link công khai. Không có thì không tự gửi khảo sát. */
  linkSecret?: string;
}

export async function chayHangNgay(
  db: Db,
  homNay = ngay_viet_nam(),
  deps: PhuThuocHangNgay = {},
): Promise<KetQuaHangNgay> {
  // CLI chỉ truyền cổng gửi khi `EMAIL_CHE_DO` khác `tat`; không có cổng thì không ghi là đã gửi.
  const email = deps.email ?? null;
  const audit = new AuditService(db);
  const ket_qua = await db.transaction(async (tx) => {
    await khoaGhi(tx, 'jobs.daily');
    const kq: KetQuaHangNgay = {
      bao_gia_het_hieu_luc: 0,
      hop_dong_doi_trang_thai: 0,
      thong_bao_hen: 0,
      push_token_het_han: 0,
      push_dong_qua_han: 0,
      lap_cong_no_bat: false,
      cong_no_da_lap: 0,
      lap_cong_no_loi: false,
      nhac_no_bat: false,
      nhac_no_da_xep: 0,
      nhac_no_loi: false,
      tin_di_da_dong: 0,
      tin_di_da_xoa_noi_dung: 0,
      tin_di_loi: false,
      zalo_token_bat: false,
      zalo_token_da_lam_moi: false,
      zalo_token_loi: null,
      zalo_noi_dung_da_xoa: 0,
      zalo_giu_ket_noi: 0,
      zalo_giu_ket_noi_loi: false,
      email_cv_bat: false,
      email_cv_da_xep: 0,
      email_cv_loi: false,
      khao_sat_bat: false,
      khao_sat_da_gui: 0,
      khao_sat_loi: false,
      rui_ro_bat: false,
      rui_ro_da_xu_ly: 0,
      rui_ro_loi: false,
      sinh_viec_bat: false,
      viec_da_sinh: 0,
      chung_tu_da_sinh: 0,
      sinh_viec_loi: false,
      nhac_bao_cao_bat: false,
      nhac_bao_cao_da_tao: 0,
      nhac_bao_cao_loi: false,
      nhac_gia_han_bat: false,
      nhac_gia_han_viec: 0,
      nhac_gia_han_thong_bao: 0,
      nhac_gia_han_loi: false,
      nhac_hddt_bat: false,
      nhac_hddt_viec: 0,
      nhac_hddt_thong_bao: 0,
      nhac_hddt_loi: false,
      canh_bao_sao_luu: 0,
      canh_bao_sao_luu_loi: false,
      nhac_bao_cao_nv_bat: false,
      nhac_bao_cao_nv_thong_bao: 0,
      nhac_bao_cao_nv_loi: false,
    };

    const bg = await tx
      .select()
      .from(baoGia)
      .where(and(isNull(baoGia.deletedAt), inArray(baoGia.trangThai, ['nhap', 'da_gui'])))
      .for('update');
    for (const b of bg) {
      if (!bao_gia_qua_han(b.trangThai, b.hieuLucDen, homNay)) continue;
      await tx
        .update(baoGia)
        .set({ trangThai: 'het_hieu_luc', version: b.version + 1, updatedAt: new Date() })
        .where(eq(baoGia.id, b.id));
      await audit.record(
        {
          actor: ACTOR,
          action: 'bao_gia.het_hieu_luc',
          entity: 'sales.bao_gia',
          entityId: b.id,
          before: { trang_thai: b.trangThai },
          after: { trang_thai: 'het_hieu_luc' },
        },
        tx,
      );
      kq.bao_gia_het_hieu_luc++;
    }

    const hd = await tx
      .select()
      .from(hopDong)
      .where(
        and(isNull(hopDong.deletedAt), inArray(hopDong.trangThai, ['hieu_luc', 'sap_het_han'])),
      )
      .for('update');
    for (const h of hd) {
      const moi = trang_thai_theo_han(h.trangThai, h.denNgay, homNay);
      if (!moi) continue;
      await tx
        .update(hopDong)
        .set({ trangThai: moi, version: h.version + 1, updatedAt: new Date() })
        .where(eq(hopDong.id, h.id));
      await audit.record(
        {
          actor: ACTOR,
          action: 'hop_dong.theo_han',
          entity: 'sales.hop_dong',
          entityId: h.id,
          before: { trang_thai: h.trangThai },
          after: { trang_thai: moi },
        },
        tx,
      );
      kq.hop_dong_doi_trang_thai++;
      if (moi !== 'sap_het_han' || !h.khachHangId) continue;
      const [kh] = await tx.select().from(khachHang).where(eq(khachHang.id, h.khachHangId));
      await guiThongBao(tx, {
        den: [kh?.nvPhuTrach, kh?.truongNhom],
        nguoiGui: null,
        loai: 'hd',
        tieuDe: `Hợp đồng sắp hết hạn ${h.soHd ?? h.code}`,
        noiDung: `${kh?.tenDn ?? ''} – hết hạn ${h.denNgay}`,
        link: `contracts/${h.id}`,
        khoaTrung: `hd-sap-het:${h.id}:${h.denNgay}`,
      });
    }

    const hen = await tx
      .select({ nguoi: coHoi.nguoiPhuTrach, so: sql<number>`count(*)::int` })
      .from(coHoi)
      .where(
        and(
          isNull(coHoi.deletedAt),
          lte(coHoi.ngayHenTiep, homNay),
          or(isNull(coHoi.giaiDoan), notInArray(coHoi.giaiDoan, ['thang', 'thua'])),
        ),
      )
      .groupBy(coHoi.nguoiPhuTrach)
      .orderBy(coHoi.nguoiPhuTrach);
    for (const h of hen) {
      kq.thong_bao_hen += await guiThongBao(tx, {
        den: [h.nguoi],
        nguoiGui: null,
        loai: 'ch',
        tieuDe: `Cơ hội cần liên hệ hôm nay: ${h.so}`,
        link: 'leads',
        khoaTrung: `ch-hen:${homNay}`,
      });
    }
    return kq;
  });
  // Transaction riêng: sinh việc lỗi không đụng các bước khác.
  try {
    await db.transaction(async (tx) => {
      ket_qua.sinh_viec_bat = await caiDatBat(tx, 'SinhViecTuDong');
      if (!ket_qua.sinh_viec_bat) return;
      const kq = await sinhViecDinhKy(tx, audit, ACTOR, { ngay: homNay, xemTruoc: false });
      ket_qua.viec_da_sinh = kq.so_viec;
      ket_qua.chung_tu_da_sinh = kq.so_chung_tu;
    });
  } catch (e) {
    ket_qua.viec_da_sinh = 0;
    ket_qua.chung_tu_da_sinh = 0;
    ket_qua.sinh_viec_loi = true;
    process.stderr.write(`Sinh việc định kỳ lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  // Transaction riêng: nhắc báo cáo lỗi không đụng các bước khác.
  try {
    await db.transaction(async (tx) => {
      ket_qua.nhac_bao_cao_bat = await caiDatBat(tx, 'NhacBaoCaoTuDong');
      if (!ket_qua.nhac_bao_cao_bat) return;
      ket_qua.nhac_bao_cao_da_tao = await nhacBaoCao(tx, homNay);
    });
  } catch (e) {
    ket_qua.nhac_bao_cao_da_tao = 0;
    ket_qua.nhac_bao_cao_loi = true;
    process.stderr.write(`Nhắc báo cáo lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  // Transaction riêng: nhắc gia hạn lỗi không đụng các bước khác. Chỉ việc và thông báo trong app, không gửi email.
  try {
    await db.transaction(async (tx) => {
      await khoaGhi(tx, 'jobs.daily.nhac_gia_han');
      ket_qua.nhac_gia_han_bat = await caiDatBat(tx, 'NhacGiaHanTuDong');
      if (!ket_qua.nhac_gia_han_bat) return;
      const kq = await nhacGiaHan(tx, homNay);
      ket_qua.nhac_gia_han_viec = kq.viec_da_tao;
      ket_qua.nhac_gia_han_thong_bao = kq.thong_bao_da_tao;
    });
  } catch (e) {
    ket_qua.nhac_gia_han_viec = 0;
    ket_qua.nhac_gia_han_thong_bao = 0;
    ket_qua.nhac_gia_han_loi = true;
    process.stderr.write(`Nhắc gia hạn lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  // Transaction riêng: nhắc hóa đơn điện tử lỗi không đụng các bước khác. Chỉ việc và thông báo trong app.
  try {
    await db.transaction(async (tx) => {
      await khoaGhi(tx, 'jobs.daily.nhac_hddt');
      ket_qua.nhac_hddt_bat = await caiDatBat(tx, 'NhacHddtTuDong');
      if (!ket_qua.nhac_hddt_bat) return;
      const kq = await nhacHddt(tx, homNay);
      ket_qua.nhac_hddt_viec = kq.viec_da_tao;
      ket_qua.nhac_hddt_thong_bao = kq.thong_bao_da_tao;
    });
  } catch (e) {
    ket_qua.nhac_hddt_viec = 0;
    ket_qua.nhac_hddt_thong_bao = 0;
    ket_qua.nhac_hddt_loi = true;
    process.stderr.write(
      `Nhắc hóa đơn điện tử lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua\n`,
    );
  }
  // Transaction riêng: nhắc nộp báo cáo công việc lỗi không đụng các bước khác.
  try {
    await db.transaction(async (tx) => {
      await khoaGhi(tx, 'jobs.daily.nhac_bao_cao_nv');
      ket_qua.nhac_bao_cao_nv_bat = await caiDatBat(tx, 'NhacBaoCaoNvTuDong');
      if (!ket_qua.nhac_bao_cao_nv_bat) return;
      ket_qua.nhac_bao_cao_nv_thong_bao = await nhacNopBaoCaoNv(tx, homNay);
    });
  } catch (e) {
    ket_qua.nhac_bao_cao_nv_thong_bao = 0;
    ket_qua.nhac_bao_cao_nv_loi = true;
    process.stderr.write(
      `Nhắc nộp báo cáo công việc lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua\n`,
    );
  }
  // Transaction riêng: lập phí lỗi không làm mất các bước trên, cũng không chặn dọn push phía sau.
  try {
    await db.transaction(async (tx) => {
      await khoaGhi(tx, 'jobs.daily.lap_cong_no');
      ket_qua.lap_cong_no_bat = await lapPhiTuDongBat(tx);
      if (!ket_qua.lap_cong_no_bat) return;
      const kq = await lapPhiThang(tx, audit, ACTOR, {
        thang: thangTruoc(homNay),
        khachIds: null,
        xemTruoc: false,
      });
      ket_qua.cong_no_da_lap = kq.so_dong;
    });
  } catch (e) {
    // Không ghi message: lỗi Postgres có thể kèm giá trị dòng (dữ liệu khách).
    ket_qua.cong_no_da_lap = 0;
    ket_qua.lap_cong_no_loi = true;
    process.stderr.write(`Lập phí tháng lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  // Trước nhắc nợ: tin đã hết hạn trả lại mốc cho lần chạy này.
  try {
    const dong = await dongTinQuaHan(db);
    ket_qua.tin_di_da_dong = dong.khong_ro + dong.het_han;
    ket_qua.tin_di_da_xoa_noi_dung = await xoaNoiDungCu(db);
    ket_qua.zalo_noi_dung_da_xoa = await xoaNoiDungZalo(db);
  } catch (e) {
    ket_qua.tin_di_loi = true;
    process.stderr.write(`Dọn hàng đợi tin lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  // Z10: ép làm mới token Zalo mỗi ngày để refresh token không quá hạn khi ít tin. Lỗi chỉ ghi mã ngắn.
  if (deps.zalo) {
    ket_qua.zalo_token_bat = true;
    try {
      if ((await deps.zalo.tokens.trangThai()).da_ket_noi) {
        await deps.zalo.tokens.layAccess({ ep: true });
        ket_qua.zalo_token_da_lam_moi = true;
      }
    } catch (e) {
      ket_qua.zalo_token_loi = e instanceof LoiZalo ? e.ma : e instanceof Error ? e.name : 'Error';
      process.stderr.write(`Làm mới token Zalo lỗi (${ket_qua.zalo_token_loi}), bỏ qua\n`);
    }
  }
  // OA chưa kết nối thì không xếp tin Zalo nào (giữ kết nối, nhắc nợ qua Zalo).
  let zaloSan = false;
  try {
    zaloSan = !!deps.zalo && (await deps.zalo.tokens.trangThai()).da_ket_noi;
    if (zaloSan) {
      ket_qua.zalo_giu_ket_noi = await db.transaction((tx) =>
        xepGiuKetNoi(tx, { homNay, webUrl: deps.webUrl ?? 'http://localhost:3000' }),
      );
    }
  } catch (e) {
    ket_qua.zalo_giu_ket_noi_loi = true;
    process.stderr.write(
      `Giữ kết nối Zalo lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua\n`,
    );
  }
  // Nhắc nợ tự động (Q14): ghi nhật ký và xếp tin cùng transaction; lỗi chỉ làm hỏng bước này.
  try {
    const kq = await nhacNoTuDong(db, audit, ACTOR, email, homNay, zaloSan);
    ket_qua.nhac_no_bat = kq.bat;
    ket_qua.nhac_no_da_xep = kq.da_xep;
    ket_qua.nhac_no_loi = kq.loi > 0;
    if (kq.bat && !email) {
      process.stderr.write('Nhắc nợ đang bật nhưng chưa có cổng gửi email, không gửi\n');
    }
  } catch (e) {
    ket_qua.nhac_no_loi = true;
    process.stderr.write(`Nhắc nợ tự động lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  // Email theo công việc (E38): sau nhắc nợ, để nhắc nợ được dùng hạn mức trước như hệ cũ.
  try {
    const kq = await guiEmailCongViecTuDong(
      db,
      email,
      homNay,
      deps.webUrl ?? 'http://localhost:3000',
    );
    ket_qua.email_cv_bat = kq.bat;
    ket_qua.email_cv_da_xep = kq.da_xep;
    ket_qua.email_cv_loi = kq.loi > 0;
    if (kq.bat && !email) {
      process.stderr.write('Email theo công việc đang bật nhưng chưa có cổng gửi, không gửi\n');
    }
  } catch (e) {
    ket_qua.email_cv_loi = true;
    process.stderr.write(
      `Email theo công việc lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua\n`,
    );
  }
  // Khảo sát hài lòng: đánh dấu phiếu quá hạn, tự gửi khi bật. Sau các thư nhắc để chúng dùng hạn mức trước.
  try {
    const kq = await guiKhaoSatTuDong(db, {
      email,
      homNay,
      webUrl: deps.webUrl ?? 'http://localhost:3000',
      secret: deps.linkSecret ?? null,
    });
    ket_qua.khao_sat_bat = kq.bat;
    ket_qua.khao_sat_da_gui = kq.da_gui;
    ket_qua.khao_sat_loi = kq.loi > 0;
    if (kq.bat && (!email || !deps.linkSecret)) {
      process.stderr.write(
        'Khảo sát tự động đang bật nhưng thiếu cổng gửi email hoặc khóa ký link, không gửi\n',
      );
    }
  } catch (e) {
    ket_qua.khao_sat_loi = true;
    process.stderr.write(
      `Khảo sát tự động lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua\n`,
    );
  }
  // Rủi ro nợ phí (Q16): đồng bộ hồ sơ, mở và lên mức, tạo việc, báo Giám đốc.
  try {
    const kq = await ruiRoTuDong(db, audit, ACTOR, email, homNay);
    ket_qua.rui_ro_bat = kq.bat;
    ket_qua.rui_ro_da_xu_ly = kq.moi + kq.len_muc + kq.dong_bo;
    ket_qua.rui_ro_loi = kq.loi > 0;
  } catch (e) {
    ket_qua.rui_ro_loi = true;
    process.stderr.write(`Rủi ro nợ phí lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  // Ngoài transaction chính: dọn push không ảnh hưởng việc nghiệp vụ ở trên.
  // Dọn push là việc phụ: lỗi ở đây không được làm job hằng ngày báo thất bại.
  try {
    ket_qua.push_token_het_han = await xoaPushTokenCu(db);
    ket_qua.push_dong_qua_han = await dongPushQuaHan(db);
  } catch (e) {
    process.stderr.write(`Dọn push lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  try {
    ket_qua.canh_bao_sao_luu = await db.transaction((tx) => canhBaoSaoLuu(tx, homNay));
  } catch (e) {
    ket_qua.canh_bao_sao_luu_loi = true;
    process.stderr.write(
      `Cảnh báo sao lưu lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua\n`,
    );
  }
  // Cuối cùng: ghi lần chạy để màn Sức khỏe biết job còn chạy và bước nào lỗi.
  try {
    await db.transaction((tx) => ghiLanChayJob(tx, ket_qua));
  } catch (e) {
    process.stderr.write(
      `Ghi lần chạy job lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua\n`,
    );
  }
  return ket_qua;
}
