/**
 * Nội dung thư nhắc gia hạn gửi khách (`Sales.js:gh_compose_`): chữ thuần, không HTML do người dùng đưa vào
 * (lời nhắn của nhân viên chỉ là văn bản; khâu dựng thư của hạ tầng tự thoát ký tự).
 */

const viet_ngay_dmy = (d: string): string => d.split('-').reverse().join('/');

export interface DauVaoThuGiaHan {
  readonly ten_khach: string;
  readonly ten_dich_vu: string;
  /** `yyyy-MM-dd`. */
  readonly den_ngay: string;
  /** Số ngày còn lại; âm = đã quá hạn. */
  readonly con_lai_ngay: number;
  readonly loi_nhan?: string | null;
  readonly ten_cong_ty: string;
}

export function dung_thu_gia_han(p: DauVaoThuGiaHan): { tieu_de: string; noi_dung: string } {
  const han = viet_ngay_dmy(p.den_ngay);
  const tinh_trang =
    p.con_lai_ngay < 0
      ? `đã hết hạn từ ${han}`
      : p.con_lai_ngay === 0
        ? `hết hạn hôm nay (${han})`
        : `sẽ hết hạn ngày ${han} (còn ${p.con_lai_ngay} ngày)`;
  const dong = [
    `Kính gửi ${p.ten_khach},`,
    '',
    `${p.ten_dich_vu} của quý khách ${tinh_trang}.`,
    'Để dịch vụ không bị gián đoạn, quý khách vui lòng phản hồi để chúng tôi hỗ trợ gia hạn.',
  ];
  const ln = (p.loi_nhan ?? '').trim();
  if (ln) dong.push('', ln.slice(0, 1000));
  dong.push('', `Trân trọng,`, p.ten_cong_ty);
  return {
    tieu_de: `Nhắc gia hạn ${p.ten_dich_vu}`.slice(0, 150),
    noi_dung: dong.join('\n'),
  };
}
