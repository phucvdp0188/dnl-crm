// Sinh vector golden đề xuất nội bộ (K22) bằng CHÍNH mã cũ `Workflow.js` (chỉ đọc) trong node:vm.
// Chạy: TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-de-xuat/sinh.mjs
// Dùng chung môi trường giả của golden công nợ. Dữ liệu trong file này là dữ liệu bịa.
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInContext } from 'node:vm';

import { tao_moi_truong } from '../golden-cong-no/moi-truong.mjs';
import { doc_nguon, thu_muc_ma_cu } from '../golden-cong-no/nguon.mjs';

const GOC = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const HOM_NAY = '2026-12-25';
const nguon = doc_nguon();
const workflow = readFileSync(join(thu_muc_ma_cu(), 'Workflow.js'), 'utf8');

const nd = (MaND, VaiTro, QuanLyTrucTiep = '', o = {}) => ({
  MaND, HoTen: `Người ${MaND}`, VaiTro, QuanLyTrucTiep, TrangThai: 'Hoạt động', Quyen: [], ...o, // prettier-ignore
});
const NGUOI = [
  nd('AD1', 'Admin'),
  nd('QL1', 'Quản lý', '', { Quyen: ['DX_CHI', 'DX_XEM'] }),
  nd('TN1', 'Trưởng nhóm', 'QL1'),
  nd('NV1', 'Nhân viên', 'TN1'),
  nd('NV2', 'Nhân viên'),
  nd('KT1', 'Nhân viên', 'QL1', { Quyen: ['DX_CHI'] }),
  nd('KHOA', 'Trưởng nhóm', 'QL1', { TrangThai: 'Khóa' }),
  nd('NV3', 'Nhân viên', 'KHOA'),
  nd('KH9', 'Khách hàng'),
];
const KHACH = [{ MaKH: 'KH0001', TenDN: 'Công ty Mẫu' }];

function moi_truong(du_lieu) {
  const { ctx, kho } = tao_moi_truong({ du_lieu: structuredClone(du_lieu), hom_nay: HOM_NAY, nguon }); // prettier-ignore
  runInContext(workflow, ctx, { filename: 'Workflow.js' });
  Object.assign(ctx, {
    wf_ensure_: () => {},
    isStaff_: (u) => !!u && u.VaiTro !== 'Khách hàng' && u.VaiTro !== 'Nhà cung cấp',
    can_: (u, p) => u.VaiTro === 'Admin' || (u.Quyen ?? []).includes(p),
    log_: () => {},
    tb_push_: () => {},
    dx_get_: (_u, p) => ctx.db_find_('DeXuat', p.id),
  });
  return { ctx, kho };
}

const vectors = [];
function chay(id, mo_ta, ham, du_lieu, args, fn) {
  const m = moi_truong(du_lieu);
  let ket_qua;
  try {
    ket_qua = JSON.parse(JSON.stringify(fn(m.ctx, m.kho) ?? null));
  } catch (e) {
    ket_qua = { loi: String(e?.message ?? e) };
  }
  vectors.push({ id, mo_ta, ham, du_lieu, args, ket_qua });
}

const nguoi = (ctx, id) => ctx.db_find_('NguoiDung', id);
const goc = () => ({ NguoiDung: NGUOI, KhachHang: KHACH });

// ── Định nghĩa bảy loại mặc định ────────────────────────────────────
chay('loai-mac-dinh', 'dx_mauMacDinh_', 'dx_mauMacDinh_', {}, {}, (ctx) => ctx.dx_mauMacDinh_());

// ── Dựng cấp duyệt ─────────────────────────────────────────────────
const LUONG = {
  hai_cap: [{ ten: 'Quản lý trực tiếp', ai: 'QLTT' }, { ten: 'Ban giám đốc', ai: 'ROLE:Quản lý' }],
  qltt: [{ ten: 'Quản lý trực tiếp', ai: 'QLTT' }],
  cap_tren: [{ ten: '', ai: 'QLTT2' }],
  ke_toan: [{ ten: '', ai: 'PERM:DX_CHI' }],
  chi_dinh: [{ ten: 'Chỉ định', ai: 'ND:NV2; KT1,KHOA,NV2' }],
  khong_ai: [{ ten: '', ai: 'ND:KHOA' }],
};
for (const [ten, luong] of Object.entries(LUONG)) {
  for (const req of ['NV1', 'TN1', 'QL1', 'NV2', 'NV3', 'AD1', 'KT1']) {
    chay(`cap-${ten}-${req}`, `Luồng ${ten}, người đề xuất ${req}`, 'dx_buildSteps_', goc(), { luong, req }, (ctx) => // prettier-ignore
      ctx.dx_buildSteps_({ LuongDuyet: JSON.stringify(luong) }, nguoi(ctx, req)),
    );
  }
}

// ── Kiểm biểu mẫu ──────────────────────────────────────────────────
const DU = {
  LDX001: { LoaiNghi: 'Phép năm', TuNgay: '2026-12-28', DenNgay: '2026-12-29', SoNgay: '1,5', LyDo: ' Việc nhà ' }, // prettier-ignore
  LDX002: { SoTien: '1.500.000', MucDich: 'Đi nộp hồ sơ', HinhThuc: 'Tiền mặt' },
  LDX003: { MaKH: 'KH0001', LoaiPhi: 'Phí khắc dấu', SoTien: '450,000 đ', NoiDung: 'HS-12', ThuLai: 'Có' }, // prettier-ignore
  LDX004: { SoTien: 320000, NoiDung: 'Xăng xe', HinhThuc: 'Trừ vào tạm ứng' },
  LDX005: { HangMuc: 'Máy in', SoTien: '3000000', SoLuong: '2' },
  LDX006: { NoiDen: 'Sở KHĐT', TuNgay: '2026-12-26', MucDich: 'Nộp hồ sơ' },
  LDX007: { NoiDung: 'Góp ý' },
};
const bieu_mau = (id, mo_ta, ma, du_lieu) =>
  chay(id, mo_ta, 'dx_clean_', goc(), { ma, du_lieu }, (ctx) => {
    const l = ctx.dx_mauMacDinh_().find((x) => x.MaLoai === ma);
    return ctx.dx_clean_(nguoi(ctx, 'NV1'), l, du_lieu);
  });
for (const [ma, d] of Object.entries(DU)) {
  bieu_mau(`du-${ma}`, `Đủ trường ${ma}`, ma, d);
  bieu_mau(`rong-${ma}`, `Để trống cả biểu mẫu ${ma}`, ma, {});
  for (const k of Object.keys(d)) {
    bieu_mau(`thieu-${ma}-${k}`, `Bỏ trường ${k} của ${ma}`, ma, { ...d, [k]: '' });
  }
}
for (const [id, ma, them] of [
  ['sai-lua-chon', 'LDX002', { HinhThuc: 'Séc' }],
  ['sai-ngay', 'LDX001', { TuNgay: '28/12/2026' }],
  ['den-truoc-tu', 'LDX001', { DenNgay: '2026-12-01' }],
  ['so-am', 'LDX002', { SoTien: '-5' }],
  ['so-chu', 'LDX005', { SoLuong: 'vài cái' }],
  ['khoa-la', 'LDX007', { Khac: 'bỏ' }],
]) {
  bieu_mau(id, id, ma, { ...DU[ma], ...them });
}

// ── Tiêu đề ────────────────────────────────────────────────────────
for (const [ma, d] of Object.entries(DU)) {
  chay(`tieu-de-${ma}`, `Tiêu đề tự đặt ${ma}`, 'dx_title_', goc(), { ma, du_lieu: d }, (ctx) => {
    const l = ctx.dx_mauMacDinh_().find((x) => x.MaLoai === ma);
    return ctx.dx_title_(l, ctx.dx_clean_(nguoi(ctx, 'NV1'), l, d), nguoi(ctx, 'NV1'));
  });
}

// ── Cả luồng: gửi rồi thao tác ─────────────────────────────────────
const LOAI = (ma, o = {}) => (ctx) => ({ ...ctx.dx_mauMacDinh_().find((x) => x.MaLoai === ma), ...o }); // prettier-ignore
function luong(id, mo_ta, ma, du_lieu, req, thao_tac, o = {}) {
  chay(id, mo_ta, 'luong', goc(), { ma, du_lieu, req, thao_tac, o }, (ctx, kho) => {
    kho.CH_LoaiDeXuat = [LOAI(ma, o)(ctx)];
    const buoc = [];
    const anh = (loi) => {
      const d = kho.DeXuat?.[0];
      buoc.push({
        ...(loi && { loi }),
        ...(d && {
          TrangThai: d.TrangThai,
          NguoiDuyet: d.NguoiDuyet,
          Buoc: JSON.parse(d.Buoc).map((s) => ({ kq: s.kq, nguoi: s.nguoi, by: s.by ?? '' })),
        }),
      });
    };
    let ma_dx = '';
    const gui = (ai, dl) =>
      ctx.dx_save_(nguoi(ctx, ai), { record: { MaDX: ma_dx || undefined, MaLoai: ma, DuLieu: dl } });
    ctx.need_ = () => {};
    ma_dx = gui(req, du_lieu).MaDX;
    anh();
    for (const t of thao_tac) {
      try {
        if (t.act === 'gui_lai') gui(t.ai, t.du_lieu ?? du_lieu);
        else ctx.dx_act_(nguoi(ctx, t.ai), { id: ma_dx, ...t });
        anh();
      } catch (e) {
        anh(String(e.message));
      }
    }
    return {
      buoc,
      CongNo: (kho.CongNo ?? []).map((c) => ({ Ky: c.Ky, SoTien: c.SoTien, HanTT: c.HanTT, DienGiai: c.DienGiai.replace(ma_dx, 'DXMA') })), // prettier-ignore
    };
  });
}
const d = (ai, act = 'duyet', o = {}) => ({ ai, act, ...o });

luong('hai-cap', 'Hai cấp nối tiếp, cấp sau duyệt trước bị chặn', 'LDX002', DU.LDX002, 'NV1', [d('QL1'), d('TN1'), d('TN1'), d('QL1'), d('QL1')]); // prettier-ignore
luong('tu-choi', 'Từ chối bắt buộc lý do, sau đó không duyệt được', 'LDX002', DU.LDX002, 'NV1', [d('TN1', 'tu_choi'), d('TN1', 'tu_choi', { ghiChu: 'Chưa cần' }), d('QL1'), d('NV1', 'huy')]); // prettier-ignore
luong('tra-ve', 'Trả về, gửi lại duyệt từ đầu', 'LDX002', DU.LDX002, 'NV1', [d('TN1'), d('QL1', 'tra_ve', { ghiChu: 'Thiếu STK' }), d('TN1', 'gui_lai'), d('NV1', 'gui_lai'), d('TN1'), d('QL1')]); // prettier-ignore
luong('chuyen', 'Chuyển tiếp: người cũ hết quyền duyệt', 'LDX002', DU.LDX002, 'NV1', [d('TN1', 'chuyen', { to: 'NV1' }), d('TN1', 'chuyen', { to: 'TN1' }), d('TN1', 'chuyen', { to: 'NV2' }), d('TN1'), d('NV2'), d('QL1')]); // prettier-ignore
luong('song-song', 'Song song: cấp nào duyệt trước cũng được', 'LDX002', DU.LDX002, 'NV1', [d('QL1'), d('TN1')], { CheDo: 'Song song' }); // prettier-ignore
luong('rut-truoc-duyet', 'Rút khi chưa cấp nào duyệt', 'LDX002', DU.LDX002, 'NV1', [d('TN1', 'huy'), d('NV1', 'huy'), d('TN1')]); // prettier-ignore
luong('rut-sau-duyet', 'Đã có cấp duyệt thì không rút', 'LDX002', DU.LDX002, 'NV1', [d('TN1'), d('NV1', 'huy')]); // prettier-ignore
luong('chi-ho-thu-lai', 'Chi hộ, thu lại khách: nợ ghi theo dx_finish_', 'LDX003', DU.LDX003, 'NV1', [d('TN1'), d('TN1')]); // prettier-ignore
luong('chi-ho-khong-thu', 'Chi hộ, không thu lại: không có nợ', 'LDX003', { ...DU.LDX003, ThuLai: 'Không' }, 'NV1', [d('TN1')]); // prettier-ignore
luong('chi-ho-thieu-tien', 'Chi hộ số tiền 0', 'LDX003', { ...DU.LDX003, SoTien: '0' }, 'NV1', []);
luong('khong-nguoi-duyet', 'Chỉ có một Quản lý tự đề xuất: duyệt ngay', 'LDX007', DU.LDX007, 'QL1', []); // prettier-ignore

const dong_nguon = {
  nguon: { 'Workflow.js': `sha256:${createHash('sha256').update(workflow, 'utf8').digest('hex').slice(0, 16)}` }, // prettier-ignore
  so_vector: vectors.length,
};
const ra = join(GOC, 'docs/input/golden/de-xuat');
mkdirSync(ra, { recursive: true });
writeFileSync(
  join(ra, 'vector.jsonl'),
  [dong_nguon, ...vectors].map((v) => JSON.stringify(v)).join('\n') + '\n',
);
console.log(`Đã ghi ${vectors.length} vector.`);
