// Môi trường chạy mã cũ cho module việc định kỳ: dùng lại khung công nợ (bảng trong bộ nhớ, stub Google),
// rồi trả lại quyền và phạm vi THẬT vì G15, G19, G21 so đúng các quy tắc đó.
import { runInContext } from 'node:vm';

import { tao_moi_truong as tao_khung } from '../golden-cong-no/moi-truong.mjs';

export function tao_moi_truong({ du_lieu = {}, hom_nay = '2026-12-10', nguon }) {
  const mt = tao_khung({ du_lieu, hom_nay, nguon });
  const { ctx, kho, ghi, goi } = mt;

  // Khung công nợ stub need_, scopeUsers_…; nạp lại Auth.js để lấy bản thật.
  const auth = nguon.file.find((f) => f.ten === 'Auth.js');
  runInContext(auth.ma, ctx, { filename: 'Auth.js' });

  // Coi như các bước nâng cấp một lần đã chạy: harness không được sửa dữ liệu mẫu hay mở Sheet.
  const thuoc_tinh = ctx.PropertiesService.getScriptProperties();
  thuoc_tinh.setProperty('BV_SETUP', '3.12.3');
  thuoc_tinh.setProperty('PM_SETUP', ctx.PM_VER);
  thuoc_tinh.setProperty('CT_SETUP', '3.12.2');
  thuoc_tinh.setProperty('LICH_SETUP', ctx.LICH_VER);

  const ghi_nhan = (ham) =>
    function () {
      goi.push({ ham });
      return null;
    };
  ctx.wf_onTaskDone_ = ghi_nhan('wf_onTaskDone_');
  ctx.zl_notify_ = ghi_nhan('zl_notify_');
  ctx.zl_status_ = () => ({ bat: false });
  ctx.MailApp.sendEmail = ghi_nhan('MailApp.sendEmail');
  ctx.bc_notifyCustomerUsers_ = ghi_nhan('bc_notifyCustomerUsers_');
  ctx.sl_setSetting_ = (ten, gia_tri) => {
    const bang = (kho.CH_DanhMuc = kho.CH_DanhMuc ?? []);
    const cu = bang.find((r) => r.Nhom === 'CaiDat' && String(r.GiaTri).split('=')[0].trim() === ten);
    if (cu) cu.GiaTri = `${ten}=${gia_tri}`;
    else bang.push({ ID: `CD-${ten}`, Nhom: 'CaiDat', GiaTri: `${ten}=${gia_tri}` });
    ghi.push({ bang: 'CH_DanhMuc', kieu: 'cai_dat', id: ten, du_lieu: { gia_tri } });
  };

  return mt;
}
