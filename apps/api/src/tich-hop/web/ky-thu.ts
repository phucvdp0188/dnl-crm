/**
 * Lệnh `web:ky-thu <ping|lead|woo|track> [--url …] [--ma … --sdt …]`: gửi một yêu cầu ký đúng như plugin, dữ
 * liệu giả, để thử dev / staging mà không cần WordPress. Khóa đọc từ env, không in ra.
 */
import { randomBytes } from 'node:crypto';
import { la_may_chu_noi_bo } from '../email/dia-chi.js';
import { DUONG_DAN_WORDPRESS, goiYeuCauWeb } from './ky.js';

export const LOAI_KY_THU = ['ping', 'lead', 'woo', 'track'] as const;

export function noiDungKyThu(loai: string, ma?: string, sdt?: string): Record<string, unknown> {
  const ref = `ky-thu-${randomBytes(6).toString('hex')}`;
  switch (loai) {
    case 'ping':
      return { action: 'ping' };
    case 'lead':
      return {
        action: 'lead',
        ref,
        nguon: 'Ký thử (form)',
        ten: 'Khách Thử Nghiệm',
        sdt: '0900000001',
        email: 'khach.thu@example.com',
        congTy: 'Công ty Thử Nghiệm',
        dichVu: 'Dịch vụ kế toán',
        noiDung: 'Dữ liệu giả',
        trang: 'https://example.com/lien-he',
        ip: '203.0.113.10',
      };
    case 'woo':
      return {
        action: 'lead',
        ref,
        nguon: 'Đơn hàng WooCommerce (ký thử)',
        ten: 'Khách Đặt Thử',
        sdt: '0900000002',
        sanPham: [{ ten: 'Thành lập công ty', sl: 1, gia: 1500000 }],
        ip: '203.0.113.10',
      };
    case 'track':
      if (!ma || !sdt) throw new Error('track cần --ma <mã hồ sơ | MST> và --sdt <số đã đăng ký>');
      return { action: 'track', ma, sdt, ip: '203.0.113.10' };
    default:
      throw new Error(`Loại: ${LOAI_KY_THU.join(' | ')}`);
  }
}

export async function kyThuWeb(
  args: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const chon = (ten: string) => {
    const i = args.indexOf(ten);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const khoa = env.WEB_KET_NOI_KHOA?.trim();
  if (!khoa) throw new Error('Chưa đặt WEB_KET_NOI_KHOA');
  const url = new URL(
    chon('--url') ?? `http://127.0.0.1:${env.PORT?.trim() || 3001}${DUONG_DAN_WORDPRESS}`,
  );
  // Ngoài máy này chỉ cho staging: lệnh này tạo cơ hội giả.
  if (!la_may_chu_noi_bo(url.hostname) && env.MOI_TRUONG !== 'staging') {
    throw new Error('Chỉ gửi tới máy này, hoặc đặt MOI_TRUONG=staging để thử staging');
  }
  const than = goiYeuCauWeb(noiDungKyThu(args[0] ?? '', chon('--ma'), chon('--sdt')), khoa);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify(than),
    signal: AbortSignal.timeout(20_000),
    redirect: 'error',
  });
  return `HTTP ${res.status} ${await res.text()}`;
}
