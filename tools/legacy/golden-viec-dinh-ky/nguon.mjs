// Đọc mã cũ CHỈ ĐỌC từ LEGACY_DIR (mặc định E:\Home_PC\DNL_CRM_v1).
// Không chép file vào repo, không clasp, không gọi Google API.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { thu_muc_ma_cu } from '../golden-cong-no/nguon.mjs';

/**
 * Thứ tự nạp: hằng số → hàm dùng chung → nghiệp vụ.
 * Thiếu một file thì các hook `typeof X === 'function'` im lặng đổi hành vi (xem README).
 */
export const FILE_NGUON = [
  'Config.js',
  'Db.js',
  'Backup.js', // chỉ để có tên hàm; sl_setSetting_ bị stub
  'Templates.js', // fmtMoney_, viDate_
  'Sales.js',
  'Leads.js', // kh_mailTo_
  'Tasks.js', // tpl_period_, tpl_match_, task_plan_
  'Business.js', // userName_
  'Handover.js',
  'Billing.js', // dv_catalog_
  'Auth.js', // can_, scopeUsers_, isStaff_, mang_*, sanitize_
  'Manage.js', // ct_ruleOk_, ct_typesFor_
  'Portal.js', // kh_keToan_, dv_laKeToan_
  'Bosung.js', // bs_noTpl_
  'Workflow.js', // cv_assertUnlocked_
  'Hoso.js', // bhs_list_
  'Reports.js', // bc_*
  'TaxData.js', // tk_han_, tk_eom_
  'BangViec.js', // bv_*, lich_*, pm_*
];

/** { thu_muc, file: [{ ten, sha256, ma }] } */
export function doc_nguon(thu_muc = thu_muc_ma_cu()) {
  const file = FILE_NGUON.map((ten) => {
    const ma = readFileSync(join(thu_muc, ten), { encoding: 'utf8', flag: 'r' });
    return { ten, sha256: createHash('sha256').update(ma, 'utf8').digest('hex'), ma };
  });
  return { thu_muc, file };
}

/** Dòng đầu mỗi file vector: biết vector sinh từ bản mã nào. */
export function dong_nguon(nguon, ctx) {
  const file = {};
  for (const f of nguon.file) {
    const ban = ctx?.BUILD_?.[f.ten.replace(/\.js$/, '')];
    file[f.ten] = `${ban ? `${ban} ` : ''}sha256:${f.sha256.slice(0, 16)}`;
  }
  return { nguon: file, sinh_boi: 'tools/legacy/golden-viec-dinh-ky/sinh.mjs' };
}
