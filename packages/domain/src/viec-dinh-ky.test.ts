/** Phần không có hàm cũ để so bằng golden: hàm mới của S7-M2 và các nhánh biên. */
import { describe, expect, it } from 'vitest';
import {
  chuan_hoa_cau_hinh,
  cot_cua_mau,
  diem_bang_viec,
  kiem_cau_hinh,
  kiem_roi_cho_duyet,
  kiem_bot_buoc_checklist,
  kiem_sua_checklist,
  gui_duyet_viec,
  khach_can_chu_y,
  nguoi_da_lam_viec,
  nhom_toan_cong_ty,
  tong_hop_bang,
  phieu_khi_dong_viec,
  tai_khoan_doi_chieu,
  tick_doi_chieu,
  tra_lai_viec,
  ten_cot_tu_mau,
  tim_mau_pmkt,
  xac_nhan_viec,
  xep_loai_kpi,
  type MauChoBang,
  type PhieuCuaViec,
} from './bang-viec.js';
import {
  chon_quy_trinh,
  chot_co_quy_trinh,
  duoc_duyet_cap_2,
  duyet_bao_cao,
  nguoi_duyet_cap_1,
  phieu_dong_duoc_qua_bang_viec,
  QUY_TRINH_MAC_DINH,
  thao_tac_cho_phep,
  type CoQuyTrinh,
} from './bao-cao-thue.js';
import { kiem_khoa_so, ky_nhap_lieu_mac_dinh, mo_khoa_so } from './khoa-so.js';
import { canh_bao_lech_han, han_nop_to_khai, type DongLich } from './lich-nghia-vu.js';
import { MA_QUYEN, MA_QUYEN_BANG_VIEC_MOI } from './phan-quyen.js';
import {
  doan_danh_muc,
  doc_quy_tac_chung_tu,
  han_cua_ky,
  ky_va_han_cua_mau,
  loai_chung_tu_cua_khach,
  xet_buoc_nhap_lieu,
  BUOC_NHAP_LIEU_MAC_DINH,
  QUY_TAC_CHUNG_TU_MAC_DINH,
  type KhachSinhViec,
} from './viec-dinh-ky.js';

const KHONG_LE = new Set<string>();

const khach: KhachSinhViec = {
  ma: 'KH1',
  trang_thai: 'dang_hop_tac',
  ngay_bat_dau: null,
  ky_ke_khai_thue: 'thang',
  co_lao_dong: null,
  co_xnk: null,
  linh_vuc: 'dich_vu',
  nv_phu_trach: 'u1',
};

describe('hạn theo kỳ (Q2)', () => {
  it('mốc cộng tháng của mẫu năm là tháng sinh việc của năm sau', () => {
    const mau = { thang_sinh: 3, han_ngay: 31, han_cong_thang: 0 };
    expect(han_cua_ky(mau, '2026', KHONG_LE)).toBe('2027-03-31');
  });

  it('sinh đúng lịch hay sinh bù đều ra cùng một hạn', () => {
    const mau = {
      chu_ky: 'quy' as const,
      thang_sinh: null,
      ngay_sinh: 5,
      han_ngay: 30,
      han_cong_thang: 0,
    };
    const dung_lich = ky_va_han_cua_mau(mau, '2027-01-05', KHONG_LE)!;
    expect(dung_lich.han).toBe(han_cua_ky(mau, dung_lich.ky, KHONG_LE));
  });

  it('chu kỳ sự vụ không tự sinh', () => {
    const mau = {
      chu_ky: 'su_vu' as const,
      thang_sinh: null,
      ngay_sinh: null,
      han_ngay: null,
      han_cong_thang: null,
    };
    expect(ky_va_han_cua_mau(mau, '2026-12-10', KHONG_LE)).toBeNull();
  });
});

describe('chứng từ và bước nhập liệu', () => {
  it('chỉnh riêng "bỏ" thắng "thêm"', () => {
    const k = { ...khach, bo_chung_tu: { them: ['Bảng lương', 'Khác'], bo: ['Bảng lương'] } };
    expect(loai_chung_tu_cua_khach(k, ['Bảng lương', 'Khác', 'Tờ khai hải quan'])).toEqual([
      'Khác',
    ]);
  });

  it('cho biết lý do áp dụng bước', () => {
    const r = xet_buoc_nhap_lieu({
      buoc: BUOC_NHAP_LIEU_MAC_DINH,
      khach: { ...khach, nhap_lieu_rieng: { them: ['Tính giá thành'], bo: ['Lương nhân viên'] } },
      ky: null,
      tai_khoan: ['1121'],
    });
    const buoc = (t: string) => r.find((x) => x.t === t)!;
    expect(buoc('Tính giá thành')).toMatchObject({ ap_dung: true, rieng: 'them' });
    expect(buoc('Lương nhân viên')).toMatchObject({ ap_dung: false, rieng: 'bo' });
    expect(buoc('Hạch toán sổ phụ ngân hàng')).toMatchObject({
      ap_dung: true,
      theo_tai_khoan: true,
      rieng: null,
    });
    expect(buoc('Khấu hao tài sản cố định').theo_quy_tac).toBe(false);
  });

  it.each([
    ['Gia hạn chữ ký số', 'Chữ ký số'],
    ['Phát hành hóa đơn', 'Hóa đơn'],
    ['Báo tăng/giảm lao động', 'Bảo hiểm'],
    ['Tờ khai thuế', 'Thuế'],
    ['Báo cáo tài chính', 'Kế toán'],
    ['Đăng ký thay đổi', 'Pháp lý – ĐKKD'],
    ['Gọi khách', ''],
  ])('đoán danh mục: %s', (ten_viec, dm) => {
    expect(doan_danh_muc({ loai_bc: null, ten_viec })).toBe(dm);
  });
});

describe('cảnh báo lệch hạn (Q4)', () => {
  const dong: DongLich = {
    chu_ky: 'thang',
    thang: null,
    ngay: '20',
    khong_lui: false,
    nam_tu: null,
    nam_den: null,
  };

  it('khớp hạn thì không cảnh báo', () => {
    // 20/12/2026 là Chủ nhật.
    expect(canh_bao_lech_han('2026-12-21', dong, KHONG_LE)).toBeNull();
  });

  it('lệch thì nêu hạn theo lịch', () => {
    expect(canh_bao_lech_han('2026-12-25', dong, KHONG_LE)).toEqual({
      han_viec: '2026-12-25',
      han_lich: ['2026-12-21'],
    });
  });

  it('lịch không có hạn trong tháng đó thì bỏ qua', () => {
    expect(canh_bao_lech_han('2026-11-25', { ...dong, thang: '12' }, KHONG_LE)).toBeNull();
  });

  it('tờ khai thiếu dữ liệu trả chuỗi rỗng', () => {
    expect(han_nop_to_khai({ kieu: 'M', ky: 'sai' }, KHONG_LE)).toBe('');
  });
});

describe('cấu hình Bảng việc', () => {
  const mau: MauChoBang[] = [
    {
      ma: 'M1',
      ten_viec: 'Nhập liệu phần mềm kế toán hằng tháng',
      loai_bc: null,
      danh_muc: null,
      chu_ky: 'thang',
      kich_hoat: true,
    },
  ];

  it('cấu hình mặc định qua được kiểm tra', () => {
    expect(() => kiem_cau_hinh(chuan_hoa_cau_hinh({}, mau))).not.toThrow();
  });

  it('chuẩn hóa lại không đổi', () => {
    const c = chuan_hoa_cau_hinh({}, mau);
    expect(c.pmkt_mau).toBe('M1');
    expect(cot_cua_mau(c, 'M1')).toMatchObject({ ten: 'Nhập liệu PMKT', duyet: true });
    expect(cot_cua_mau(c, null)).toBeNull();
    expect(cot_cua_mau(c, 'khong-co')).toBeNull();
  });

  it('tên cột bỏ chữ chỉ chu kỳ', () => {
    expect(ten_cot_tu_mau('Tờ khai GTGT theo quý (mẫu 01) -')).toBe('Tờ khai GTGT');
    expect(tim_mau_pmkt([], 'M1')).toBeNull();
  });

  it('không nhóm nào có dữ liệu và không tính chất lượng thì 100 điểm', () => {
    const c = chuan_hoa_cau_hinh({ wCL: 0 }, mau);
    expect(diem_bang_viec({}, c, 100).diem).toBe(100);
  });

  it('chưa khai tài khoản thì không phải đối chiếu', () => {
    expect(tai_khoan_doi_chieu(null, '111')).toEqual([]);
  });

  it.each([
    [90, 'A'],
    [89.9, 'B'],
    [75, 'B'],
    [60, 'C'],
    [59.9, 'D'],
  ])('xếp loại %s → %s', (d, x) => expect(xep_loai_kpi(d)).toBe(x));
});

describe('không tự duyệt và Q8', () => {
  const phai_nop: CoQuyTrinh = {
    can_duyet_gd: false,
    can_duyet_kh: false,
    can_xac_nhan: false,
    can_nop_cq: true,
    can_chap_nhan: false,
  };
  const phieu: PhieuCuaViec = {
    trang_thai: 'cho_tn_duyet',
    co: chot_co_quy_trinh(QUY_TRINH_MAC_DINH),
    quy_trinh: QUY_TRINH_MAC_DINH,
    nguoi_lap: 'u1',
    co_quyen_duyet_c1: true,
  };
  const chung = {
    trang_thai: 'cho_duyet',
    nguoi_xem: 'u2',
    nguoi_thuc_hien: 'u1',
    nguoi_da_lam: ['u1'],
    co_quyen: true,
    trong_pham_vi: true,
    checklist: [] as { xong: boolean }[],
    tk_chua_doi_chieu: [] as string[],
    so_muc: 0,
    muc_da_tick: [],
    ngay_gui_duyet: null,
    luc: '2026-12-10 08:00:00',
    bao_cao: null,
  };

  it('chính người làm không xác nhận được dù đủ quyền', () => {
    expect(() => xac_nhan_viec({ ...chung, nguoi_xem: 'u1' })).toThrow('Không tự duyệt');
  });

  it.each([{ co_quyen: false }, { trong_pham_vi: false }])('thiếu %o thì chặn', (thieu) => {
    expect(() => xac_nhan_viec({ ...chung, ...thieu })).toThrow('không có quyền');
  });

  it('phiếu đã hoàn tất thì không đụng lại', () => {
    const r = xac_nhan_viec({
      ...chung,
      bao_cao: { ...phieu, trang_thai: 'hoan_tat', co: phai_nop },
    });
    expect(r).toMatchObject({ ngay_hoan_thanh: '2026-12-10', hoan_tat_bao_cao: false });
  });

  const co: CoQuyTrinh = chot_co_quy_trinh(QUY_TRINH_MAC_DINH);

  const bam_hoan_thanh = {
    ...chung,
    trang_thai: 'dang_lam',
    trang_thai_muon: 'hoan_thanh' as const,
    checklist: [],
    tk_chua_doi_chieu: [],
  };

  it('người duyệt bấm Hoàn thành cũng không đi vòng qua Q8', () => {
    expect(() =>
      gui_duyet_viec({
        ...bam_hoan_thanh,
        bao_cao: { ...phieu, trang_thai: 'da_duyet', co: phai_nop },
      }),
    ).toThrow('luồng Báo cáo');
  });

  it('người làm bấm Hoàn thành thì chỉ gửi duyệt, dù có quyền duyệt', () => {
    expect(gui_duyet_viec({ ...bam_hoan_thanh, trang_thai: 'dang_lam', nguoi_xem: 'u1' })).toBe(
      'gui_duyet',
    );
  });

  it('việc đã hoàn thành bấm Hoàn thành lại thì không đổi gì', () => {
    const r = gui_duyet_viec({
      ...bam_hoan_thanh,
      trang_thai: 'hoan_thanh',
      nguoi_xem: 'u1',
      bao_cao: null,
    });
    expect(r).toBe('giu_nguyen');
  });

  it('trả lại: bỏ cả người và giờ tick, tính lại tiến độ', () => {
    const tick = { xong: true, nguoi_tick: 'u1', luc: '2026-12-09T01:00:00Z' };
    const tra = {
      ...chung,
      ly_do: 'sai số',
      buoc_sai: [1],
      doi_chieu: {},
      tk_sai: [],
      so_lan_tra_lai: 0,
    };
    const r = tra_lai_viec({ ...tra, checklist: [tick, tick] });
    expect(r.checklist).toEqual([tick, { xong: false, nguoi_tick: null, luc: null }]);
    expect(r.tien_do).toBe(50);
    expect(tra_lai_viec({ ...tra, checklist: [] }).tien_do).toBeNull();
  });

  it('tick đối chiếu: không có quyền hoặc tháng đã khóa thì chặn', () => {
    const tick = {
      duoc_sua: true,
      ky: '2026-11',
      khoa: null,
      trang_thai_viec: 'dang_lam',
      can: ['111'],
      hien_tai: {},
      tai_khoan: '111',
      xong: true,
      nguoi: 'u1',
      luc: '2026-12-10 08:00:00',
    };
    expect(() => tick_doi_chieu({ ...tick, duoc_sua: false })).toThrow('không có quyền');
    expect(() =>
      tick_doi_chieu({ ...tick, khoa: { trang_thai: 'da_khoa', ngay_khoa: null } }),
    ).toThrow('đã khóa sổ');
  });

  it('phiếu đã gửi xét theo cờ chốt, phiếu nháp xét theo quy trình', () => {
    const quy_trinh = { ...QUY_TRINH_MAC_DINH, duyet_kh: true };
    expect(phieu_dong_duoc_qua_bang_viec({ trang_thai: 'cho_tn_duyet', co, quy_trinh })).toBe(true);
    expect(phieu_dong_duoc_qua_bang_viec({ trang_thai: 'nhap', co, quy_trinh })).toBe(false);
    expect(phieu_dong_duoc_qua_bang_viec({ trang_thai: 'hoan_tat', co, quy_trinh })).toBe(true);
  });

  it('quy trình dòng chung và người duyệt cấp 1', () => {
    const dong = { ...QUY_TRINH_MAC_DINH, loai_bc: 'A', tinh_trang_ps: null };
    expect(chon_quy_trinh([dong], 'A', 'co_phat_sinh')).toBe(dong);
    expect(nguoi_duyet_cap_1(null, null)).toBeNull();
  });
});

describe('điểm kiểm soát 2026-12-10', () => {
  const co = chot_co_quy_trinh(QUY_TRINH_MAC_DINH);
  const phieu: PhieuCuaViec = {
    trang_thai: 'cho_tn_duyet',
    co,
    quy_trinh: QUY_TRINH_MAC_DINH,
    nguoi_lap: 'u1',
    co_quyen_duyet_c1: true,
  };
  const xn = {
    trang_thai: 'cho_duyet',
    nguoi_xem: 'u2',
    nguoi_thuc_hien: 'u1',
    nguoi_da_lam: ['u1'],
    co_quyen: true,
    trong_pham_vi: true,
    checklist: [] as { xong: boolean }[],
    tk_chua_doi_chieu: [] as string[],
    so_muc: 0,
    muc_da_tick: [],
    ngay_gui_duyet: '2026-12-09 10:00:00',
    luc: '2026-12-10 08:00:00',
    bao_cao: phieu,
  };

  it('1: phiếu chờ trưởng nhóm, không còn bước sau, người khác lập thì hoàn tất cùng việc', () => {
    expect(xac_nhan_viec(xn).hoan_tat_bao_cao).toBe(true);
    expect(phieu_khi_dong_viec(null, 'u2')).toBe(false);
  });

  it.each([
    ['nhap', 'Nháp'],
    ['tra_ve', 'Trả về'],
    ['cho_gd_duyet', 'Chờ GĐ duyệt'],
    ['cho_ql_xac_nhan', 'Chờ QL xác nhận'],
  ] as const)('1: phiếu %s bị chặn', (tt, nhan) => {
    expect(() => xac_nhan_viec({ ...xn, bao_cao: { ...phieu, trang_thai: tt } })).toThrow(
      `đang ở bước "${nhan}"`,
    );
  });

  it.each([{ can_duyet_gd: true }, { can_xac_nhan: true }])(
    '1: phiếu chờ trưởng nhóm nhưng còn bước sau (%o) bị chặn',
    (them) => {
      expect(() => phieu_khi_dong_viec({ ...phieu, co: { ...co, ...them } }, 'u2')).toThrow(
        'còn bước duyệt sau',
      );
    },
  );

  it('1: phiếu do chính người xác nhận lập hoặc thiếu quyền duyệt cấp 1 thì chặn', () => {
    expect(() => phieu_khi_dong_viec({ ...phieu, nguoi_lap: 'u2' }, 'u2')).toThrow('chính bạn lập');
    expect(() => phieu_khi_dong_viec({ ...phieu, co_quyen_duyet_c1: false }, 'u2')).toThrow(
      'không có quyền duyệt phiếu',
    );
  });

  it('1: nhánh xác nhận trực tiếp cũng xét phiếu', () => {
    const bam = {
      ...xn,
      trang_thai: 'dang_lam',
      trang_thai_muon: 'hoan_thanh' as const,
      checklist: [],
      tk_chua_doi_chieu: [],
    };
    expect(gui_duyet_viec(bam)).toBe('xac_nhan_truc_tiep');
    expect(() => gui_duyet_viec({ ...bam, bao_cao: { ...phieu, trang_thai: 'nhap' } })).toThrow(
      'Nháp',
    );
  });

  it('2: người đã gửi duyệt, tick bước, tick đối chiếu đều không xác nhận được', () => {
    const da_lam = nguoi_da_lam_viec({
      nguoi_thuc_hien: 'u9',
      lich_su_duyet: [
        { hd: 'gui', at: '2026-12-01', u: 'u1' },
        { hd: 'tl', at: '2026-12-02', u: 'u2' },
      ],
      checklist: [{ nguoi_tick: 'u3' }, { nguoi_tick: null }],
      doi_chieu: { '111': { x: 1, u: 'u4' }, '112': { u: 'u5' } },
    });
    expect(da_lam.sort()).toEqual(['u1', 'u3', 'u4', 'u9']);
    for (const u of ['u1', 'u3', 'u4']) {
      expect(() =>
        xac_nhan_viec({ ...xn, nguoi_xem: u, nguoi_thuc_hien: 'u9', nguoi_da_lam: da_lam }),
      ).toThrow('đã làm hoặc đã gửi duyệt');
    }
    expect(
      xac_nhan_viec({ ...xn, nguoi_xem: 'u2', nguoi_thuc_hien: 'u9', nguoi_da_lam: da_lam })
        .trang_thai,
    ).toBe('hoan_thanh');
  });

  it('2: người duyệt đã làm bấm Hoàn thành thì chỉ gửi duyệt; vẫn trả lại được', () => {
    const bam = {
      ...xn,
      trang_thai: 'dang_lam',
      nguoi_da_lam: ['u1', 'u2'],
      trang_thai_muon: 'hoan_thanh' as const,
      checklist: [],
      tk_chua_doi_chieu: [],
      bao_cao: null,
    };
    expect(gui_duyet_viec(bam)).toBe('gui_duyet');
    const r = tra_lai_viec({
      ...xn,
      ly_do: 'sai',
      checklist: [],
      buoc_sai: [],
      doi_chieu: {},
      tk_sai: [],
      so_lan_tra_lai: 0,
    });
    expect(r.trang_thai).toBe('dang_lam');
  });

  it('2: người có thao tác trong nhật ký vẫn là người đã làm dù dấu tick đã mất', () => {
    const da_lam = nguoi_da_lam_viec({
      nguoi_thuc_hien: 'u9',
      lich_su_duyet: [],
      checklist: [{ nguoi_tick: null }],
      doi_chieu: {},
      tu_nhat_ky: ['u2', null],
    });
    expect(da_lam.sort()).toEqual(['u2', 'u9']);
    expect(() => xac_nhan_viec({ ...xn, nguoi_da_lam: da_lam, nguoi_thuc_hien: 'u9' })).toThrow(
      'đã làm hoặc đã gửi duyệt',
    );
  });

  it('xác nhận xét lại checklist và đối chiếu; đang chờ duyệt thì không sửa checklist', () => {
    expect(() => xac_nhan_viec({ ...xn, checklist: [{ xong: true }, { xong: false }] })).toThrow(
      'Còn 1 bước',
    );
    expect(() => xac_nhan_viec({ ...xn, tk_chua_doi_chieu: ['112'] })).toThrow(
      'Chưa đối chiếu 1 tài khoản',
    );
    expect(() => kiem_sua_checklist({ trang_thai: 'cho_duyet', can_xac_nhan: true })).toThrow(
      'nhờ quản lý Trả lại',
    );
    expect(() =>
      kiem_sua_checklist({ trang_thai: 'cho_duyet', can_xac_nhan: false }),
    ).not.toThrow();
    expect(() => kiem_sua_checklist({ trang_thai: 'dang_lam', can_xac_nhan: true })).not.toThrow();
    // Rời Chờ duyệt chỉ qua Xác nhận / Trả lại (review PR #48).
    expect(() => kiem_roi_cho_duyet({ trang_thai: 'cho_duyet', can_xac_nhan: true })).toThrow(
      'chỉ đổi trạng thái bằng Xác nhận hoặc Trả lại',
    );
    expect(() =>
      kiem_roi_cho_duyet({ trang_thai: 'cho_duyet', can_xac_nhan: false }),
    ).not.toThrow();
    expect(() => kiem_roi_cho_duyet({ trang_thai: 'dang_lam', can_xac_nhan: true })).not.toThrow();
  });

  it('2 (nới 2026-12-10): người chỉ từng được giao không còn là người đã làm', () => {
    const da_lam = nguoi_da_lam_viec({
      nguoi_thuc_hien: 'u9',
      lich_su_duyet: [],
      checklist: [],
      doi_chieu: {},
    });
    expect(da_lam).toEqual(['u9']);
    expect(
      xac_nhan_viec({ ...xn, nguoi_xem: 'u2', nguoi_thuc_hien: 'u9', nguoi_da_lam: da_lam })
        .trang_thai,
    ).toBe('hoan_thanh');
  });

  it('chỉ người duyệt bớt hoặc đổi tên bước checklist của việc cần xác nhận', () => {
    const p = { can_xac_nhan: true, cu: ['A', 'B'], la_nguoi_duyet: false };
    expect(() => kiem_bot_buoc_checklist({ ...p, moi: ['A'] })).toThrow('chỉ người duyệt');
    expect(() => kiem_bot_buoc_checklist({ ...p, moi: ['A', 'B2'] })).toThrow('(1 bước: B)');
    expect(() => kiem_bot_buoc_checklist({ ...p, moi: [] })).toThrow('2 bước');
    expect(() => kiem_bot_buoc_checklist({ ...p, cu: ['1', '2', '3', '4'], moi: [] })).toThrow(
      '1; 2; 3…',
    );
    // Thêm bước, đổi thứ tự: tự do.
    expect(() => kiem_bot_buoc_checklist({ ...p, moi: ['B', 'A', 'C'] })).not.toThrow();
    expect(() => kiem_bot_buoc_checklist({ ...p, la_nguoi_duyet: true, moi: [] })).not.toThrow();
    expect(() => kiem_bot_buoc_checklist({ ...p, can_xac_nhan: false, moi: [] })).not.toThrow();
  });

  it('người duyệt bấm Hoàn thành: phải đối chiếu đủ; việc đã chờ duyệt thì dùng Xác nhận', () => {
    const bam = {
      ...xn,
      trang_thai: 'dang_lam',
      trang_thai_muon: 'hoan_thanh' as const,
      bao_cao: null,
    };
    expect(() => gui_duyet_viec({ ...bam, tk_chua_doi_chieu: ['111'] })).toThrow('Chưa đối chiếu');
    expect(() => gui_duyet_viec({ ...bam, trang_thai: 'cho_duyet' })).toThrow('dùng Xác nhận');
    // Người làm bấm lại Hoàn thành khi đang chờ duyệt: không đổi gì.
    expect(gui_duyet_viec({ ...bam, trang_thai: 'cho_duyet', nguoi_xem: 'u1' })).toBe('giu_nguyen');
  });

  it('3: một người không duyệt cả hai cấp, kể cả quản trị', () => {
    expect(duoc_duyet_cap_2('u2', 'u2')).toBe(false);
    expect(duoc_duyet_cap_2('u2', null)).toBe(true);
    expect(duoc_duyet_cap_2('u3', 'u2')).toBe(true);
    const p = {
      trang_thai: 'cho_gd_duyet' as const,
      co: { ...co, can_duyet_gd: true },
      la_nguoi_lap: false,
      cho_tu_duyet: true,
      co_quyen: () => true,
      nguoi_xem: 'u2',
      nguoi_duyet_c1: 'u2',
      hom_nay: '2026-12-10',
    };
    expect(() => duyet_bao_cao(p)).toThrow('người khác duyệt cấp 2');
    expect(duyet_bao_cao({ ...p, nguoi_xem: 'u3' }).trang_thai).toBe('hoan_tat');
    const thao_tac = (da_duyet_cap_1: boolean) =>
      thao_tac_cho_phep({
        trang_thai: 'cho_gd_duyet',
        can_nop_cq: false,
        la_khach: false,
        la_nguoi_lap: false,
        cho_tu_duyet: true,
        da_duyet_cap_1,
        quyen: { lap: false, duyet_1: true, duyet_2: true, xac_nhan: false, khach_duyet: false },
      });
    expect(thao_tac(true)).toEqual(['reject']);
    expect(thao_tac(false)).toEqual(['approve', 'reject']);
  });
});

describe('khóa sổ: phạm vi', () => {
  const khoa = { trang_thai: 'da_khoa' as const, ngay_khoa: null };

  it('ngoài phạm vi thì không khóa, không mở', () => {
    expect(() =>
      kiem_khoa_so({ co_quyen: true, trong_pham_vi: false, khoa: null, trang_thai_viec: null }),
    ).toThrow('ngoài phạm vi');
    expect(() =>
      mo_khoa_so({
        co_quyen: true,
        trong_pham_vi: false,
        khoa,
        ly_do: 'x',
        trang_thai_viec: null,
      }),
    ).toThrow('ngoài phạm vi');
  });

  it('mở khóa khi không có việc thì chỉ ghi lý do', () => {
    const r = mo_khoa_so({
      co_quyen: true,
      trong_pham_vi: true,
      khoa,
      ly_do: ` ${'a'.repeat(400)} `,
      trang_thai_viec: null,
    });
    expect(r.viec).toBeNull();
    expect(r.ly_do).toHaveLength(300);
  });

  it('tháng 1 mặc định mở tháng 12 năm trước', () => {
    expect(ky_nhap_lieu_mac_dinh('2027-01-02')).toBe('2026-12');
  });
});

describe('quyền mới của Bảng việc (Q13)', () => {
  it('6 mã BV_* đã gộp vào MA_QUYEN, nhân viên và khách không có mã nào', () => {
    expect(MA_QUYEN_BANG_VIEC_MOI.map((q) => q.ma)).toEqual([
      'BV_DUYET',
      'BV_KHOASO',
      'BV_MOKHOA',
      'BV_XEMNHOM',
      'BV_CHOT',
      'BV_XEMCTY',
    ]);
    for (const q of MA_QUYEN_BANG_VIEC_MOI) {
      expect(MA_QUYEN).toContain(q.ma);
      expect([q.mac_dinh.NV, q.mac_dinh.KH]).toEqual(['Không', 'Không']);
    }
  });
});

describe('quy tắc chứng từ từ cài đặt (ct_rules_)', () => {
  it('ghi đè mặc định, đổi nhãn lĩnh vực và điều kiện sang mã', () => {
    const r = doc_quy_tac_chung_tu(
      JSON.stringify({
        'Bảng lương': { lv: [], dk: '' },
        'Sao kê': { lv: ['Dịch vụ'], dk: 'XNK' },
      }),
    );
    expect(r['Bảng lương']).toEqual({ lv: [], dk: '' });
    expect(r['Sao kê']).toEqual({ lv: ['dich_vu'], dk: 'xnk' });
    expect(r['Bảng chấm công']).toEqual({ lv: [], dk: 'ld' });
  });

  it('trống hoặc hỏng thì dùng mặc định', () => {
    for (const v of ['', null, '{', '1', 'null']) {
      expect(doc_quy_tac_chung_tu(v)).toEqual(QUY_TAC_CHUNG_TU_MAC_DINH);
    }
  });
});

describe('tổng hợp bảng, khách cần chú ý, toàn công ty', () => {
  const cot = [
    { id: 'ct', loai: 'ct' as const },
    { id: 'phi', loai: 'phi' as const },
    { id: 'gtgt', loai: 'mau' as const },
  ];
  const hang = [
    {
      ma_kh: 'KH1',
      ten: 'A',
      loai: 'kt' as const,
      xong: 0,
      tong: 3,
      nang_nhat: 'over7' as const,
      o: {
        ct: { st: 'over7' as const, xong: 1, tong: 3 },
        phi: { st: 'over' as const },
        gtgt: { st: 'soon' as const, ma_viec: 'CV1' },
      },
    },
    {
      ma_kh: 'KH2',
      ten: 'B',
      loai: 'kt' as const,
      xong: 2,
      tong: 2,
      nang_nhat: 'late' as const,
      o: { ct: { st: 'done' as const }, phi: { st: 'na' as const }, gtgt: { st: 'late' as const } },
    },
  ];

  it('tổng đầu bảng, tổng cột, việc cần làm ngay', () => {
    const t = tong_hop_bang(
      { hang, khac: [{ st: 'ret', ma_kh: 'KH9', cot: 'ps', ma_viec: 'CV9' }] },
      cot,
    );
    expect(t.tong).toEqual({ viec: 5, xong: 2, dung_han: 1, dang_lam: 1, qua_han: 2, ty_le: 50 });
    expect(t.cot).toEqual({
      ct: { xong: 1, tong: 2 },
      phi: { xong: 0, tong: 1 },
      gtgt: { xong: 1, tong: 2 },
    });
    expect(t.can_lam.map((x) => x.st)).toEqual(['over7', 'over', 'ret', 'soon']);
    expect(t.can_lam.at(-1)).toMatchObject({ ma_kh: 'KH1', ten_kh: 'A', ma_viec: 'CV1' });
    expect(tong_hop_bang({ hang: [], khac: [] }, cot).tong.ty_le).toBeNull();
  });

  it('khách cần chú ý: quá hạn, chứng từ, phí, rủi ro nợ', () => {
    const rr = new Map([
      ['KH1', { muc: 3, trang_thai: 'cho_gd_duyet_tam_ngung' }],
      ['KH2', { muc: 1, trang_thai: 'dang_xu_ly' }],
    ]);
    const ds = khach_can_chu_y([{ nv: 'u1', hang }], cot, rr);
    expect(ds).toEqual([
      {
        ma_kh: 'KH1',
        ten: 'A',
        nv: 'u1',
        qua_han: 2,
        ly_do: [
          '2 việc quá hạn',
          'chứng từ chưa đủ 1/3',
          'phí quá hạn',
          'rủi ro nợ mức 3 – chờ GĐ duyệt tạm ngừng',
        ],
      },
      { ma_kh: 'KH2', ten: 'B', nv: 'u1', qua_han: 0, ly_do: ['rủi ro nợ phí mức 1'] },
    ]);
    const mot = khach_can_chu_y(
      [{ nv: 'u1', hang: [{ ma_kh: 'K', ten: 'K', o: { ct: { st: 'over' } } }] }],
      cot,
      new Map(),
    );
    expect(mot[0]!.ly_do).toEqual(['chứng từ chưa đủ']);
  });

  it('gom nhóm toàn công ty theo trưởng nhóm, rồi quản lý trực tiếp', () => {
    const m = nhom_toan_cong_ty([
      { id: 'tn', co_thanh_vien: true, quan_ly_truc_tiep: 'gd' },
      { id: 'a', co_thanh_vien: false, quan_ly_truc_tiep: 'tn' },
      { id: 'b', co_thanh_vien: false, quan_ly_truc_tiep: null },
    ]);
    expect([...m.entries()]).toEqual([
      ['tn', ['tn', 'a']],
      ['b', ['b']],
    ]);
  });
});
