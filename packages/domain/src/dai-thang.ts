/**
 * Lập công nợ nhiều tháng (`Billing.js:debt_generateRange_`): dãy tháng từ → đến, tối đa 36.
 */
import { LoiNghiepVu } from './loi.js';
import type { Ky } from './ky.js';

export const TOI_DA_THANG_LAP = 36;

const THANG = /^(\d{4})-(0[1-9]|1[0-2])$/;

/**
 * Dãy tháng liền nhau từ `tu` đến `den`. `den` nhỏ hơn `tu` thì đảo lại (như hệ cũ); `den` sau
 * `hien_tai` là lỗi ("chỉ lập công nợ tới tháng hiện tại"); quá 36 tháng là lỗi.
 */
export function day_thang(tu: string, den: string, hien_tai: string): Ky[] {
  if (!THANG.test(tu) || !THANG.test(den)) {
    throw new LoiNghiepVu('ky_khong_hop_le', 'Tháng phải có dạng YYYY-MM.');
  }
  let a = tu;
  let b = den;
  if (b < a) [a, b] = [b, a];
  if (b > hien_tai) {
    throw new LoiNghiepVu('thang_tuong_lai', `Chỉ lập công nợ tới tháng hiện tại (${hien_tai}).`);
  }
  const out: Ky[] = [];
  let y = Number(a.slice(0, 4));
  let m = Number(a.slice(5, 7));
  const dich = b;
  for (;;) {
    const ky = `${y}-${String(m).padStart(2, '0')}` as Ky;
    if (ky > dich) break;
    out.push(ky);
    if (out.length > TOI_DA_THANG_LAP) {
      throw new LoiNghiepVu('qua_nhieu_thang', `Mỗi lần lập tối đa ${TOI_DA_THANG_LAP} tháng.`);
    }
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
