/**
 * Khách tra tiến độ hồ sơ bằng mã (DA…/DH…/BC…) hoặc MST + SĐT đã đăng ký (`Web.js:web_track_`, W40–W45).
 * Q8: không trả SĐT nhân viên và số tiền còn nợ (giữ khóa JSON để plugin hiển thị như cũ). Mọi lý do sai
 * trả cùng một thông điệp.
 */
import {
  ENUM_NGHIEP_VU,
  ENUM_VIEC_DINH_KY,
  cong_ngay,
  khach_thay_bao_cao,
  khoa_sdt,
  ky_hien_thi,
  ngay_viet_nam,
  type TrangThaiBaoCao,
} from '@dnl/domain';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { caiDatChu } from '../../common/du-lieu.js';
import { tenNguoiDung } from '../../common/chung.js';
import type { DbOrTx } from '../../db/client.js';
import {
  baoCao,
  chiTietDon,
  congViec,
  donHang,
  duAn,
  khachHang,
  lienHe,
} from '../../db/schema/index.js';
import { LoiWeb } from './loi.js';

export const LOI_TRACK = 'Không tìm thấy hồ sơ, hoặc số điện thoại không khớp với số đã đăng ký.';
export const LOI_THIEU = 'Nhập mã hồ sơ (hoặc mã số thuế) và số điện thoại đã đăng ký.';
export const LOI_QUA_NHIEU =
  'Bạn tra cứu sai quá nhiều lần, vui lòng thử lại sau 15 phút hoặc gọi cho chúng tôi.';
export const SAI_TOI_DA_IP = 20;
export const SAI_TOI_DA_MA = 6;
const CUA_SO_GIAY = 900;
const DA_DONG = ['hoan_thanh', 'huy'];

export interface YeuCauTraCuu {
  ma: string;
  /** Mã hồ sơ dạng `DA…/DH…/BC…`; null nếu tra theo MST. */
  loai: 'DA' | 'DH' | 'BC' | null;
  mst: string;
  sdt: string;
  ip: string;
  /** Khóa đếm lượt sai, theo đích đã chuẩn hóa để thêm ký tự thừa không né được. */
  khoa: string;
}

export function docYeuCauTraCuu(p: Record<string, unknown>): YeuCauTraCuu {
  const chu = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
  const ma = chu(p['ma']).trim().toUpperCase().replace(/\s+/g, '').slice(0, 40);
  const sdt = khoa_sdt(chu(p['sdt']));
  if (ma.length < 4 || !sdt) throw new LoiWeb(LOI_THIEU);
  const loai = (/^(DA|DH|BC)\d+$/.exec(ma)?.[1] ?? null) as YeuCauTraCuu['loai'];
  const mst = loai ? '' : ma.replace(/[^0-9-]/g, '');
  const ip = chu(p['ip'])
    .replace(/[^0-9a-f.:]/gi, '')
    .slice(0, 45);
  return { ma, loai, mst, sdt, ip, khoa: loai ? ma : mst || ma };
}

/** Che tên (W45): giữ các từ đầu, hai từ cuối chỉ còn chữ đầu. */
export function cheTen(s: string | null | undefined): string {
  const w = (s ?? '').trim().split(/\s+/);
  return w.map((x, i) => (i < w.length - 2 || x.length <= 2 ? x : `${x.charAt(0)}***`)).join(' ');
}

/**
 * Giữ một lượt trước khi tra (song song không lách được), trả lượt lại khi đúng. Redis lỗi thì ném, tức
 * từ chối.
 */
export async function giuLuot(redis: Redis, yc: YeuCauTraCuu): Promise<() => Promise<void>> {
  const kMa = `web:tra:ma:${yc.khoa}`;
  const kIp = yc.ip ? `web:tra:ip:${yc.ip}` : null;
  const dem = async (k: string) => {
    const kq = await redis.multi().incr(k).expire(k, CUA_SO_GIAY, 'NX').exec();
    const loi = kq?.find(([e]) => e)?.[0];
    if (!kq || loi) throw loi ?? new Error('redis_multi');
    return Number(kq[0]![1]);
  };
  const nIp = kIp ? await dem(kIp) : 0;
  if (nIp > SAI_TOI_DA_IP) throw new LoiWeb(LOI_QUA_NHIEU);
  if ((await dem(kMa)) > SAI_TOI_DA_MA) throw new LoiWeb(LOI_QUA_NHIEU);
  return async () => {
    if (kIp) await redis.decr(kIp);
    await redis.del(kMa);
  };
}

type Khach = typeof khachHang.$inferSelect;
type DuAnDong = typeof duAn.$inferSelect;
type DonDong = typeof donHang.$inferSelect;
type BaoCaoDong = typeof baoCao.$inferSelect;

const nhan = (e: { nhan_cua_ma: Readonly<Record<string, string>> }, ma: string | null) =>
  ma ? (e.nhan_cua_ma[ma] ?? '') : '';

async function mucDuAn(tx: DbOrTx, d: DuAnDong, homNay: string) {
  const viec = await tx
    .select()
    .from(congViec)
    .where(
      and(
        isNull(congViec.deletedAt),
        eq(congViec.duAnId, d.id),
        d.khachHangId ? eq(congViec.khachHangId, d.khachHangId) : undefined,
        sql`${congViec.trangThai} is distinct from 'huy'`,
      ),
    )
    .orderBy(sql`${congViec.hanXuLy} asc nulls last`, asc(congViec.code));
  const xong = viec.filter((c) => c.trangThai === 'hoan_thanh').length;
  const ten = await tenNguoiDung(tx, [d.quanLyDa]);
  return {
    loai: 'Hồ sơ / dự án',
    ma: d.code,
    ten: d.tenDa || d.loaiDa || '',
    trangThai: nhan(ENUM_NGHIEP_VU.TT_DA, d.trangThai),
    tienDo: viec.length
      ? Math.round((xong * 100) / viec.length)
      : d.trangThai === 'hoan_thanh'
        ? 100
        : 0,
    batDau: d.ngayBatDau ?? '',
    han: d.hanHoanThanh ?? '',
    xong: d.ngayKetThuc ?? '',
    ketLuan: DA_DONG.includes(d.trangThai ?? '') ? (d.ketLuan ?? '') : '',
    phuTrach: ten(d.quanLyDa) ?? '',
    sdtPhuTrach: '',
    buoc: viec.map((c) => {
      const done = c.trangThai === 'hoan_thanh';
      return {
        ten: c.tieuDe ?? '',
        xong: done,
        ngay: (done ? c.ngayHoanThanh : c.hanXuLy) ?? '',
        quaHan: !done && !!c.hanXuLy && c.hanXuLy < homNay,
      };
    }),
  };
}

async function mucDonHang(tx: DbOrTx, d: DonDong) {
  const dong = await tx
    .select({ ten: chiTietDon.tenDv, ma: chiTietDon.maDv })
    .from(chiTietDon)
    .where(and(isNull(chiTietDon.deletedAt), eq(chiTietDon.donHangId, d.id)))
    .orderBy(asc(chiTietDon.code));
  const ten = await tenNguoiDung(tx, [d.nguoiPhuTrach]);
  return {
    loai: 'Đơn hàng',
    ma: d.code,
    ten: dong.map((l) => l.ten || l.ma || '').join(', '),
    trangThai: nhan(ENUM_NGHIEP_VU.TT_DON, d.trangThai),
    ngay: d.ngayDangKy ?? '',
    thanhToan: nhan(ENUM_NGHIEP_VU.TT_TT_DON, d.trangThaiTt),
    conLai: 0,
    phuTrach: ten(d.nguoiPhuTrach) ?? '',
  };
}

async function mucBaoCao(tx: DbOrTx, r: BaoCaoDong) {
  const ten = await tenNguoiDung(tx, [r.nguoiLap]);
  const tt = r.trangThai as TrangThaiBaoCao | null;
  return {
    loai: 'Hồ sơ / báo cáo',
    ma: r.code,
    ten: `${r.loaiBc ?? ''}${r.ky ? ` – ${ky_hien_thi(r.ky)}` : ''}`,
    trangThai: tt && khach_thay_bao_cao(tt) ? nhan(ENUM_VIEC_DINH_KY.TT_BC, tt) : 'Đang xử lý',
    soFile: Array.isArray(r.boHoSo) ? r.boHoSo.length : 0,
    phuTrach: ten(r.nguoiLap) ?? '',
  };
}

type Muc =
  | Awaited<ReturnType<typeof mucDuAn>>
  | Awaited<ReturnType<typeof mucDonHang>>
  | Awaited<ReturnType<typeof mucBaoCao>>;

/** Trả null khi không tìm thấy hoặc SĐT không khớp. */
export async function traCuu(tx: DbOrTx, yc: YeuCauTraCuu, luc: Date = new Date()) {
  const homNay = ngay_viet_nam(luc);
  let da: DuAnDong | undefined;
  let dh: DonDong | undefined;
  let bc: BaoCaoDong | undefined;
  if (yc.loai === 'DA') {
    [da] = await tx
      .select()
      .from(duAn)
      .where(and(isNull(duAn.deletedAt), eq(duAn.code, yc.ma)));
  } else if (yc.loai === 'DH') {
    [dh] = await tx
      .select()
      .from(donHang)
      .where(and(isNull(donHang.deletedAt), eq(donHang.code, yc.ma)));
  } else if (yc.loai === 'BC') {
    [bc] = await tx
      .select()
      .from(baoCao)
      .where(and(isNull(baoCao.deletedAt), eq(baoCao.code, yc.ma)));
  }
  if (da?.trangThai === 'huy' || dh?.trangThai === 'huy') return null;
  const hoSo = da ?? dh ?? bc;

  let kh: Khach | undefined;
  if (hoSo?.khachHangId) {
    [kh] = await tx
      .select()
      .from(khachHang)
      .where(and(isNull(khachHang.deletedAt), eq(khachHang.id, hoSo.khachHangId)));
  } else if (!yc.loai && yc.mst.length >= 9) {
    [kh] = await tx
      .select()
      .from(khachHang)
      .where(
        and(
          isNull(khachHang.deletedAt),
          sql`regexp_replace(${khachHang.mst}, '\\s', '', 'g') = ${yc.mst}`,
        ),
      )
      .orderBy(asc(khachHang.code))
      .limit(1);
  }
  if (!kh) return null;

  const soDt = [kh.sdt];
  if (kh.lienHeId) {
    const [lh] = await tx
      .select({ sdt: lienHe.sdt })
      .from(lienHe)
      .where(and(isNull(lienHe.deletedAt), eq(lienHe.id, kh.lienHeId)));
    soDt.push(lh?.sdt ?? null);
  }
  const khop = soDt.some((x) => (x ?? '').split(/[,;/]/).some((y) => khoa_sdt(y) === yc.sdt));
  if (!khop) return null;

  const items: Muc[] = [];
  if (da) items.push(await mucDuAn(tx, da, homNay));
  else if (dh) {
    items.push(await mucDonHang(tx, dh));
    const theoDon = await tx
      .select()
      .from(duAn)
      .where(
        and(
          isNull(duAn.deletedAt),
          eq(duAn.donHangId, dh.id),
          eq(duAn.khachHangId, kh.id),
          sql`${duAn.trangThai} is distinct from 'huy'`,
        ),
      )
      .orderBy(asc(duAn.code));
    for (const d of theoDon) items.push(await mucDuAn(tx, d, homNay));
  } else if (bc) items.push(await mucBaoCao(tx, bc));
  else {
    const moc = cong_ngay(homNay, -30);
    const duAnKhach = await tx
      .select()
      .from(duAn)
      .where(
        and(
          isNull(duAn.deletedAt),
          eq(duAn.khachHangId, kh.id),
          sql`${duAn.trangThai} is distinct from 'huy'`,
          sql`(${duAn.trangThai} is distinct from 'hoan_thanh' or coalesce(${duAn.ngayKetThuc}, ${homNay}::date) >= ${moc}::date)`,
        ),
      )
      .orderBy(sql`${duAn.ngayBatDau} desc nulls last`, desc(duAn.code))
      .limit(5);
    for (const d of duAnKhach) items.push(await mucDuAn(tx, d, homNay));
    const don = await tx
      .select()
      .from(donHang)
      .where(
        and(
          isNull(donHang.deletedAt),
          eq(donHang.khachHangId, kh.id),
          sql`${donHang.trangThai} is distinct from 'huy'`,
        ),
      )
      .orderBy(sql`${donHang.ngayDangKy} desc nulls last`, desc(donHang.code))
      .limit(5);
    for (const d of don) items.push(await mucDonHang(tx, d));
  }

  const idPhuTrach = kh.nvPhapLy ?? kh.nvPhuTrach;
  const ten = await tenNguoiDung(tx, [idPhuTrach]);
  return {
    khach: cheTen(kh.tenDn),
    items,
    lienHe: { ten: ten(idPhuTrach) ?? '', sdt: await caiDatChu(tx, 'SDTCongTy') },
    /** Web mới chưa có cổng khách; hệ cũ trả link app. */
    congKhach: '',
  };
}
