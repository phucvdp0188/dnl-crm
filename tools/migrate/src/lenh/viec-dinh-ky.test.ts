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
    expect(cfg!.so).toMatchObject({ w_cl: 15, ql_rieng: 40, ngay_ct: 10, pmkt_mau: 'M04' });
    expect(cfg!.so).not.toHaveProperty('wCL');
    expect(cfg!.so).not.toHaveProperty('chiKhach');
  });

  it('Q11: cấu hình Bảng việc lưu bản đã mở rộng như bv_cfg_', () => {
    const [cfg] = bang(kq, 'sys.cau_hinh_bang_viec');
    // Nhóm khai trong JSON trước, nhóm gốc còn thiếu nối sau.
    expect((cfg!.nhom as { id: string }[]).map((g) => g.id)).toEqual([
      'thue',
      'pmkt',
      'bhxh',
      'ct',
      'phi',
      'tb',
      'ps',
    ]);
    const cot = cfg!.cot as { id: string; loai: string; mau: string[] }[];
    for (const id of ['ct', 'hd', 'phi', 'tb', 'ps']) {
      expect(cot.find((c) => c.id === id)?.loai, id).toBe(id);
    }
    expect(cot.find((c) => c.id === 'c1')!.mau).toEqual(['M02', 'M05']);
    // Mẫu chưa xếp cột được tự gom: mỗi mẫu có chu kỳ thuộc tối đa một cột.
    const da_xep = cot.flatMap((c) => c.mau);
    expect(new Set(da_xep).size).toBe(da_xep.length);
    expect(cot.some((c) => c.id.startsWith('mau:'))).toBe(true);
    expect((cfg!.buoc as unknown[]).length).toBe(14);
    expect((cfg!.duyet_muc as unknown[]).length).toBe(5);
    expect(cfg!.ghi_chu).toContain('đã mở rộng');
  });

  it('không có cài đặt hoặc JSON hỏng: lưu mặc định của hệ cũ, có cảnh báo; khóa lạ ghi thông tin', () => {
    const doi = (gia_tri: string | null) => {
      const s = sheets();
      const dm = dong_cua(s, 'CH_DanhMuc');
      const i = dm.findIndex((d) => d.GiaTri!.startsWith('BangViec_CauHinh='));
      if (gia_tri === null) dm.splice(i, 1);
      else dm[i]!.GiaTri = `BangViec_CauHinh=${gia_tri}`;
      return transform(s, new Map());
    };
    const mat = doi(null);
    const [a] = bang(mat, 'sys.cau_hinh_bang_viec');
    expect((a!.nhom as unknown[]).length).toBe(7);
    expect(a!.so).toMatchObject({ w_cl: 15, pmkt_mau: 'M04', pmkt_tu: '' });
    expect(a!.ghi_chu).toContain('không có cài đặt');
    expect(mat.issues.ds.some((i) => i.ma_loi === 'thieu_cau_hinh')).toBe(true);

    const hong = doi('{khong phai json');
    expect(bang(hong, 'sys.cau_hinh_bang_viec')).toHaveLength(1);
    expect(hong.issues.ds.some((i) => i.ma_loi === 'json_loi')).toBe(true);

    const la = doi('{"wCL":20,"nhom":[],"khoaMoi":1}');
    expect(bang(la, 'sys.cau_hinh_bang_viec')[0]!.so).toMatchObject({ w_cl: 20 });
    expect(la.issues.ds.find((i) => i.ma_loi === 'khoa_la')).toMatchObject({
      muc_do: 'thong_tin',
      gia_tri: 'khoaMoi',
    });

    // JSON hợp lệ nhưng sai hình dạng: không làm transform chết; bỏ đúng khóa sai, giữ khóa đúng.
    const sai = doi(
      JSON.stringify({
        wCL: 30,
        cot: {},
        nhom: [1],
        buoc: [{ t: 'Bước', lv: 'abc' }],
        duyetMuc: 'abc',
        pmktMau: 4,
        chiKhach: 'M09',
      }),
    );
    const [c] = bang(sai, 'sys.cau_hinh_bang_viec');
    expect(c!.so).toMatchObject({ w_cl: 30 });
    expect((c!.nhom as unknown[]).length).toBe(7);
    expect((c!.buoc as unknown[]).length).toBe(14);
    expect((c!.duyet_muc as unknown[]).length).toBe(5);
    expect(
      sai.issues.ds
        .filter((i) => i.ma_loi === 'sai_hinh_dang')
        .map((i) => i.gia_tri)
        .sort(),
    ).toEqual(['buoc', 'chiKhach', 'cot', 'duyetMuc', 'nhom', 'pmktMau']);
    expect(sai.issues.ds.filter((i) => i.muc_do === 'loi' && i.cot === 'BangViec_CauHinh')).toEqual(
      [],
    );
    // Phần tử `cot` sai (mau không phải mảng) cũng bỏ cả khóa.
    const cot_sai = doi('{"cot":[{"id":"c1","mau":"M02"}]}');
    expect(bang(cot_sai, 'sys.cau_hinh_bang_viec')).toHaveLength(1);
    expect(cot_sai.issues.ds.some((i) => i.ma_loi === 'sai_hinh_dang' && i.gia_tri === 'cot')).toBe(
      true,
    );
  });

  it('quy trình đọc ô cũ như bc_rule_ (doc_quy_trinh_cu)', () => {
    const s = sheets();
    dong_cua(s, 'CH_QuyTrinhDuyet').push(
      trong('CH_QuyTrinhDuyet', {
        ID: 'QT999',
        LoaiBC: 'Loại thử',
        TinhTrangPS: 'Tất cả',
        DuyetTN: 'Không',
        DuyetGD: 'có',
        DuyetKH: '',
        XacNhanSauNop: 'Không',
        NopCQ: 'Không',
        ChoChapNhan: 'Có',
        BatBuocFile: '',
      }),
    );
    expect(theo_ma(bang(transform(s, new Map()), 'sys.quy_trinh_duyet'), 'QT999')).toMatchObject({
      duyet_tn: true,
      duyet_gd: false,
      duyet_kh: true,
      xac_nhan_sau_nop: false,
      nop_cq: false,
      cho_chap_nhan: false,
      bat_buoc_file: true,
    });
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

  it('chiKhach không còn khách nào: tắt mẫu thay vì áp dụng mọi khách', () => {
    const s = sheets();
    const c = dong_cua(s, 'CH_DanhMuc').find((d) => d.GiaTri!.startsWith('BangViec_CauHinh='))!;
    const cfg = JSON.parse(c.GiaTri!.slice(c.GiaTri!.indexOf('=') + 1)) as {
      chiKhach: Record<string, string[]>;
    };
    cfg.chiKhach.M09 = ['KH999998', 'KH999999'];
    c.GiaTri = `BangViec_CauHinh=${JSON.stringify(cfg)}`;
    const k = transform(s, new Map());
    expect(theo_ma(bang(k, 'ops.mau_cong_viec'), 'M09')).toMatchObject({
      chi_khach: null,
      kich_hoat: false,
    });
    expect(k.issues.ds.some((i) => i.ma_loi === 'chi_khach_rong')).toBe(true);
  });

  it('cờ trống: phiếu nháp theo quy trình, phiếu đã gửi đọc như hệ cũ', () => {
    const s = sheets();
    const [nhap, gui, khong_nop] = dong_cua(s, 'BaoCao');
    for (const b of [nhap!, gui!, khong_nop!]) {
      Object.assign(b, { LoaiBC: 'Loại chưa cấu hình', CanDuyetGD: '', CanDuyetKH: '' });
      Object.assign(b, {
        CanXacNhan: '',
        CanNopCQ: '',
        CanChapNhan: '',
        TrangThai: 'Chờ TN duyệt',
      });
    }
    nhap!.TrangThai = 'Nháp';
    khong_nop!.CanNopCQ = 'Không';
    const ds = bang(transform(s, new Map()), 'ops.bao_cao');
    expect(theo_ma(ds, nhap!.MaBC!)).toMatchObject({ can_duyet_kh: true, can_xac_nhan: true });
    expect(theo_ma(ds, gui!.MaBC!)).toMatchObject({
      can_duyet_gd: false,
      can_duyet_kh: false,
      can_nop_cq: true,
      can_chap_nhan: true,
      can_xac_nhan: true,
    });
    expect(theo_ma(ds, khong_nop!.MaBC!)).toMatchObject({
      can_chap_nhan: false,
      can_xac_nhan: false,
    });
  });

  it('khóa sổ, thông tin PMKT trùng giữ dòng cuối; chứng từ trùng ưu tiên đã nhận', () => {
    const s = sheets();
    const ks = dong_cua(s, 'PMKT_KhoaSo');
    ks.unshift({ ...ks[0]!, ID: 'KS999999', TrangThai: 'Đã mở khóa' });
    const tt = dong_cua(s, 'PMKT_ThongTin');
    tt.push({ ...tt[0]!, ID: 'TT999999' });
    const ct = dong_cua(s, 'HoSoChungTu');
    Object.assign(ct[0]!, { TrangThai: 'Chưa nhận', LinkFile: 'https://example.com/a' });
    ct.push({ ...ct[0]!, ID: 'CT999999', TrangThai: 'Đã nhận', LinkFile: '' });
    const k = transform(s, new Map());
    const co = (ten: string, ma: string) => bang(k, ten).some((b) => b.code === ma);
    expect(co('ops.khoa_so', 'KS999999')).toBe(false);
    expect(co('ops.khoa_so', ks[1]!.ID!)).toBe(true);
    expect(co('ops.pmkt_thong_tin', 'TT999999')).toBe(true);
    expect(co('ops.pmkt_thong_tin', tt[0]!.ID!)).toBe(false);
    expect(co('ops.ho_so_chung_tu', 'CT999999')).toBe(true);
    expect(co('ops.ho_so_chung_tu', ct[0]!.ID!)).toBe(false);
  });

  it('việc định kỳ trùng: việc còn sống giữ liên kết mẫu, việc đã hủy thì gỡ', () => {
    const s = sheets();
    const cv = dong_cua(s, 'CongViec');
    const goc = cv.find((v) => v.Loai === 'Định kỳ' && v.MaMau && v.Ky)!;
    goc.TrangThai = 'Hủy';
    cv.push({ ...goc, MaCV: 'CV999999', TrangThai: 'Đang làm', MaBC: '', MaNo: '' });
    const ds = bang(transform(s, new Map()), 'ops.cong_viec');
    expect(theo_ma(ds, 'CV999999').mau_cong_viec_id).toBeTruthy();
    expect(theo_ma(ds, goc.MaCV!).mau_cong_viec_id).toBeNull();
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
