// usage: node schema_doc.js <Config.js> <headers.csv> <out.md>
const fs = require('fs'), vm = require('vm');
const [cfgPath, csvPath, outPath] = process.argv.slice(2);
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(cfgPath, 'utf8'), ctx);
const { SCHEMA, E, PERMISSIONS, ROLES, TABLE_ACL, HIDDEN_FOR_CUSTOMER, HIDDEN_NO_COST, APP_VERSION, SESSION_SECONDS } = ctx;
const rows = {};
fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/).slice(1).forEach(l => {
  const m = /^([^,]+),([^,]*),([^,]*),"(.*)"$/.exec(l); rows[m[1]] = { n: +m[2], h: m[4].split('|') };
});
const enumName = v => { for (const k in E) if (E[k] === v) return 'E.' + k; return null; };
const fmtType = c => {
  const t = c[2] || 's'; const x = c[3];
  if (Array.isArray(x)) { const en = enumName(x); return t + ' (' + (en || 'enum') + ')'; }
  if (x !== undefined && x !== null && x !== '') return t + ' (' + String(x) + ')';
  return t;
};
const esc = s => String(s === undefined ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const L = [];
L.push('# Schema hệ thống cũ (Google Sheets) – DNL CRM ' + APP_VERSION);
L.push('');
L.push('> Sinh tự động từ `E:\\Home_PC\\DNL_CRM_v1\\Config.js` (SCHEMA, E, PERMISSIONS, TABLE_ACL, HIDDEN_*) và đối chiếu với `docs/input/headers.csv` (tiêu đề thật + số dòng, đọc 2026-11-27).');
L.push('> Không chứa dữ liệu khách hàng. Cột "Thứ tự trên Sheet" = vị trí cột thật (1-based); khác SCHEMA ở 7 bảng nhưng không ảnh hưởng vì `Db.js` ánh xạ theo tên.');
L.push('');
L.push('## Quy ước kiểu cột (`Config.js`, `Db.js:db_norm_`)');
L.push('`s` chuỗi · `n` số · `d` ngày yyyy-MM-dd · `e` enum · `u` mã người dùng · `k` mã khách hàng · `f` file/link · `t` văn bản dài · `j` JSON · `p` bí mật (ẩn) · các kiểu tham chiếu khác (`dm:<nhóm>`, `dv`, `ky`, `kym`, `lh`, `ngt`, `dt`…) ghi nguyên văn trong ngoặc.');
L.push('');
L.push('Hằng số: `SESSION_SECONDS` = ' + SESSION_SECONDS + ' · Vai trò (`ROLES`): ' + Object.keys(ROLES).map(k => k + '=' + ROLES[k]).join(', '));
L.push('');
L.push('## Mục lục (' + Object.keys(SCHEMA).length + ' bảng)');
L.push('| Bảng | Nhãn | Khóa | Tiền tố mã | Số cột | Số dòng (2026-11-27) | ACL đọc / ghi / phạm vi |');
L.push('|---|---|---|---|---|---|---|');
Object.keys(SCHEMA).forEach(n => {
  const s = SCHEMA[n], a = TABLE_ACL[n] || {};
  L.push('| [' + n + '](#' + n.toLowerCase() + ') | ' + esc(s.label) + ' | ' + s.key + ' | ' + (s.prefix || '–') + ' | ' + s.cols.length + ' | ' + (rows[n] ? rows[n].n : '⚠ không có tab') + ' | ' + esc([a.read, a.write, a.scope].map(x => x || '–').join(' / ')) + ' |');
});
L.push('');
Object.keys(SCHEMA).forEach(n => {
  const s = SCHEMA[n], r = rows[n];
  L.push('### ' + n);
  L.push(esc(s.label) + ' · khóa `' + s.key + '` · tiền tố `' + (s.prefix || '') + '`' + (s.pad ? ' (đệm ' + s.pad + ' số)' : '') + ' · ' + (r ? r.n + ' dòng' : '⚠ không có tab'));
  const hc = HIDDEN_FOR_CUSTOMER[n] || [], hn = HIDDEN_NO_COST[n] || [];
  L.push('');
  L.push('| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |');
  L.push('|---|---|---|---|---|---|---|');
  s.cols.forEach((c, i) => {
    const pos = r ? r.h.indexOf(c[0]) + 1 : 0;
    L.push('| ' + (i + 1) + ' | `' + c[0] + '` | ' + esc(c[1]) + ' | ' + esc(fmtType(c)) + ' | ' + (pos || '⚠ thiếu') + ' | ' + (hc.indexOf(c[0]) >= 0 ? 'x' : '') + ' | ' + (hn.indexOf(c[0]) >= 0 ? 'x' : '') + ' |');
  });
  L.push('');
});
L.push('## Enum (`Config.js:E`)');
Object.keys(E).forEach(k => { L.push('- `E.' + k + '`: ' + (Array.isArray(E[k]) ? E[k].map(esc).join(' · ') : esc(JSON.stringify(E[k])))); });
L.push('');
L.push('## Quyền chức năng mặc định (`Config.js:PERMISSIONS`)');
L.push('> Ma trận thật trong sheet `CH_PhanQuyen` trùng 100% với bảng dưới (V6 ✓ 2026-11-27); sheet có 6 dòng trùng lặp: DX_TAO, DX_XEM, DX_CHI, HQ_XEM, KPI_XEM, KPI_CHOT.');
L.push('');
L.push('| Mã | Mô tả | NV | TN | QL | KH |');
L.push('|---|---|---|---|---|---|');
PERMISSIONS.forEach(p => L.push('| `' + p[0] + '` | ' + esc(p[1]) + ' | ' + p.slice(2, 6).map(v => v === 'Có' || v === true || v === 1 ? 'x' : '').join(' | ') + ' |'));
L.push('');
fs.writeFileSync(outPath, L.join('\n'), 'utf8');
console.log('tables', Object.keys(SCHEMA).length, 'enums', Object.keys(E).length, 'perms', PERMISSIONS.length, 'sample perm', JSON.stringify(PERMISSIONS[0]), 'sample col', JSON.stringify(SCHEMA.KhachHang.cols[9]), 'acl sample', JSON.stringify(TABLE_ACL.KhachHang), 'hidden', JSON.stringify(HIDDEN_FOR_CUSTOMER).slice(0, 200));
