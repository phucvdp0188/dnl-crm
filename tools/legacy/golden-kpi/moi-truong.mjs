// Môi trường chạy mã cũ cho golden KPI (K25): nạp thêm Kpi.js, Manage.js, Workflow.js, Projects.js…
// Đọc CHỈ ĐỌC; dùng lại stub của golden công nợ. Mặc định bản mã 3.16.30.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInContext } from 'node:vm';

import { tao_moi_truong } from '../golden-cong-no/moi-truong.mjs';

const THU_MUC = process.env.LEGACY_DIR ?? 'E:/Home_PC/DNL_CRM_v1_moi';

/** Thứ tự: hằng số → hàm dùng chung → nghiệp vụ. */
const FILE_NGUON = [
  'Config.js',
  'Db.js',
  'Templates.js', // fmtMoney_
  'Auth.js', // scopeUsers_, can_, isStaff_
  'Business.js', // userName_
  'Qr.js', // vqr_ascii_
  'Sales.js', // GT_CB
  'Billing.js', // dv_catalog_
  'Tasks.js', // cv_list_
  'Bosung.js', // bs_range_
  'Projects.js', // da_members_, da_doanhThu_
  'Workflow.js', // perf_stats_, cv_openDeps_, dx_*
  'Manage.js', // kk_*
  'Kpi.js', // kpi_*, l3p_*
];

export const nguon = {
  thu_muc: THU_MUC,
  file: FILE_NGUON.map((ten) => {
    const ma = readFileSync(join(THU_MUC, ten), { encoding: 'utf8', flag: 'r' });
    return { ten, ma, sha256: createHash('sha256').update(ma, 'utf8').digest('hex') };
  }),
};

export function dong_nguon(ten_file) {
  return Object.fromEntries(
    nguon.file.filter((f) => ten_file.includes(f.ten)).map((f) => [f.ten, `sha256:${f.sha256.slice(0, 16)}`]), // prettier-ignore
  );
}

export function tao_moi_truong_kpi(du_lieu, hom_nay) {
  const mt = tao_moi_truong({ du_lieu, hom_nay, nguon });
  const { ctx } = mt;
  // Stub của golden công nợ thay quyền và phạm vi; golden này cần bản thật.
  runInContext(nguon.file.find((f) => f.ten === 'Auth.js').ma, ctx, { filename: 'Auth.js' });
  // Không tạo sheet, không nạp cài đặt mặc định: kịch bản tự đưa bảng cấu hình vào.
  for (const f of ['kpi_ensure_', 'l3p_ensure_', 'mg_ensure_', 'wf_ensure_']) ctx[f] = () => undefined; // prettier-ignore
  return mt;
}

/** Chạy một lời gọi, trả JSON thuần (lỗi của mã cũ ghi thành `{ loi }`). */
export function goi(fn) {
  try {
    return JSON.parse(JSON.stringify(fn() ?? null));
  } catch (e) {
    return { loi: String(e?.message ?? e) };
  }
}
