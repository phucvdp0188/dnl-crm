/**
 * `ThongBaoKhachService.gui` (ADR-010 mục 4.4; `ZaloKH.js:zlkh_notify_`): đọc người liên hệ và bảng kênh, lập kế
 * hoạch bằng hàm thuần, xếp **bước đầu** vào `sys.tin_di` trong transaction của nghiệp vụ. Không gọi mạng. Bước dự
 * phòng do `nhom-tin.ts` xếp khi thấy bước trước hỏng. Là hàm thường để `jobs:daily` (CLI) dùng được.
 */
import { randomUUID } from 'node:crypto';
import {
  chuan_loai_tin,
  du_lieu_mau_zns,
  email_theo_ket_qua,
  ke_hoach_gui,
  ma_theo_doi_zns,
  type DauVaoGui,
  type NguoiNhanTin,
  type NguoiZalo,
} from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { caiDatChu } from '../../common/du-lieu.js';
import type { DbOrTx } from '../../db/client.js';
import { nhomTin, tinDi } from '../../db/schema/index.js';
import type { EmailSender } from '../email/email-sender.js';
import { dung_thu } from '../email/mau-thu.js';
import { xepTin } from '../hang-doi/xep-tin.js';
import { xepTinZalo } from '../zalo/xep-tin-zalo.js';
import { docCauHinhZns, docMau, ghepCuaMau, khoaNganSach } from '../zns/so-zns.js';
import { docCauHinhGui } from './cau-hinh.js';
import { docNguoiLienHe } from './nguoi-lien-he.js';
import { HAN_EMAIL_MS, HAN_ZALO_MS, tienNhom, type DuPhong } from './nhom-tin.js';

export interface GuiKhach {
  khachId: string;
  /** Khóa của bảng kênh (`chat`, `thanhToan`…). */
  loai: string;
  noiDung: string;
  url?: string;
  nut?: string;
  /** Thư hiện `url` thành nút `nut` thay vì dòng link trần. */
  thuCoNut?: boolean;
  tieuDeThu: string;
  replyTo?: string;
  /** Zalo bật và OA đã kết nối. */
  zalo: boolean;
  /** null: kênh email tắt. */
  email: EmailSender | null;
  doiTuong?: 'fin.nhac_no';
  doiTuongId?: string;
  createdBy?: string | null;
  now?: Date;
}

export interface KetQuaGuiKhach {
  /** null: không kênh nào gửi được, không có gì được ghi. */
  nhom_id: string | null;
  tin_zalo: number;
  zns: boolean;
  /** Số địa chỉ email xếp ngay. */
  email: number;
  /** Người đã liên kết nhưng cửa sổ Zalo đóng. */
  khong_gui_zalo: string[];
}

/** Biến `ke_hoach_gui` không điền: MST từ hồ sơ, các trường còn lại để trống (`zns_auto_`). */
function dienThem(du_lieu: Readonly<Record<string, string>>, mst: string | null) {
  return du_lieu_mau_zns(du_lieu, {
    MST: mst ?? '',
    TenLH: '',
    SoTien: '',
    HanTT: '',
    MaHD: '',
    GiaTri: '',
  });
}

const gonNguoi = (ct: NguoiNhanTin): NguoiNhanTin => ({ ...ct, zalo_tuong_tac_cuoi: null });

export async function guiChoKhach(tx: DbOrTx, p: GuiKhach): Promise<KetQuaGuiKhach> {
  const khong: KetQuaGuiKhach = {
    nhom_id: null,
    tin_zalo: 0,
    zns: false,
    email: 0,
    khong_gui_zalo: [],
  };
  const lh = await docNguoiLienHe(tx, p.khachId);
  if (!lh) return khong;
  const cfg = await docCauHinhGui(tx);
  const now = p.now ?? new Date();
  const k = lh.khach;
  const cu: NguoiZalo | null = k.zaloUid
    ? { ten: k.tenDn ?? '', zalo_uid: k.zaloUid, zalo_tuong_tac_cuoi: k.zaloTuongTacCuoi }
    : null;
  const loai = chuan_loai_tin(p.loai);
  // Mẫu ZNS tự động: mẫu của loại tin, không có thì mẫu chung (`zns_auto_`).
  const mauId = p.zalo ? (await docCauHinhZns(tx)).loai_mau[loai]?.mau || cfg.zns_mau : cfg.zns_mau;
  const ghep = p.zalo && mauId ? ghepCuaMau(await docMau(tx, mauId)) : {};
  const znsDuLieu = Object.keys(ghep).length ? ghep : cfg.zns_du_lieu;
  // Khóa ngân sách trước khi xếp tin nào, nếu nhóm này có thể phát ZNS.
  if (p.zalo && mauId && cfg.bang[loai].zns === 'loi') await khoaNganSach(tx);
  const dv: DauVaoGui = {
    loai,
    noi_dung: p.noiDung,
    ...(p.url ? { url: p.url } : {}),
    ...(p.nut ? { nut: p.nut } : {}),
    khach: { ma: k.code, ten: k.tenDn ?? '', sdt: k.sdt, email: k.email },
    lien_he: lh.nguoi,
    lien_ket_cu: cu,
    bang: cfg.bang,
    zalo_bat: p.zalo,
    zns: mauId ? { mau_id: mauId, du_lieu: znsDuLieu } : null,
    cho_phep_email: !!p.email,
    now,
    cua_so: cfg.cua_so,
  };
  const kh = ke_hoach_gui(dv);
  const khongGui = kh.khong_gui_zalo.map((x) => x.ten);
  const thu = p.email
    ? {
        tieu_de: p.tieuDeThu,
        ...dung_thu({
          ten_cong_ty: await caiDatChu(tx, 'TenCongTy'),
          ...(p.thuCoNut && p.url && p.nut
            ? { noi_dung: p.noiDung, nut: { chu: p.nut, url: p.url } }
            : { noi_dung: p.noiDung + (p.url ? `\n${p.url}` : '') }),
        }),
        ...(p.replyTo ? { reply_to: p.replyTo } : {}),
      }
    : null;

  const nhomId = randomUUID();
  const khoa = `nhom:${nhomId}`;
  const duPhong: DuPhong = {
    khoa,
    dv: {
      bang: dv.bang,
      cho_phep_email: !!p.email,
      khach: dv.khach,
      lien_he: lh.nguoi.map(gonNguoi),
    },
    kh: {
      loai: kh.loai,
      nguoi_nhan: kh.nguoi_nhan.map(gonNguoi),
      khong_gui_zalo: kh.khong_gui_zalo,
    },
    zns: kh.zns
      ? {
          ...kh.zns,
          du_lieu: dienThem(kh.zns.du_lieu, k.mst),
          tracking_id: ma_theo_doi_zns(k.code, now),
        }
      : null,
    thu,
  };
  await tx.insert(nhomTin).values({
    id: nhomId,
    khachHangId: k.id,
    loai: kh.loai,
    duPhong,
    doiTuong: p.doiTuong ?? null,
    doiTuongId: p.doiTuongId ?? null,
    createdBy: p.createdBy ?? null,
  });
  const chung = {
    nhomId,
    khachHangId: k.id,
    createdBy: p.createdBy ?? null,
    loai: kh.loai,
    doiTuong: 'sys.nhom_tin' as const,
    doiTuongId: nhomId,
  };
  for (const t of kh.tin_zalo) {
    await xepTinZalo(tx, {
      ...chung,
      den: t.uid,
      lienHeId: t.lien_he_id,
      noiDung: { text: t.noi_dung, ...(t.nut ? { nut: t.nut } : {}) },
      khoaTrung: `${khoa}:z:${t.uid}`,
      hetHanLuc: new Date(now.getTime() + HAN_ZALO_MS),
    });
  }
  if (thu && kh.email_khi === 'ngay') {
    const can = email_theo_ket_qua(dv, kh, { so_tin_ok: 0, zns_ok: false, lien_he_loi: [] });
    const den = can?.den.join(',') ?? '';
    const kiem = den ? p.email!.kiemNguoiNhan(den) : null;
    if (kiem?.ok) {
      await xepTin(tx, {
        ...chung,
        den,
        soNguoiNhan: kiem.so,
        noiDung: thu,
        khoaTrung: `${khoa}:e1`,
        hetHanLuc: new Date(now.getTime() + HAN_EMAIL_MS),
      });
    }
  }
  // Không có tin tư vấn nào thì không ai gọi lại nhóm: xếp ZNS hoặc email dự phòng ngay ở đây.
  if (!kh.tin_zalo.length) await tienNhom(tx, nhomId, undefined, now);
  const rows = await tx
    .select({ kenh: tinDi.kenh, so: tinDi.soNguoiNhan })
    .from(tinDi)
    .where(eq(tinDi.nhomId, nhomId));
  if (!rows.length) {
    await tx.delete(nhomTin).where(eq(nhomTin.id, nhomId));
    return { ...khong, khong_gui_zalo: khongGui };
  }
  return {
    nhom_id: nhomId,
    tin_zalo: rows.filter((r) => r.kenh === 'zalo_tu_van').length,
    zns: rows.some((r) => r.kenh === 'zns'),
    email: rows.filter((r) => r.kenh === 'email').reduce((a, r) => a + r.so, 0),
    khong_gui_zalo: khongGui,
  };
}
