// Đọc mã cũ CHỈ ĐỌC từ LEGACY_DIR (mặc định E:\Home_PC\DNL_CRM_v1).
// Không chép file vào repo, không clasp, không gọi Google API.
import { createHash } from 'node:crypto';
import { openSync, readSync, closeSync, fstatSync, constants } from 'node:fs';
import { join } from 'node:path';

/** Các file cần nạp, theo thứ tự: hằng số → hàm dùng chung → nghiệp vụ. */
export const FILE_NGUON = [
  'Config.js', // TZ, SCHEMA, enum, TABLE_ACL
  'Db.js', // money_, ymd_, nextWorkday_, setting_, kyThang_, kyQuy_, diffDays_…
  'Templates.js', // fmtMoney_, viDate_
  'Sales.js', // imp_asc_, imp_date_, don_lines_, GT_CB
  'Leads.js', // kh_mailTo_
  'Tasks.js', // kh_activeServices_
  'Business.js', // userName_
  'Handover.js', // kyVi_ (nhãn kỳ trong DienGiai)
  'Billing.js', // dv_catalog_ … debt_quickPay_
  'Finance.js', // fin_ledger_ … rr_scan_
];

/** Mở chế độ chỉ đọc (O_RDONLY) và đọc nguyên văn, không bao giờ ghi vào thư mục mã cũ. */
function doc_chi_doc(duong_dan) {
  const fd = openSync(duong_dan, constants.O_RDONLY);
  try {
    const n = fstatSync(fd).size;
    const buf = Buffer.allocUnsafe(n);
    let da = 0;
    while (da < n) {
      const r = readSync(fd, buf, da, n - da, da);
      if (r <= 0) break;
      da += r;
    }
    return buf.subarray(0, da).toString('utf8');
  } finally {
    closeSync(fd);
  }
}

export function thu_muc_ma_cu() {
  return process.env.LEGACY_DIR ?? 'E:/Home_PC/DNL_CRM_v1';
}

/** { thu_muc, file: [{ ten, sha256, ma }] } */
export function doc_nguon(thu_muc = thu_muc_ma_cu()) {
  const file = FILE_NGUON.map((ten) => {
    const ma = doc_chi_doc(join(thu_muc, ten));
    return { ten, sha256: createHash('sha256').update(ma, 'utf8').digest('hex'), ma };
  });
  return { thu_muc, file };
}

/** Dòng `nguon` ghi đầu mỗi file vector: biết vector sinh từ bản mã nào. */
export function dong_nguon(nguon, ctx) {
  const file = {};
  for (const f of nguon.file) {
    const ban = ctx?.BUILD_?.[f.ten.replace(/\.js$/, '')];
    file[f.ten] = `${ban ? `${ban} ` : ''}sha256:${f.sha256.slice(0, 16)}`;
  }
  return { nguon: file, sinh_boi: 'tools/legacy/golden-cong-no/sinh.mjs' };
}
