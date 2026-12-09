// Nạp mã cũ vào một vm.Context với stub: không Sheet, không Google, không gửi thư.
// Mọi bảng nằm trong bộ nhớ; thao tác ghi được ghi lại để so G7, G8, G10.
import { createContext, runInContext } from 'node:vm';
import { doc_nguon } from './nguon.mjs';

/** Bảng dùng trong module công nợ; thiếu bảng nào thì coi như rỗng. */
export const BANG = [
  'CH_DanhMuc',
  'CH_DichVu',
  'CH_BacThang',
  'KhachHang',
  'KH_DichVu',
  'HoaDonThang',
  'CongNo',
  'ThanhToan',
  'DonHang',
  'ChiTietDon',
  'NguoiDung',
  'NhacNo',
  'GiaHanTT',
  'RuiRoNo',
  'DoiChieuCN',
];

/** Hệ cũ dùng giờ máy trong parseDate_/ymd_/getDay(), nên harness phải chạy ở UTC+7 không đổi giờ. */
export function kiem_mui_gio() {
  const lech = new Date(2026, 0, 1).getTimezoneOffset();
  const lech_he = new Date(2026, 6, 1).getTimezoneOffset();
  if (lech !== -420 || lech_he !== -420) {
    throw new Error(
      `Phải chạy với TZ=Asia/Ho_Chi_Minh (UTC+7, không đổi giờ); đang là lệch ${-lech}/${-lech_he} phút.`,
    );
  }
}

function hai_so(n) {
  return String(n).padStart(2, '0');
}

/** Utilities tối thiểu: chỉ các mẫu định dạng mà mã cũ dùng. */
function tao_utilities(dem) {
  const dinh_dang = (d, mau) => {
    const y = d.getFullYear();
    const mo = hai_so(d.getMonth() + 1);
    const da = hai_so(d.getDate());
    const h = hai_so(d.getHours());
    const mi = hai_so(d.getMinutes());
    const s = hai_so(d.getSeconds());
    if (mau === 'yyyy-MM-dd') return `${y}-${mo}-${da}`;
    if (mau === 'yyyy-MM') return `${y}-${mo}`;
    if (mau === 'yyyy-MM-dd HH:mm:ss') return `${y}-${mo}-${da} ${h}:${mi}:${s}`;
    if (mau === 'dd/MM/yyyy') return `${da}/${mo}/${y}`;
    throw new Error(`Utilities.formatDate: mẫu chưa hỗ trợ trong harness: ${mau}`);
  };
  return {
    formatDate: (d, _tz, mau) => dinh_dang(d instanceof Date ? d : new Date(d), mau),
    getUuid: () => {
      dem.uuid += 1;
      const h = String(dem.uuid).padStart(12, '0');
      return `00000000-0000-4000-8000-${h}`;
    },
    newBlob: (s) => ({
      getBytes: () => Array.from(Buffer.from(String(s), 'utf8')),
      getDataAsString: () => String(s),
      setName: () => undefined,
    }),
    base64Encode: (s) => Buffer.from(String(s), 'utf8').toString('base64'),
    sleep: () => undefined,
    DigestAlgorithm: { SHA_256: 'sha256' },
    Charset: { UTF_8: 'utf8' },
  };
}

/**
 * Dựng môi trường chạy mã cũ.
 * @param du_lieu bộ dữ liệu theo bảng (giữ đúng thứ tự dòng như trên Sheet)
 * @param hom_nay ngày cố định `yyyy-MM-dd` cho `today_()`
 */
export function tao_moi_truong({ du_lieu = {}, hom_nay = '2026-12-08', nguon = doc_nguon() } = {}) {
  kiem_mui_gio();

  const kho = {};
  for (const t of BANG) kho[t] = (du_lieu[t] ?? []).map((r) => ({ ...r }));
  for (const t of Object.keys(du_lieu)) if (!kho[t]) kho[t] = du_lieu[t].map((r) => ({ ...r }));

  const ghi = []; // thao tác ghi: { bang, kieu, id, du_lieu }
  const goi = []; // lời gọi dịch vụ ngoài: { ham, doi_so }
  const dem = { uuid: 0 };
  const thuoc_tinh = new Map();

  const ghi_nhan_goi = (ham) =>
    function (...doi_so) {
      goi.push({ ham, doi_so: doi_so.map((x) => (typeof x === 'function' ? '[fn]' : x)) });
      return null;
    };

  const ctx = createContext({
    console,
    Buffer,
    JSON,
    Math,
    Date,
    RegExp,
    Number,
    String,
    Object,
    Array,
    isNaN,
    parseInt,
    parseFloat,
    Error,
    Utilities: tao_utilities(dem),
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (thuoc_tinh.has(k) ? thuoc_tinh.get(k) : null),
        setProperty: (k, v) => thuoc_tinh.set(k, String(v)),
        deleteProperty: (k) => thuoc_tinh.delete(k),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => true,
        tryLock: () => true,
        releaseLock: () => undefined,
      }),
    },
    CacheService: {
      getScriptCache: () => ({ get: () => null, put: () => undefined, remove: () => undefined }),
    },
    MailApp: { getRemainingDailyQuota: () => 1500 },
    SpreadsheetApp: {
      getActive: () => {
        throw new Error('Harness không mở Sheet (chỉ đọc mã, dữ liệu trong bộ nhớ).');
      },
    },
    HtmlService: { createTemplate: () => ({ evaluate: () => ({ getContent: () => '' }) }) },
  });

  for (const f of nguon.file) runInContext(f.ma, ctx, { filename: f.ten });

  // ---- Dữ liệu: đọc ----
  const khoa = (t) => ctx.SCHEMA?.[t]?.key ?? 'ID';
  const lay = (t) => (kho[t] = kho[t] ?? []);

  ctx.__TODAY__ = hom_nay;
  ctx.db_all_ = (t) => lay(t).slice(); // bản sao mảng, phần tử dùng chung như _MEMO cũ
  ctx.db_find_ = (t, id) => lay(t).find((r) => String(r[khoa(t)]) === String(id)) ?? null;
  ctx.db_lookup_ = (t, col, value) => lay(t).filter((r) => String(r[col]) === String(value));
  ctx.db_rowsByKH_ = (t, maKH) => lay(t).filter((r) => r.MaKH === maKH);
  ctx.db_dropIdx_ = () => undefined;
  ctx.db_resetMemo_ = () => undefined;
  ctx.memo_refresh_ = () => undefined;
  ctx.cache_bump_ = () => undefined;
  ctx.db_verifyRow_ = (_t, cur) => cur;

  // ---- Dữ liệu: ghi (cấp mã như db_nextIds_) ----
  ctx.db_nextIds_ = (t, n) => {
    const s = ctx.SCHEMA[t];
    const re = new RegExp(`^${s.prefix}(\\d+)$`);
    let max = Number(thuoc_tinh.get(`seq_${t}`) ?? 0);
    for (const r of lay(t)) {
      const m = re.exec(String(r[s.key] ?? ''));
      if (m) max = Math.max(max, Number(m[1]));
    }
    const ids = [];
    for (let i = 1; i <= n; i++) ids.push(s.prefix + String(max + i).padStart(s.pad, '0'));
    if (n > 0) thuoc_tinh.set(`seq_${t}`, String(max + n));
    return ids;
  };
  ctx.db_insertMany_ = (t, objs) => {
    if (!objs.length) return [];
    const s = ctx.SCHEMA[t];
    const ids = s.prefix ? ctx.db_nextIds_(t, objs.filter((o) => !o[s.key]).length) : [];
    let k = 0;
    for (const o of objs) if (!o[s.key]) o[s.key] = ids[k++];
    for (const o of objs) {
      lay(t).push(o);
      ghi.push({ bang: t, kieu: 'them', id: o[s.key], du_lieu: { ...o } });
    }
    return objs;
  };
  ctx.db_insert_ = (t, o) => ctx.db_insertMany_(t, [o])[0];
  ctx.db_insertFast_ = ctx.db_insert_;
  ctx.db_appendFast_ = (t, o) => ctx.db_insertMany_(t, [o])[0];
  ctx.db_update_ = (t, id, patch) => {
    const cur = ctx.db_find_(t, id);
    if (!cur) throw new Error(`Không tìm thấy ${t} ${id}`);
    Object.assign(cur, patch);
    ghi.push({ bang: t, kieu: 'sua', id: String(id), du_lieu: { ...patch } });
    return cur;
  };
  ctx.db_updateBulk_ = (t, list) => (list ?? []).map((x) => ctx.db_update_(t, x.id, x.patch));
  ctx.db_delete_ = (t, id) => {
    const i = lay(t).findIndex((r) => String(r[khoa(t)]) === String(id));
    if (i >= 0) lay(t).splice(i, 1);
    ghi.push({ bang: t, kieu: 'xoa', id: String(id) });
  };

  // ---- Hạ tầng Apps Script, quyền, thư: không làm gì, chỉ ghi lại ----
  ctx.withLock_ = (fn) => fn();
  ctx.bs_ensureCols_ = () => undefined;
  ctx.db_checkDates_ = () => undefined;
  ctx.nowStr_ = () => `${hom_nay} 06:00:00`;
  ctx.log_ = ghi_nhan_goi('log_');
  ctx.doc_send_ = ghi_nhan_goi('doc_send_');
  ctx.tb_push_ = ghi_nhan_goi('tb_push_');
  ctx.bc_notify_ = ghi_nhan_goi('bc_notify_');
  ctx.file_upload_ = ghi_nhan_goi('file_upload_');
  // Nội dung thư và QR không thuộc phạm vi golden (`golden-test-cong-no.md` mục 1, dòng "Không so").
  ctx.fin_nnMail_ = (kh, od, cfg) => {
    goi.push({ ham: 'fin_nnMail_', doi_so: [kh?.MaKH, cfg?.moc] });
    return { tieuDe: '', html: '', inline: null, tong: (od ?? []).reduce((a, x) => a + x.con, 0) };
  };
  ctx.rr_mail_ = ghi_nhan_goi('rr_mail_');
  ctx.vqr_cfg_ = () => ({ ok: false });
  ctx.appUrl_ = () => 'https://harness.invalid/exec';
  // Quyền và phạm vi đã được port và kiểm ở ADR-004 / phan-quyen.ts: ở đây cho qua.
  ctx.need_ = () => undefined;
  ctx.assertCustomer_ = () => undefined;
  ctx.mang_assert_ = () => undefined;
  ctx.scopeFilter_ = (_u, _t, rows) => rows;
  ctx.scopeUsers_ = () => ({});

  return { ctx, kho, ghi, goi, nguon };
}
