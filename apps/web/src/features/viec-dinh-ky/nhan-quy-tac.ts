/** Quy tắc thuần của màn nhận chứng từ: nhận tệp nào, lời báo khách, khi nào được báo lại. */
import { kiem_tep, SO_TEP_MOI_LAN_NHAN } from '@dnl/domain';
import type { MauNhan } from '../../components/ui';
import type { S } from '../../lib/kieu';

export const NGUON: Record<S['DocumentReceipt']['nguon'], string> = {
  truc_tiep: 'Trực tiếp',
  zalo: 'Zalo',
  email: 'Email',
  khac: 'Khác',
};

type TrangThaiBao = S['DocumentReceiptNotice']['trang_thai'];

export const BAO: Record<TrangThaiBao, { nhan: string; mau: MauNhan }> = {
  khong_yeu_cau: { nhan: 'Không báo khách', mau: 'thuong' },
  chua_gui: { nhan: 'Chưa gửi được', mau: 'xau' },
  cho: { nhan: 'Đang chờ gửi', mau: 'canh' },
  dang_gui: { nhan: 'Đang gửi', mau: 'canh' },
  da_gui: { nhan: 'Đã gửi', mau: 'tot' },
  loi: { nhan: 'Gửi lỗi', mau: 'xau' },
  bo_qua: { nhan: 'Đã bỏ qua', mau: 'xau' },
  khong_ro: { nhan: 'Không rõ đã gửi chưa', mau: 'canh' },
  het_han: { nhan: 'Quá hạn gửi', mau: 'xau' },
};

const LY_DO: Record<string, string> = {
  email_tat: 'Email đang tắt trên hệ thống.',
  chi_zalo: 'Khách chỉ nhận qua Zalo, hãy nhắn trực tiếp.',
  khong_co_email: 'Khách chưa có email.',
  dia_chi_sai: 'Địa chỉ email của khách không hợp lệ.',
  bo_qua: 'Địa chỉ không nằm trong danh sách được gửi thử.',
};
export const lyDoBao = (ma: string | null) => (ma ? (LY_DO[ma] ?? `Mã lỗi: ${ma}.`) : '');

/** API từ chối khi đã có thư đang chờ, đang gửi hoặc đã gửi; không có mục đã nhận thì không có gì để báo. */
export function duocBao(r: Pick<S['DocumentReceipt'], 'bao' | 'muc'>): boolean {
  return (
    !['cho', 'dang_gui', 'da_gui'].includes(r.bao.trang_thai) &&
    r.muc.some((m) => m.trang_thai === 'da_nhan')
  );
}

/** Chia tệp vừa chọn: tệp nhận được và câu lỗi cho tệp sai loại, quá cỡ hoặc vượt số lượng. */
export function chonTep<T extends { name: string; size: number }>(
  moi: readonly T[],
  daCo: number,
): { nhan: T[]; loi: string[] } {
  const nhan: T[] = [];
  const loi: string[] = [];
  for (const f of moi) {
    try {
      kiem_tep({ ten_file: f.name, kich_thuoc: f.size });
    } catch (e) {
      loi.push(`${f.name}: ${(e as Error).message}`);
      continue;
    }
    if (daCo + nhan.length >= SO_TEP_MOI_LAN_NHAN) {
      loi.push(`${f.name}: mỗi lần nhận tối đa ${SO_TEP_MOI_LAN_NHAN} tệp.`);
      continue;
    }
    nhan.push(f);
  }
  return { nhan, loi };
}
