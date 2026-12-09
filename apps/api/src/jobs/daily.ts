/**
 * Việc hằng ngày của pilot, thay các bước tương ứng trong `Setup.js:chayHangNgay`: báo giá hết
 * hiệu lực và trạng thái hợp đồng (`contract_refresh_`), nhắc hẹn cơ hội (`ch_daily_`, trong app
 * thay email). Chạy lại trong ngày không đổi gì thêm.
 * Bước `lap_cong_no` (ADR-007 mục 5, Q11): lập phí tháng trước, transaction và khóa riêng, chỉ chạy khi
 * cài đặt `LapPhiTuDong` bật — mặc định tắt đến khi chuyển hẳn module, để hai hệ không cùng lập phí.
 */
import { bao_gia_qua_han, ngay_viet_nam, trang_thai_theo_han } from '@dnl/domain';
import { and, eq, inArray, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { lapPhiTuDongBat } from '../cong-no/boi-canh.js';
import { lapPhiThang, thangTruoc } from '../cong-no/lap-phi.js';
import { defineSystemActor } from '../auth/system-actor.js';
import { khoaGhi } from '../common/chung.js';
import { guiThongBao } from '../common/thong-bao.js';
import { dongPushQuaHan, xoaPushTokenCu } from '../notifications/push-sender.service.js';
import type { Db } from '../db/client.js';
import { baoGia, coHoi, hopDong, khachHang } from '../db/schema/index.js';

const ACTOR = defineSystemActor('jobs-daily', ['HD_SUA', 'CO_HOI', 'CN_LAP']);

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
}

export async function chayHangNgay(db: Db, homNay = ngay_viet_nam()): Promise<KetQuaHangNgay> {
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
  // Ngoài transaction chính: dọn push không ảnh hưởng việc nghiệp vụ ở trên.
  // Dọn push là việc phụ: lỗi ở đây không được làm job hằng ngày báo thất bại.
  try {
    ket_qua.push_token_het_han = await xoaPushTokenCu(db);
    ket_qua.push_dong_qua_han = await dongPushQuaHan(db);
  } catch (e) {
    process.stderr.write(`Dọn push lỗi (${e instanceof Error ? e.name : 'Error'}), bỏ qua
`);
  }
  return ket_qua;
}
