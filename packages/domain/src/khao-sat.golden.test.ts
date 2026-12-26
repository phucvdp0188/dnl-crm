/**
 * Golden K28: so hệ mới với kết quả do **mã cũ** sinh ra (`tools/legacy/golden-khao-sat/sinh.mjs`, chạy
 * `Manage.js`, `Portal.js` nguyên văn trong `node:vm`). Test chỉ đọc file JSONL nên chạy được ở CI.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu vector giữ hình dạng của hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ma_enum } from './enum-nghiep-vu.js';
import {
  chon_khao_sat_tu_dong,
  dien_thu_khao_sat,
  doc_cau_hinh_khao_sat,
  khao_sat_thap,
  thong_ke_khao_sat,
} from './khao-sat.js';

const vectors: any[] = readFileSync(
  new URL('../../../docs/input/golden/khao-sat/vector.jsonl', import.meta.url),
  'utf8',
)
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => JSON.parse(l));
const theo = (ham: string) => vectors.filter((v) => v.ham === ham);
const cfg = (v: any) => doc_cau_hinh_khao_sat(v.du_lieu.CaiDat?.KhaoSat_CauHinh);
const loai = (s: string) => ma_enum('LOAI_KS', s) as 'sau_ho_so' | 'dinh_ky';
const theo_khoa = (a: { ten: string }, b: { ten: string }) => a.ten.localeCompare(b.ten);

describe('golden: tự gửi khảo sát', () => {
  for (const v of theo('ks_daily_')) {
    it(v.id, () => {
      const d = v.du_lieu;
      const nhom_kt = new Set(
        d.CH_DichVu.filter((x: any) => x.NhomDV === 'Kế toán').map((x: any) => x.MaDV),
      );
      const ra = chon_khao_sat_tu_dong({
        hom_nay: '2026-12-26',
        cfg: cfg(v),
        da_co: d.KhaoSat.map((k: any) => ({
          khach: k.MaKH,
          loai: loai(k.Loai),
          nguon: k.Nguon,
          ngay: String(k.NgayGui).slice(0, 10) || null,
        })),
        du_an: d.DuAn.filter((x: any) => x.TrangThai === 'Hoàn thành').map((x: any) => ({
          ma: x.MaDA,
          khach: x.MaKH,
          ngay_ket_thuc: x.NgayKetThuc || null,
        })),
        khach: d.KhachHang.map((k: any) => ({
          id: k.MaKH,
          dang_hop_tac: k.TrangThai === 'Đang hợp tác',
          dich_vu_ke_toan: d.KH_DichVu.filter(
            (s: any) => s.MaKH === k.MaKH && nhom_kt.has(s.MaDV),
          ).map((s: any) => ({
            tam_dung: s.TrangThai === 'Tạm dừng',
            tu_ngay: s.TuNgay || null,
            den_ngay: s.DenNgay || null,
          })),
        })),
      });
      expect(ra).toEqual(v.ket_qua.map((x: any) => ({ ...x, loai: loai(x.loai) })));
    });
  }
});

describe('golden: điểm thấp', () => {
  for (const v of theo('ks_answer_')) {
    it(v.id, () => {
      const nps = v.args.nps === '' ? null : v.args.nps;
      expect(khao_sat_thap(v.args.diem, nps, cfg(v))).toBe(v.ket_qua.thap);
    });
  }
});

describe('golden: thống kê', () => {
  for (const v of theo('ks_list_')) {
    it(v.id, () => {
      const so = (x: unknown) => (x === '' || x === undefined ? null : Number(x));
      const r = thong_ke_khao_sat(
        v.du_lieu.KhaoSat.map((k: any) => ({
          diem: so(k.Diem),
          nps: so(k.NPS),
          tieu_chi: JSON.parse(k.TieuChi ?? '{}'),
          trang_thai: ma_enum('TT_KS', k.TrangThai)!,
        })),
      );
      const cu = v.ket_qua;
      expect({ ...r, tieu_chi: [...r.tieu_chi].sort(theo_khoa) }).toEqual({
        gui: cu.gui,
        tra_loi: cu.traLoi,
        ty_le_tra_loi: cu.tyLeTraLoi,
        diem_tb: cu.diemTB || null,
        nps: cu.nps,
        can_xu_ly: cu.canXuLy,
        tieu_chi: [...cu.tieuChi].sort(theo_khoa),
      });
    });
  }
});

describe('golden: thư mời', () => {
  for (const v of theo('ks_mail_')) {
    it(v.id, () => {
      const r = dien_thu_khao_sat(cfg(v), {
        loai: loai(v.args.Loai),
        nguon: v.args.Nguon,
        ten_khach: v.du_lieu.KhachHang[0].TenDN,
        ten_cong_ty: v.du_lieu.CaiDat.TenCongTy,
      });
      expect(r.tieu_de).toBe(v.ket_qua.tieuDe);
      expect(r.loi_moi.replace(/\n/g, ' ')).toBe(v.ket_qua.loiMoi);
    });
  }
});
