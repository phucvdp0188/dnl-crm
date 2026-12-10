import { describe, expect, it } from 'vitest';
import type { Dong, Sheet } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';
import { sinh_du_lieu_gia } from './fake.js';
import { transform, type BanGhi } from './transform.js';

const bo = sinh_du_lieu_gia({ khach: 40, seed: 42 });
const sheets = (): Map<string, Sheet> =>
  new Map(
    [...bo.sheet].map(([ten, dong]) => [
      ten,
      {
        ten,
        cot: [...(TIEU_DE_SHEET[ten.replace(/_LT$/, '')] ?? [])],
        dong: structuredClone(dong),
      },
    ]),
  );
const dong_cua = (s: Map<string, Sheet>, ten: string) => s.get(ten)!.dong;
const trong = (ten: string, gia_tri: Dong): Dong => ({
  ...(Object.fromEntries(TIEU_DE_SHEET[ten]!.map((c) => [c, ''])) as Dong),
  ...gia_tri,
});
const bang = (kq: ReturnType<typeof transform>, ten: string): BanGhi[] => kq.bang.get(ten)!;
const theo_ma = (ds: BanGhi[], ma: string) => ds.find((b) => b.code === ma)!;

describe('transform việc định kỳ, báo cáo thuế', () => {
  const kq = transform(sheets(), new Map());

  it('dữ liệu giả sạch không sinh issue mức lỗi ở các sheet mới', () => {
    const loi = kq.issues.ds.filter(
      (i) => i.muc_do === 'loi' && /BaoCao|HoSo|PMKT|CH_|No(Thue|BaoHiem)|CV_/.test(i.bang),
    );
    expect(loi).toEqual([]);
  });

  it('việc ↔ phiếu nối hai chiều, mỗi (khách, mẫu, kỳ) định kỳ chỉ một việc', () => {
    const bc = new Map(bang(kq, 'ops.bao_cao').map((b) => [b.id, b]));
    const cv = bang(kq, 'ops.cong_viec');
    const noi = cv.filter((v) => v.bao_cao_id);
    expect(noi.length).toBeGreaterThan(0);
    for (const v of noi) expect(bc.get(v.bao_cao_id)!.cong_viec_id).toBe(v.id);
    const khoa = cv
      .filter((v) => v.loai === 'dinh_ky' && v.mau_cong_viec_id)
      .map((v) => [v.khach_hang_id, v.mau_cong_viec_id, v.ky].join('|'));
    expect(new Set(khoa).size).toBe(khoa.length);
  });

  it('Q7: mọi loại báo cáo có dòng "Tất cả"; phiếu không còn cờ trống', () => {
    const qt = bang(kq, 'sys.quy_trinh_duyet');
    const co = new Set(qt.filter((r) => r.tinh_trang_ps === 'tat_ca').map((r) => r.loai_bc));
    for (const b of bang(kq, 'ops.bao_cao')) {
      expect(co.has(b.loai_bc), String(b.loai_bc)).toBe(true);
      for (const c of ['can_duyet_gd', 'can_duyet_kh', 'can_xac_nhan', 'can_nop_cq']) {
        expect(typeof b[c], `${String(b.code)}.${c}`).toBe('boolean');
      }
    }
    const sinh = qt.filter((r) => String(r.code).startsWith('QT-MD-'));
    expect(sinh.length).toBe(kq.thong_ke.CH_QuyTrinhDuyet!.so_sinh);
    // `Reports.js:bc_rule_` khi không có dòng khớp: GĐ không duyệt, còn lại bật.
    for (const r of sinh) {
      expect(r).toMatchObject({ duyet_tn: true, duyet_gd: false, duyet_kh: true, nop_cq: true });
    }
    expect(theo_ma(qt, 'QT002')).toMatchObject({ duyet_gd: true, duyet_kh: true });
  });

  it('không chuyển token khách duyệt', () => {
    const goc = dong_cua(sheets(), 'BaoCao').filter((d) => d.KH_Token);
    expect(goc.length).toBeGreaterThan(0);
    expect(JSON.stringify(bang(kq, 'ops.bao_cao'))).not.toContain(goc[0]!.KH_Token!.slice(0, 40));
  });

  it('cấu hình mẫu việc và Bảng việc', () => {
    const mau = bang(kq, 'ops.mau_cong_viec');
    expect(mau.filter((m) => m.sinh_ho_so_chung_tu).map((m) => m.code)).toEqual(['M01']);
    expect((theo_ma(mau, 'M09').chi_khach as string[]).length).toBe(3);
    // Hai dòng lịch cùng mẫu: lấy dòng còn hiệu lực.
    const lich = bang(kq, 'ops.lich_nghia_vu');
    expect(theo_ma(mau, 'M05').lich_nghia_vu_id).toBe(theo_ma(lich, 'LN0002').id);
    expect(theo_ma(lich, 'LN0002').ngay).toEqual(['cuoi']);
    const [cfg] = bang(kq, 'sys.cau_hinh_bang_viec');
    expect(cfg!.tu_ky).toMatch(/^\d{4}-\d{2}$/);
    expect(cfg!.so).toMatchObject({ wCL: 15, pmktMau: 'M04' });
    expect(cfg!.so).not.toHaveProperty('chiKhach');
  });

  it('trùng khóa nghiệp vụ, hành động lạ, lịch thiếu căn cứ', () => {
    const s = sheets();
    const ct = dong_cua(s, 'HoSoChungTu');
    // Dòng trùng có file thắng dòng không file, dù mã lớn hơn.
    ct[0]!.LinkFile = '';
    ct.push({ ...ct[0]!, ID: 'CT999999', LinkFile: 'https://example.com/a' });
    const ls = dong_cua(s, 'BaoCao_LichSu');
    ls[0]!.HanhDong = 'Trả về (cấp 2)';
    ls[0]!.NoiDung = 'Sai số liệu';
    ls[1]!.HanhDong = 'Việc gì đó';
    dong_cua(s, 'CH_LichNam').push(
      trong('CH_LichNam', {
        ID: 'LN9999',
        Loai: 'Pháp luật',
        TenViec: 'Thiếu căn cứ',
        ChuKy: 'Một lần',
        Ngay: '31, 45, 05',
      }),
    );
    const k = transform(s, new Map());

    const sau = bang(k, 'ops.ho_so_chung_tu');
    expect(theo_ma(sau, 'CT999999')).toBeDefined();
    expect(sau.find((b) => b.code === ct[0]!.ID)).toBeUndefined();
    expect(k.thong_ke.HoSoChungTu!.so_bo).toBe(1);

    const nk = bang(k, 'ops.bao_cao_lich_su');
    expect(theo_ma(nk, ls[0]!.ID!)).toMatchObject({
      hanh_dong: 'tra_ve',
      noi_dung: 'Trả về (cấp 2) — Sai số liệu',
    });
    expect(theo_ma(nk, ls[1]!.ID!).hanh_dong).toBe('khac');
    expect(k.issues.ds.some((i) => i.ma_loi === 'hanh_dong_la' && i.muc_do === 'canh_bao')).toBe(
      true,
    );

    expect(theo_ma(bang(k, 'ops.lich_nghia_vu'), 'LN9999')).toMatchObject({
      can_cu: '(chưa ghi căn cứ)',
      nam_tu: 2026,
      ngay: ['31', '5'],
    });
  });

  it('CongViec.MaNo tách thành bảng nối, mã không có thì cảnh báo', () => {
    const s = sheets();
    const v = dong_cua(s, 'CongViec')[0]!;
    v.MaNo = 'NT000001, NB000001 NT999999';
    const k = transform(s, new Map());
    const id = theo_ma(bang(k, 'ops.cong_viec'), v.MaCV!).id;
    expect(
      bang(k, 'ops.cong_viec_khoan_no')
        .filter((x) => x.cong_viec_id === id)
        .map((x) => x.loai),
    ).toEqual(['thue', 'bao_hiem']);
    expect(k.issues.ds.some((i) => i.gia_tri === 'NT999999' && i.ma_loi === 'mo_coi')).toBe(true);
  });
});
