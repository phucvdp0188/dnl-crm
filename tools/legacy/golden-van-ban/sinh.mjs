// Sinh golden vector cho phần tính của văn bản từ mẫu (S71): chạy đúng mã cũ trong node:vm.
// Chỉ đọc LEGACY_DIR; dữ liệu đầu vào là dữ liệu giả ghi ngay trong file này.
//   TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-van-ban/sinh.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const GOC = process.env.LEGACY_DIR ?? 'E:/Home_PC/DNL_CRM_v1';
const RA = new URL('../../../docs/input/golden/van-ban/', import.meta.url);
const doc = (f) => readFileSync(join(GOC, f), 'utf8').replace(/\r\n/g, '\n');

/** Lấy nguyên văn một khai báo hàm hoặc biến ở cột 0. */
function lay(src, ten) {
  const m = new RegExp(`^(function ${ten}\\(|var ${ten}\\b)`, 'm').exec(src);
  if (!m) throw new Error(`Không thấy ${ten}`);
  const sau = src.slice(m.index);
  const dong = sau.split('\n');
  for (let i = 1; i <= dong.length; i++) {
    const thu = dong.slice(0, i).join('\n');
    try {
      new Function(thu);
      return thu;
    } catch {
      /* chưa đủ dòng */
    }
  }
  throw new Error(`Không cắt được ${ten}`);
}

const docs = doc('Docs.js');
const db = doc('Db.js');
const nguon = [
  ...['parseDate_', 'pad2date_', 'addDays_'].map((t) => lay(db, t)),
  lay(doc('Sales.js'), 'addMonths_'),
  lay(doc('Templates.js'), 'viDate_'),
  ...[
    'TG_DK_CO',
    'TG_DK_KHONG',
    'TG_DINHKY',
    'tg_work_',
    'tg_end_',
    'tg_mocMacDinh_',
    'tg_unit_',
    'tg_text_',
    'tg_range_',
    'tg_of_',
    'tg_plan_',
    'tg_block_',
    'doc_soBG_',
    'HD_XR_MACDINH',
    'HD_XR_NHOM',
    'doc_thuong_',
    'doc_xetRangAuto_',
    'doc_tvVars_',
  ].map((t) => lay(docs, t)),
].join('\n');

const kho = { le: {}, caiDat: {}, dv: {} };
const ctx = createContext({
  tg_holi_: () => kho.le,
  setting_: (k, md) => (k in kho.caiDat ? kho.caiDat[k] : md),
  today_: () => '2026-03-02',
  dv_catalog_: (ma) => kho.dv[ma],
  db_find_: () => null,
  esc_: (s) => String(s ?? ''),
});
runInContext(nguon, ctx, { filename: 'ma-cu.js' });
const goi = (ten, ...args) =>
  JSON.parse(JSON.stringify(ctx[ten](...structuredClone(args)) ?? null));

const ghi = (ten, ds) => {
  writeFileSync(new URL(`${ten}.jsonl`, RA), ds.map((x) => JSON.stringify(x)).join('\n') + '\n');
  console.log(ten, ds.length);
};

// ---- tiến độ ----
const NGAY_LE = ['2026-02-16', '2026-02-17', '2026-02-18', '2026-04-30', '2026-05-01', '2026-09-02'];
kho.le = Object.fromEntries(NGAY_LE.map((d) => [d, true]));
const TG = [
  { TG_Tu: 3, TG_Den: 5, TG_DonVi: 'Ngày làm việc' },
  { TG_Tu: 3, TG_Den: 5, TG_DonVi: 'Ngày làm việc' },
  { TG_Tu: 10, TG_DonVi: 'Ngày', TG_HienNgay: 'Có', TG_GhiChu: 'chờ cơ quan thuế' },
  { TG_Den: 1, TG_DonVi: 'Tháng' },
  { TG_Tu: 2, TG_Den: 3, TG_DonVi: 'Tháng', TG_HienNgay: 'Có' },
  { TG_Tu: 7, TG_Den: 2, TG_DonVi: 'Ngày làm việc' },
  { ChuKyThu: 'Tháng' },
  { ChuKyThu: 'Quý', TG_GhiChu: 'theo lịch' },
  { ChuKyThu: 'Năm' },
  {},
];
const BO = [
  [0],
  [0, 1],
  [2],
  [0, 2],
  [3, 4],
  [6],
  [6, 7, 8],
  [0, 6, 9],
  [5, 0],
  [9],
  [0, 1, 0],
  [4, 2, 0],
];
const NGAY = ['2026-02-13', '2026-04-28', '2026-01-31', '2026-03-06'];
const tien_do = [];
for (const [i, bo] of BO.entries()) {
  for (const cach of ['Song song', 'Lần lượt']) {
    for (const hien of ['Theo từng dịch vụ', 'Hiện ngày cụ thể', 'Chỉ ghi thời gian']) {
      const ngay = NGAY[(i + cach.length + hien.length) % NGAY.length];
      const moc = goi('tg_mocMacDinh_', ngay);
      const items = bo.map((k, j) => ({ TenDV: `Dịch vụ ${j + 1}`, TG: goi('tg_of_', {}, TG[k]) }));
      const plan = goi('tg_plan_', items, { cach, hien, moc });
      const block = Object.fromEntries(
        [
          ['HD', 'Bên A'],
          ['BG', 'Quý khách'],
        ].map(([loai, ben]) => [ben, goi('tg_block_', { tg: plan, loai })]),
      );
      tien_do.push({ dong: bo.map((k) => TG[k]), ngay, cach, hien, moc, plan, block });
    }
  }
}
ghi('tien-do', tien_do.map((x) => ({ ...x, ngay_le: NGAY_LE })));

// ---- số báo giá ----
const so = [];
for (const ma of ['BG00070', 'BG12', 'ABC', '']) {
  for (const mau of ['', '{so}/{nam}/BG-{tat}', 'BG {so5}-{tat}']) {
    for (const tat of ['', 'Kế Toán X']) {
      kho.caiDat = { MauSoBaoGia: mau, TenVietTat: tat };
      so.push({
        ma,
        mau,
        tat,
        ngay: '2025-12-30',
        kq: goi('doc_soBG_', { SoVB: ma }, { MaBG: ma, NgayLap: '2025-12-30' }),
      });
    }
  }
}
ghi('so-bao-gia', so);

// ---- Xét rằng, biến thư đề xuất ----
const DV = {
  A: { NhomDV: 'Pháp lý', TV_DeXuat: 'Soạn hồ sơ\ntrọn gói', TV_LuuY: 'Cần CCCD.', TV_CongViec: 'Soạn hồ sơ | 2 ngày | Bộ hồ sơ\nNộp hồ sơ | 3 ngày | Biên nhận', TV_NoiNop: 'Sở Tài chính', TV_CamKetHoan: 'Làm lại hồ sơ miễn phí' },
  B: { NhomDV: 'Kế toán', TV_LuuY: 'Cần CCCD.', TV_CongViec: 'Kê khai thuế' },
  C: { NhomDV: 'Khác', HD_XetRang: 'Xét rằng, Bên A cần số hóa hồ sơ.' },
  D: { NhomDV: 'Khác' },
  E: { NhomDV: 'Pháp lý', TV_NoiNop: 'Cơ quan thuế' },
};
kho.dv = DV;
const TEN = { A: 'Thành lập công ty', B: 'Kế toán trọn gói', C: 'Số hóa hồ sơ', D: 'Tư vấn Nhãn hiệu', E: 'Giấy phép con' };
const HIEN_TRANG = [
  '',
  '- Quý khách cần mở công ty\n• Muốn có hóa đơn trong tháng.',
  'Cần hoàn thiện sổ sách',
  'Bên A đang chuyển đổi mô hình:',
  '**Gấp**: xin giấy phép',
];
const items_cua = (bo) => bo.map((k) => ({ MaDV: k, TenDV: TEN[k] }));
const BO_DV = [[], ['A'], ['B'], ['C'], ['D'], ['E'], ['A', 'B'], ['C', 'A', 'A'], ['D', 'E', 'B']];
const xet = [];
for (const bo of BO_DV) {
  for (const hien_trang of HIEN_TRANG) {
    for (const mau of ['', 'Xét rằng Bên A cần {{TenDichVu}}.']) {
      kho.caiDat = { HD_XetRang: mau };
      xet.push({
        bo,
        hien_trang,
        mau,
        kq: goi('doc_xetRangAuto_', { TV_HienTrang: hien_trang }, items_cua(bo)),
      });
    }
  }
}
ghi('xet-rang', xet);

const tv = [];
for (const bo of BO_DV) {
  for (const [i, hoan] of ['', 'Hoàn trả toàn bộ phí dịch vụ', 'Làm lại hồ sơ miễn phí', 'Không cam kết hoàn phí'].entries()) {
    const mau = [undefined, 'Cam kết một ;; Cam kết hai', '', 'Chỉ một ý'][(bo.length + i) % 4];
    const tat = i % 2 ? 'DNL' : '';
    const bg = { TV_CamKetHoan: hoan, TV_DeXuat: i === 3 ? 'Đề xuất ghi tay' : '', TV_LuuY: i === 2 ? 'Lưu ý ghi tay' : '' };
    kho.caiDat = mau === undefined ? {} : { TV_CamKet: mau };
    const d = { TenVietTat: tat, TamUngPT: '50' };
    ctx.doc_tvVars_(d, structuredClone(bg), items_cua(bo));
    tv.push({
      bo,
      bg,
      mau: mau ?? null,
      tat,
      kq: JSON.parse(
        JSON.stringify({
          TV_DeXuat: d.TV_DeXuat,
          TV_LuuY: d.TV_LuuY,
          TV_CamKet: d.TV_CamKet,
          pham_vi: d._phamVi,
        }),
      ),
    });
  }
}
ghi('thu-de-xuat', tv);
writeFileSync(new URL('dich-vu.json', RA), JSON.stringify({ dv: DV, ten: TEN }, null, 2) + '\n');
