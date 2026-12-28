/**
 * Golden K35: so hệ mới với kết quả do **mã cũ** sinh ra (`tools/legacy/golden-zns/sinh.mjs`, chạy
 * `ZaloZNS.js` nguyên văn trong `node:vm`). Test chỉ đọc file JSONL nên chạy được ở CI.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu vector giữ hình dạng của hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ma_enum, nhan_enum } from './enum-nghiep-vu.js';
import { LoiNghiepVu } from './loi.js';
import {
  da_dung_zns,
  doc_cau_hinh_zns,
  du_lieu_chien_dich,
  du_lieu_mau_zns,
  kiem_gui_zns,
  kiem_thao_tac_chien_dich,
  loc_nguoi_nhan_zns,
  muc_canh_bao_zns,
  thong_bao_canh_bao_zns,
  type BoLocZns,
  type HanhDongChienDich,
  type KhachZns,
  type TinZns,
  type TrangThaiChienDich,
} from './zns.js';

const vectors: any[] = readFileSync(
  new URL('../../../docs/input/golden/zns/vector.jsonl', import.meta.url),
  'utf8',
)
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => JSON.parse(l));
const theo = (ham: string) => vectors.filter((v) => v.ham === ham);

/** Mặc định tiền của hệ cũ. Hệ mới mặc định 0 (cố ý khác), nên golden tự khai để so đúng quy tắc. */
const TIEN_HE_CU = {
  ZNS_NganSach: 1_000_000,
  ZNS_TuDong: 300_000,
  ZNS_ChienDich: 700_000,
  ZNS_TranNgay: 100_000,
};
const HOM_NAY = '2026-12-26';
const luc = (v: any) => new Date(`${HOM_NAY}T${v.gio}:00+07:00`);
const thoi_diem = (s: string) => new Date(`${s.replace(' ', 'T')}+07:00`);

const tin = (g: any): TinZns => ({
  luc: thoi_diem(g.ThoiGian),
  nguon: g.Nguon === 'chienDich' ? 'chien_dich' : 'tu_dong',
  trang_thai: ma_enum('TT_ZNS_GUI', g.TrangThai) as TinZns['trang_thai'],
  don_gia: g.DonGia,
  khach_id: g.MaKH || null,
  mau_id: String(g.TemplateID),
  loai_tin: g.KetQua || null,
  qua_oa: false,
});

describe('golden: kiểm trước mỗi tin (zns_allow_)', () => {
  it.each(theo('zns_allow_'))('$id', (v) => {
    const cau_hinh = doc_cau_hinh_zns({ ...TIEN_HE_CU, ...v.du_lieu.CaiDat });
    const ds = v.du_lieu.ZNS_Gui.map(tin);
    const m = v.du_lieu.ZNS_Mau.find((x: any) => x.TemplateID === v.args.tid);
    const r = kiem_gui_zns({
      nguon: v.args.nguon === 'chienDich' ? 'chien_dich' : 'tu_dong',
      khach_id: v.args.maKH,
      template_id: v.args.tid,
      mau: { template_id: m.TemplateID, don_gia: m.DonGia, chi_chien_dich: !!m.ChiChienDich },
      gap: v.args.gap,
      cau_hinh,
      da_dung: da_dung_zns(ds, luc(v)),
      tin_cua_khach: ds,
      now: luc(v),
    });
    if (r.duoc) expect({ ok: true, gia: r.gia }).toEqual(v.ket_qua);
    else {
      expect({ ok: false, loi: r.thong_bao, ...(r.hoan ? { hoan: true } : {}) }).toEqual(v.ket_qua);
    }
  });
});

describe('golden: đã dùng và cảnh báo', () => {
  it.each(theo('zns_spent_'))('$id', (v) => {
    const sp = da_dung_zns(v.du_lieu.ZNS_Gui.map(tin), luc(v));
    expect({
      thang: sp.thang,
      tuDong: sp.tu_dong,
      chienDich: sp.chien_dich,
      ngay: sp.ngay,
      tin: sp.so_tin,
    }).toEqual(v.ket_qua);
  });

  it.each(theo('zns_warn_'))('$id', (v) => {
    const c = doc_cau_hinh_zns(TIEN_HE_CU);
    const cb = muc_canh_bao_zns(v.args.dung, c, v.args.da_bao);
    expect(cb && thong_bao_canh_bao_zns(cb, v.args.dung, c.ngan_sach, '2026-12')).toEqual(
      v.ket_qua,
    );
  });
});

describe('golden: bộ lọc người nhận (zns_targets_)', () => {
  it.each(theo('zns_targets_'))('$id', (v) => {
    const d = v.du_lieu;
    const khach: KhachZns[] = d.KhachHang.map((k: any) => ({
      id: k.MaKH,
      trang_thai: ma_enum('TT_KH', k.TrangThai)!,
      loai_kh: k.LoaiKH || null,
      nv_id: k.NV_PhuTrach || null,
      mst: k.MST,
      sdt: k.SDT,
      co_dich_vu_ke_toan: d.KeToan.includes(k.MaKH),
      tu_choi: k.ZNS_TuChoi === 'Có',
      nhan_chien_dich_luc:
        d.ZNS_Gui.filter(
          (g: any) => g.MaKH === k.MaKH && g.Nguon === 'chienDich' && g.TrangThai === 'Thành công',
        )
          .map((g: any) => thoi_diem(g.ThoiGian))
          .sort((a: Date, b: Date) => b.getTime() - a.getTime())[0] ?? null,
      no_qua_han: d.CongNo.some((n: any) => n.MaKH === k.MaKH && n.ConLai > 0 && n.HanTT < HOM_NAY),
      lien_he: d.LienHe.filter((l: any) => l.MaKH === k.MaKH).map((l: any) => ({
        sdt: l.lh.SDT,
        la_chinh: !!l.main,
        zalo_uid: l.lh.ZaloUID || null,
        zalo_tuong_tac_cuoi: l.lh.ZaloTuongTacCuoi ? thoi_diem(l.lh.ZaloTuongTacCuoi) : null,
      })),
    }));
    const f = v.args.BoLoc;
    const loc: BoLocZns = {
      trang_thai: f.trangThai?.map((x: string) => ma_enum('TT_KH', x)!),
      ke_toan: f.keToan,
      loai_kh: f.loaiKH,
      nv_id: f.nv,
      co_mst: f.mst,
      khong_nhan_ngay: f.khongNhanNgay,
      bo_no_qua_han: f.boNoQuaHan,
      oa_mien_phi: f.oaMienPhi,
    };
    const r = loc_nguoi_nhan_zns(khach, loc, { now: luc(v), zalo_bat: true });
    const st = r.thong_ke;
    expect({
      st: {
        khop: st.khop,
        khongSDT: st.khong_sdt,
        loaiTru: st.loai_tru,
        oa: st.oa,
        zns: st.zns,
      },
      list: r.danh_sach.map((x) =>
        x.uid ? { MaKH: x.khach_id, oa: x.uid } : { MaKH: x.khach_id, phone: x.sdt },
      ),
    }).toEqual(v.ket_qua);
  });
});

describe('golden: tham số mẫu', () => {
  it.each(theo('zns_data_'))('$id', (v) => {
    expect(du_lieu_mau_zns(v.args.map, v.args.vars)).toEqual(v.ket_qua);
  });

  it.each(theo('zns_cdPreview_'))('$id', (v) => {
    const k = v.du_lieu.KhachHang[0];
    const r = du_lieu_chien_dich(JSON.parse(v.du_lieu.ZNS_Mau[0].Map), v.args.ThamSo, {
      TenKH: k.TenDN,
      MaKH: k.MaKH,
      MST: k.MST,
      Ngay: '26/12/2026',
    });
    // Hệ cũ chèn chữ báo chưa nhập vào bản xem trước; hệ mới để trống, web tự đánh dấu theo `thieu`.
    const data = Object.fromEntries(
      Object.entries(r.du_lieu).map(([p, x]) => [p, x || '⚠ (chưa nhập)']),
    );
    expect({ thieu: r.thieu, data }).toEqual(v.ket_qua);
  });
});

describe('golden: trạng thái chiến dịch (zns_cdAct_)', () => {
  const HANH_DONG: Record<string, HanhDongChienDich> = {
    guiDuyet: 'gui_duyet',
    duyet: 'duyet',
    tuChoi: 'tu_choi',
    dung: 'dung',
    tiepTuc: 'tiep_tuc',
    xoa: 'xoa',
  };
  const QUYEN: Record<string, string[]> = {
    'quan-ly': ['ZNS_CD', 'ZNS_DUYET'],
    'chi-tao': ['ZNS_CD'],
    'chi-duyet': ['ZNS_DUYET'],
    admin: ['ZNS_CD', 'ZNS_DUYET'],
  };

  it.each(theo('zns_cdAct_'))('$id', (v) => {
    let ket_qua: unknown;
    try {
      const sang = kiem_thao_tac_chien_dich({
        hanh_dong: HANH_DONG[v.args.act]!,
        trang_thai: ma_enum(
          'TT_ZNS_CD',
          v.du_lieu.ZNS_ChienDich[0].TrangThai,
        ) as TrangThaiChienDich,
        co_quyen: (q) => QUYEN[v.args.nguoi]!.includes(q),
        la_nguoi_tao: v.args.tu_tao,
        la_admin: v.args.nguoi === 'admin',
      });
      ket_qua = { trang_thai: sang && nhan_enum('TT_ZNS_CD', sang) };
    } catch (e) {
      if (!(e instanceof LoiNghiepVu)) throw e;
      ket_qua = { loi: e.message };
    }
    expect(ket_qua).toEqual(v.ket_qua);
  });
});
