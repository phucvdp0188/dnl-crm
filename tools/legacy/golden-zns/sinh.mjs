// Sinh vector golden ZNS (K35) bằng CHÍNH mã cũ `ZaloZNS.js` (`zns_allow_`, `zns_spent_`, `zns_warn_`,
// `zns_targets_`, `zns_data_`, `zns_cdPreview_`, `zns_cdAct_`), `Zalo.js:zl_phone_`, `zl_window_`,
// `ZaloNV.js:zlnv_hm_` (chỉ đọc) trong node:vm. Không gọi Zalo: `zl_call_` bị thay.
// Chạy: TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-zns/sinh.mjs
// Dữ liệu trong file này là dữ liệu bịa.
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const GOC = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const MA_CU = process.env.LEGACY_DIR ?? 'E:/Home_PC/DNL_CRM_v1_moi';
const HOM_NAY = '2026-12-26';
const GIO_MAC_DINH = '10:00';

const nguon = Object.fromEntries(
  ['ZaloZNS.js', 'Zalo.js', 'ZaloNV.js'].map((ten) => [ten, readFileSync(join(MA_CU, ten), 'utf8')]),
);

/** Cắt nguyên văn một hàm khai ở cột 0 (kết thúc ở `}` cột 0, hoặc cùng dòng). */
function ham(file, ten) {
  const dong = nguon[file].split(/\r?\n/);
  const dau = dong.findIndex((d) => d.startsWith(`function ${ten}(`));
  if (dau < 0) throw new Error(`Không thấy ${ten} trong ${file}`);
  if (dong[dau].trimEnd().endsWith('}')) return dong[dau];
  const cuoi = dong.findIndex((d, i) => i > dau && d.startsWith('}'));
  return dong.slice(dau, cuoi + 1).join('\n');
}

function dinh_dang(d, mau) {
  const hai = (n) => String(n).padStart(2, '0');
  const ngay = `${d.getFullYear()}-${hai(d.getMonth() + 1)}-${hai(d.getDate())}`;
  const gio = `${hai(d.getHours())}:${hai(d.getMinutes())}`;
  if (mau === 'yyyy-MM-dd') return ngay;
  if (mau === 'HH:mm') return gio;
  if (mau === 'HH:mm:ss') return `${gio}:${hai(d.getSeconds())}`;
  if (mau.startsWith('yyyy-MM-dd HH:mm')) return `${ngay} ${gio}`;
  throw new Error(`mẫu chưa hỗ trợ: ${mau}`);
}

const tien = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function moi_truong(du_lieu, gio = GIO_MAC_DINH) {
  const kho = structuredClone(du_lieu);
  const lay = (t) => (kho[t] = kho[t] ?? []);
  const khoa = { ZNS_ChienDich: 'MaCD', KhachHang: 'MaKH', NguoiDung: 'MaND' };
  const thong_bao = [];
  const thuoc_tinh = new Map(Object.entries(kho.ThuocTinh ?? {}));
  const ctx = createContext({ console });
  Object.assign(ctx, {
    _MEMO: {},
    TZ: 'Asia/Ho_Chi_Minh',
    Utilities: { formatDate: (d, _tz, mau) => dinh_dang(new Date(d.getTime()), mau) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => thuoc_tinh.get(k) ?? null,
        setProperty: (k, v) => thuoc_tinh.set(k, String(v)),
      }),
    },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => undefined }) },
  });
  runInContext(nguon['ZaloZNS.js'], ctx, { filename: 'ZaloZNS.js' });
  for (const [f, t] of [
    ['Zalo.js', 'zl_phone_'],
    ['Zalo.js', 'zl_window_'],
    ['ZaloNV.js', 'zlnv_hm_'],
  ]) {
    runInContext(ham(f, t), ctx, { filename: f });
  }
  Object.assign(ctx, {
    zns_ensure_: () => undefined,
    zlnv_nowHm_: () => ctx.zlnv_hm_(gio),
    zl_now_: () => new Date(`${HOM_NAY}T${gio}:00+07:00`).getTime(),
    zl_nowStr_: () => `${HOM_NAY} ${gio}:00`,
    today_: () => HOM_NAY,
    addDays_: (ngay, n) =>
      new Date(Date.parse(`${ngay}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10),
    viDate_: (ngay) => ngay.split('-').reverse().join('/'),
    fmtMoney_: tien,
    setting_: (k, md) => kho.CaiDat?.[k] ?? md,
    zl_cfg_: () => ({ on: true, ZaloSoNgay: 7, ZaloAnToanGio: 12, ...(kho.Zalo ?? {}) }),
    zl_call_: () => ({ error: 0, data: {} }),
    db_all_: (t) => lay(t).slice(),
    db_find_: (t, id) => lay(t).find((r) => r[khoa[t] ?? 'ID'] === id) ?? null,
    db_update_: (t, id, patch) => Object.assign(ctx.db_find_(t, id), patch),
    db_delete_: (t, id) => lay(t).splice(lay(t).indexOf(ctx.db_find_(t, id)), 1),
    kh_keToan_: (ma) => ({ dang: (kho.KeToan ?? []).includes(ma) }),
    zlkh_contacts_: (kh) => (kho.LienHe ?? []).filter((l) => l.MaKH === kh.MaKH),
    zlkh_win_: (lh, c) => ctx.zl_window_(lh, c),
    can_: (u, q) => (u.quyen ?? []).includes(q),
    userName_: (x) => x,
    log_: () => undefined,
    tb_push_: (ids, _u, _l, tieu_de, noi_dung) => thong_bao.push({ tieu_de, noi_dung }),
  });
  return { ctx, kho, thong_bao };
}

const vectors = [];
function chay(id, ten_ham, du_lieu, args, fn, gio) {
  const m = moi_truong(du_lieu, gio);
  let ket_qua;
  try {
    ket_qua = JSON.parse(JSON.stringify(fn(m.ctx, m) ?? null));
  } catch (e) {
    ket_qua = { loi: String(e?.message ?? e) };
  }
  vectors.push({ id, ham: ten_ham, gio: gio ?? GIO_MAC_DINH, du_lieu, args, ket_qua });
}

const tin = (o) => ({
  ThoiGian: `${HOM_NAY} 09:00:00`, Nguon: 'tuDong', MaCD: '', MaKH: 'KH99', TemplateID: '900', DonGia: 300, TrangThai: 'Thành công', KetQua: '', ...o, // prettier-ignore
});

// ── Kiểm trước mỗi tin ──────────────────────────────────────────────
const MAU = [
  { ID: 'ZM1', TemplateID: '100', DonGia: 300, ChiChienDich: '' },
  { ID: 'ZM2', TemplateID: '200', DonGia: 500, ChiChienDich: 'Có' },
];
const CAC_KIEM = [
  ['duoc', {}, [], 'tuDong', 'KH01', '100'],
  ['truoc-gio', {}, [], 'tuDong', 'KH01', '100', false, '07:59'],
  ['dung-gio-dau', {}, [], 'tuDong', 'KH01', '100', false, '08:00'],
  ['dung-gio-cuoi', {}, [], 'tuDong', 'KH01', '100', false, '20:00'],
  ['gio-rieng', { ZNS_GioTu: '09:30', ZNS_GioDen: '11:00' }, [], 'tuDong', 'KH01', '100', false, '09:29'],
  ['mau-chi-chien-dich', {}, [], 'tuDong', 'KH01', '200'],
  ['mau-chien-dich-duoc', {}, [], 'chienDich', 'KH01', '200'],
  ['het-thang', { ZNS_NganSach: 1000, ZNS_TuDong: 1000 }, [tin({ DonGia: 800, ThoiGian: '2026-12-01 09:00:00' })], 'tuDong', 'KH01', '100'],
  ['vua-khit-thang', { ZNS_NganSach: 1000 }, [tin({ DonGia: 700, ThoiGian: '2026-12-01 09:00:00' })], 'tuDong', 'KH01', '100'],
  ['thang-truoc', { ZNS_NganSach: 1000 }, [tin({ DonGia: 900, ThoiGian: '2026-11-30 23:00:00' })], 'tuDong', 'KH01', '100'],
  ['het-tu-dong', { ZNS_TuDong: 500 }, [tin({ DonGia: 300 })], 'tuDong', 'KH01', '100'],
  ['het-chien-dich', { ZNS_ChienDich: 500 }, [tin({ DonGia: 300, Nguon: 'chienDich' })], 'chienDich', 'KH01', '100'],
  ['phan-khac-khong-tinh', { ZNS_TuDong: 500 }, [tin({ DonGia: 400, Nguon: 'chienDich' })], 'tuDong', 'KH01', '100'],
  ['tran-ngay', { ZNS_TranNgay: 500 }, [tin({ DonGia: 300 })], 'tuDong', 'KH01', '100'],
  ['tran-ngay-hom-truoc', { ZNS_TranNgay: 500 }, [tin({ DonGia: 300, ThoiGian: '2026-12-25 09:00:00' })], 'tuDong', 'KH01', '100'],
  ['gap-khong-bat', { ZNS_TranNgay: 100 }, [], 'tuDong', 'KH01', '100', true],
  ['gap-vuot', { ZNS_TranNgay: 100, ZNS_VuotGap: 'Có' }, [], 'tuDong', 'KH01', '100', true],
  ['gap-chien-dich-khong-vuot', { ZNS_TranNgay: 100, ZNS_VuotGap: 'Có' }, [], 'chienDich', 'KH01', '100', true],
  ['loi-khong-tinh', { ZNS_TranNgay: 500 }, [tin({ DonGia: 300, TrangThai: 'Lỗi' })], 'tuDong', 'KH01', '100'],
  ['du-4-tin', {}, [1, 2, 3, 4].map((i) => tin({ MaKH: 'KH01', ThoiGian: `2026-12-0${i} 09:00:00` })), 'tuDong', 'KH01', '100'],
  ['3-tin', {}, [1, 2, 3].map((i) => tin({ MaKH: 'KH01', ThoiGian: `2026-12-0${i} 09:00:00` })), 'tuDong', 'KH01', '100'],
  ['trung-mau', {}, [tin({ MaKH: 'KH01', TemplateID: '100', ThoiGian: '2026-12-24 09:00:00' })], 'tuDong', 'KH01', '100'],
  ['trung-mau-dung-moc', {}, [tin({ MaKH: 'KH01', TemplateID: '100', ThoiGian: '2026-12-23 23:00:00' })], 'tuDong', 'KH01', '100'],
  ['mau-khac', {}, [tin({ MaKH: 'KH01', TemplateID: '900' })], 'tuDong', 'KH01', '100'],
];
for (const [id, cfg, da_gui, nguon_tin, maKH, tid, gap = false, gio] of CAC_KIEM) {
  const du_lieu = { CaiDat: cfg, ZNS_Mau: MAU, ZNS_Gui: da_gui };
  chay(`kiem-${id}`, 'zns_allow_', du_lieu, { nguon: nguon_tin, maKH, tid, gap }, (c) => c.zns_allow_(nguon_tin, maKH, tid, gap), gio); // prettier-ignore
}

// ── Đã dùng và cảnh báo ─────────────────────────────────────────────
const NHAT_KY = [
  tin({ DonGia: 300 }),
  tin({ DonGia: 500, Nguon: 'chienDich', ThoiGian: '2026-12-01 00:00:00' }),
  tin({ DonGia: 700, ThoiGian: '2026-11-30 23:59:00' }),
  tin({ DonGia: 900, TrangThai: 'Lỗi' }),
  tin({ DonGia: 0, TrangThai: 'Chặn' }),
];
chay('da-dung', 'zns_spent_', { ZNS_Gui: NHAT_KY }, {}, (c) => c.zns_spent_());
for (const [id, dung, da_bao] of [
  ['duoi-muc', 799000, 0],
  ['dat-80', 800000, 0],
  ['da-bao-80', 900000, 80],
  ['het', 1000000, 80],
  ['da-bao-het', 1200000, 100],
]) {
  const du_lieu = {
    ZNS_Gui: [tin({ DonGia: dung })],
    NguoiDung: [{ MaND: 'AD', VaiTro: 'Admin' }],
    ThuocTinh: da_bao ? { 'ZNS_WARN_2026-12': String(da_bao) } : {},
  };
  chay(`canh-bao-${id}`, 'zns_warn_', du_lieu, { dung, da_bao }, (c, m) => {
    c.zns_warn_();
    return m.thong_bao[0] ?? null;
  });
}

// ── Người nhận ──────────────────────────────────────────────────────
const kh = (MaKH, o) => ({ MaKH, TenDN: `Công ty ${MaKH}`, TrangThai: 'Đang hợp tác', SDT: `09000000${MaKH.slice(2)}`, LoaiKH: 'Doanh nghiệp', NV_PhuTrach: 'NV1', MST: '0101234567', ...o }); // prettier-ignore
const lh = (MaKH, o) => ({ MaKH, main: false, lh: { SDT: '', ZaloUID: '', ZaloTuongTacCuoi: '', ...o.lh }, ...(o.main ? { main: true } : {}) }); // prettier-ignore
const DL_LOC = {
  KhachHang: [
    kh('KH01'),
    kh('KH02', { SDT: '' }),
    kh('KH03', { ZNS_TuChoi: 'Có' }),
    kh('KH04', { TrangThai: 'Tạm dừng' }),
    kh('KH05', { LoaiKH: 'Hộ kinh doanh', MST: '' }),
    kh('KH06', { NV_PhuTrach: 'NV2' }),
    kh('KH07'),
    kh('KH08'),
    kh('KH09'),
    kh('KH10'),
    kh('KH11', { SDT: '12345' }),
  ],
  LienHe: [
    lh('KH01', { lh: { SDT: '0911111111' } }),
    lh('KH01', { main: true, lh: { SDT: '+84 922 222 222; 0933' } }),
    lh('KH07', { main: true, lh: { SDT: '' } }),
    lh('KH09', { main: true, lh: { SDT: '0944444444', ZaloUID: 'u9', ZaloTuongTacCuoi: '2026-12-24 09:00:00' } }), // prettier-ignore
    lh('KH10', { main: true, lh: { SDT: '0955555555', ZaloUID: 'u10', ZaloTuongTacCuoi: '2026-12-01 09:00:00' } }), // prettier-ignore
  ],
  KeToan: ['KH01', 'KH05', 'KH09'],
  CongNo: [
    { MaKH: 'KH08', ConLai: 1000, HanTT: '2026-12-25' },
    { MaKH: 'KH07', ConLai: 1000, HanTT: '2026-12-26' },
    { MaKH: 'KH06', ConLai: 0, HanTT: '2026-01-01' },
  ],
  ZNS_Gui: [
    tin({ MaKH: 'KH06', Nguon: 'chienDich', ThoiGian: '2026-12-01 09:00:00' }),
    tin({ MaKH: 'KH07', Nguon: 'chienDich', ThoiGian: '2026-11-26 09:00:00' }),
    tin({ MaKH: 'KH01', Nguon: 'tuDong' }),
    tin({ MaKH: 'KH05', Nguon: 'chienDich', TrangThai: 'Lỗi' }),
  ],
};
for (const [id, BoLoc] of [
  ['mac-dinh', {}],
  ['khong-nhan-30', { khongNhanNgay: 30 }],
  ['no-qua-han', { boNoQuaHan: true }],
  ['oa', { oaMienPhi: true }],
  ['ke-toan', { keToan: true }],
  ['loai-kh', { loaiKH: 'Hộ kinh doanh' }],
  ['nv', { nv: 'NV2' }],
  ['mst', { mst: true }],
  ['tam-dung', { trangThai: ['Tạm dừng'] }],
  ['moi-trang-thai', { trangThai: [] }],
]) {
  chay(`loc-${id}`, 'zns_targets_', DL_LOC, { BoLoc }, (c) => c.zns_targets_({ BoLoc }));
}

// ── Tham số ─────────────────────────────────────────────────────────
const BIEN = { TenKH: 'Công ty A', MaKH: 'KH01', MST: '', NoiDung: 'x'.repeat(250), Link: '' };
const GHEP = { ten: '{TenKH}', ma: 'Mã {MaKH}', mst: '{MST}', nd: '{NoiDung}', la: '{LaHoac}', co_dinh: 'DNL' }; // prettier-ignore
chay('du-lieu', 'zns_data_', {}, { map: GHEP, vars: BIEN }, (c) => c.zns_data_(GHEP, BIEN));
for (const [id, ThamSo] of [
  ['thieu', {}],
  ['du', { uu_dai: 'Giảm 10%', link: 'https://x.invalid' }],
]) {
  const du_lieu = {
    KhachHang: [kh('KH01')],
    ZNS_Mau: [
      { ID: 'ZM1', TemplateID: '100', Ten: 'QC', Tag: '3', DonGia: 500, Map: JSON.stringify({ ten: '{TenKH}', ngay: '{Ngay}', uu_dai: '', link: '{Link}', mst: 'MST {MST}' }) }, // prettier-ignore
    ],
  };
  chay(`cd-du-lieu-${id}`, 'zns_cdPreview_', du_lieu, { ThamSo }, (c) => {
    const r = c.zns_cdPreview_({ VaiTro: 'Admin' }, { TemplateID: '100', ThamSo, BoLoc: {} });
    return { thieu: r.thieu, data: r.xemTruoc.data };
  });
}

// ── Trạng thái chiến dịch ───────────────────────────────────────────
const TRANG_THAI = ['Nháp', 'Chờ duyệt', 'Từ chối', 'Đã duyệt', 'Đang gửi', 'Dừng', 'Xong'];
const NGUOI = {
  'quan-ly': { MaND: 'QL1', VaiTro: 'Quản lý', quyen: ['ZNS_CD', 'ZNS_DUYET'] },
  'chi-tao': { MaND: 'QL1', VaiTro: 'Quản lý', quyen: ['ZNS_CD'] },
  'chi-duyet': { MaND: 'QL1', VaiTro: 'Quản lý', quyen: ['ZNS_DUYET'] },
  admin: { MaND: 'AD', VaiTro: 'Admin', quyen: [] },
};
for (const act of ['guiDuyet', 'duyet', 'tuChoi', 'dung', 'tiepTuc', 'xoa']) {
  for (const TrangThai of TRANG_THAI) {
    for (const [ten, u] of Object.entries(NGUOI)) {
      for (const tu_tao of [true, false]) {
        const du_lieu = {
          ZNS_ChienDich: [{ MaCD: 'CD0001', Ten: 'T', TrangThai, NguoiTao: tu_tao ? u.MaND : 'KHAC', BoLoc: '{}', TemplateID: '100' }], // prettier-ignore
        };
        chay(`cd-${act}-${TrangThai}-${ten}-${tu_tao ? 'tu-tao' : 'nguoi-khac'}`, 'zns_cdAct_', du_lieu, { act, nguoi: ten, tu_tao }, (c, m) => {
          c.zns_cdAct_(u, { maCD: 'CD0001', act });
          return { trang_thai: m.kho.ZNS_ChienDich[0]?.TrangThai ?? null };
        }); // prettier-ignore
      }
    }
  }
}

const thu_muc = join(GOC, 'docs/input/golden/zns');
mkdirSync(thu_muc, { recursive: true });
const bam = Object.fromEntries(
  Object.entries(nguon).map(([ten, ma]) => [ten, `sha256:${createHash('sha256').update(ma, 'utf8').digest('hex').slice(0, 16)}`]),
); // prettier-ignore
writeFileSync(
  join(thu_muc, 'vector.jsonl'),
  [{ nguon: bam, sinh_boi: 'tools/legacy/golden-zns/sinh.mjs' }, ...vectors]
    .map((v) => JSON.stringify(v))
    .join('\n') + '\n',
);
console.log(`Đã ghi ${vectors.length} vector.`);
