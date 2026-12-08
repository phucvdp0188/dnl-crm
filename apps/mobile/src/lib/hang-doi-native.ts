/** Nối hàng đợi ghi với kho file của máy, API và vòng đời app. Chỉ file này import module native cho hàng đợi. */
import type { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { taoGui } from './ghi-gui';
import { api, phien } from './he-thong';
import { lichThuLai, sinhKhoaMoi, taoHangDoi } from './hang-doi';
import { khoFile } from './luu-tru-native';

function nguoiHienTai(): string | null {
  const p = phien.doc();
  return p.trang_thai === 'da_dang_nhap' ? p.me.id : null;
}

export const hangDoi = taoHangDoi({
  kho: khoFile('dnl-hang-doi.json'),
  gui: taoGui(api),
  nguoiHienTai,
  sinhKhoa: sinhKhoaMoi,
});

/**
 * Nạp hàng đợi, gửi những gì còn chờ khi có phiên, thử lại theo lịch tăng dần và khi app về foreground.
 * Gửi xong (hoặc bị từ chối) thì làm mới dữ liệu đang hiển thị. Trả về hàm dọn.
 */
export function khoiDongHangDoi(qc: QueryClient): () => void {
  let soLanThu = 0;
  let hen: ReturnType<typeof setTimeout> | null = null;
  let da_dong = false;

  const huyHen = () => {
    if (hen) clearTimeout(hen);
    hen = null;
  };

  const chay = async () => {
    huyHen();
    if (da_dong) return;
    const truoc = hangDoi.doc().cuaToi.filter((m) => m.trang_thai === 'cho').length;
    await hangDoi.xa();
    const con = hangDoi.doc().cuaToi.filter((m) => m.trang_thai === 'cho').length;
    if (truoc > con) void qc.invalidateQueries();
    if (con > 0 && !da_dong) {
      hen = setTimeout(() => void chay(), lichThuLai(soLanThu++));
    } else {
      soLanThu = 0;
    }
  };

  const goHuyPhien = phien.theoDoi(() => {
    hangDoi.lamMoiAnh();
    if (phien.doc().trang_thai === 'da_dang_nhap') void chay();
  });
  const goHuyAppState = AppState.addEventListener('change', (s) => {
    if (s === 'active') {
      soLanThu = 0;
      void chay();
    }
  });
  // Mục mới xếp hàng mà chưa gửi được: lên lịch thử lại.
  const goHuyHang = hangDoi.theoDoi(() => {
    if (
      !hen &&
      hangDoi.doc().cuaToi.some((m) => m.trang_thai === 'cho') &&
      !hangDoi.doc().dangGui
    ) {
      hen = setTimeout(() => void chay(), lichThuLai(soLanThu++));
    }
  });

  void hangDoi.nap().then(() => {
    if (nguoiHienTai()) void chay();
  });

  return () => {
    da_dong = true;
    huyHen();
    goHuyPhien();
    goHuyAppState.remove();
    goHuyHang();
  };
}
