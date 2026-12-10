// Sinh vector golden bằng CHÍNH mã cũ (chỉ đọc) trong node:vm.
// Chạy: node tools/legacy/golden-viec-dinh-ky/sinh.mjs [--ra docs/input/golden/viec-dinh-ky]
// Biến môi trường: LEGACY_DIR (mặc định E:/Home_PC/DNL_CRM_v1), TZ (bắt buộc Asia/Ho_Chi_Minh).
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KICH_BAN_BAO_CAO } from './bo-a/bao-cao.mjs';
import { KICH_BAN_BANG_VIEC } from './bo-a/bang-viec.mjs';
import { KICH_BAN_KHOA_SO } from './bo-a/khoa-so.mjs';
import { KICH_BAN_KPI } from './bo-a/kpi.mjs';
import { KICH_BAN_LICH } from './bo-a/lich.mjs';
import { KICH_BAN_SINH_VIEC } from './bo-a/sinh-viec.mjs';
import { tao_moi_truong } from './moi-truong.mjs';
import { doc_nguon, dong_nguon } from './nguon.mjs';

const GOC_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

const NHOM_BO_A = [
  { file: 'a-sinh-viec.jsonl', nhom: 'G1–G4, G14', kich_ban: KICH_BAN_SINH_VIEC },
  { file: 'a-lich.jsonl', nhom: 'G5–G6', kich_ban: KICH_BAN_LICH },
  { file: 'a-bang-viec.jsonl', nhom: 'G7–G10, G15', kich_ban: KICH_BAN_BANG_VIEC },
  { file: 'a-kpi.jsonl', nhom: 'G11–G13', kich_ban: KICH_BAN_KPI },
  { file: 'a-khoa-so.jsonl', nhom: 'G16–G17, G23', kich_ban: KICH_BAN_KHOA_SO },
  { file: 'a-bao-cao.jsonl', nhom: 'G18–G22', kich_ban: KICH_BAN_BAO_CAO },
];

/** Thứ tự khóa cố định để file vector không đổi giữa hai lần sinh. */
function on_dinh(v) {
  if (v === undefined) return null;
  if (v === null || typeof v !== 'object') {
    return typeof v === 'number' && !Number.isFinite(v) ? String(v) : v;
  }
  if (Array.isArray(v)) return v.map(on_dinh);
  const ra = {};
  for (const k of Object.keys(v).sort()) {
    if (k === '_row') continue;
    ra[k] = on_dinh(v[k]);
  }
  return ra;
}

function chay_kich_ban(kb, nguon) {
  const { ctx, ghi } = tao_moi_truong({ du_lieu: kb.du_lieu, hom_nay: kb.hom_nay, nguon });
  const dong = {
    id: kb.id,
    mo_ta: kb.mo_ta,
    ham: kb.ham,
    hom_nay: kb.hom_nay,
    dau_vao: on_dinh({ du_lieu: kb.du_lieu, args: kb.args }),
  };
  try {
    dong.ket_qua = on_dinh(kb.chay(ctx, kb.args));
  } catch (e) {
    // Lỗi của chính harness (thiếu hàm, sai kiểu) không được biến thành "kỳ vọng từ chối".
    if (e?.name && e.name !== 'Error') throw new Error(`${kb.id}: ${e.name}: ${e.message}`);
    dong.ket_qua = { loi: String(e?.message ?? e) };
  }
  if (ghi.length) dong.ghi = on_dinh(ghi);
  return dong;
}

function main() {
  const i = process.argv.indexOf('--ra');
  const thu_muc = resolve(GOC_REPO, i > 0 ? process.argv[i + 1] : 'docs/input/golden/viec-dinh-ky');

  const nguon = doc_nguon();
  const dau = dong_nguon(nguon, tao_moi_truong({ nguon }).ctx);
  mkdirSync(thu_muc, { recursive: true });

  const thay = new Set();
  let tong = 0;
  let loi = 0;
  for (const nhom of NHOM_BO_A) {
    const dong = [JSON.stringify({ ...dau, nhom: nhom.nhom, so_vector: nhom.kich_ban.length })];
    for (const kb of nhom.kich_ban) {
      if (thay.has(kb.id)) throw new Error(`Trùng id vector: ${kb.id}`);
      thay.add(kb.id);
      const v = chay_kich_ban(kb, nguon);
      if (v.ket_qua && typeof v.ket_qua === 'object' && 'loi' in v.ket_qua) loi += 1;
      dong.push(JSON.stringify(v));
    }
    writeFileSync(resolve(thu_muc, nhom.file), `${dong.join('\n')}\n`, 'utf8');
    tong += nhom.kich_ban.length;
    console.log(`${nhom.file}: ${nhom.kich_ban.length} vector (${nhom.nhom})`);
  }
  console.log(`Tổng ${tong} vector, trong đó ${loi} vector kỳ vọng lỗi (ca từ chối).`);
}

main();
