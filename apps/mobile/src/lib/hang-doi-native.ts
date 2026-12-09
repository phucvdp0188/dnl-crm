/** Nối hàng đợi ghi với kho file của máy, API và vòng đời app. Chỉ file này import module native cho hàng đợi. */
import type { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { cauMatHetPhien } from './canh-bao';
import { canhBao } from './canh-bao-chung';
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
    // Chưa đọc được kho (ví dụ SecureStore tạm lỗi): thử nạp lại, chưa nạp được thì hẹn lại, không gửi, không ghi.
    if (!hangDoi.sanSang() && !(await hangDoi.nap())) {
      hen = setTimeout(() => void chay(), lichThuLai(soLanThu++));
      return;
    }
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

  // Về khách (đăng xuất, hết phiên 401/403) hoặc mở app không còn phiên: không để thay đổi của ai nằm lại trên máy.
  // Chờ nạp xong để không bị nạp đè lên sau khi xóa. Mất mạng khi mở app KHÔNG phải về khách, hàng đợi giữ nguyên.
  let daNap: Promise<void> = Promise.resolve();
  const xoaNeuKhach = () => {
    if (phien.doc().trang_thai !== 'khach') return;
    void daNap.then(async () => {
      const n = hangDoi.doc().muc.length;
      await hangDoi.xoaTatCa();
      // Xóa im lặng là mất dữ liệu người dùng không biết: báo ở màn đăng nhập và sau khi đăng nhập lại.
      if (n > 0 && hangDoi.sanSang()) canhBao.them(cauMatHetPhien(n));
    });
  };

  const goHuyPhien = phien.theoDoi(() => {
    hangDoi.lamMoiAnh();
    if (phien.doc().trang_thai === 'da_dang_nhap') void chay();
    xoaNeuKhach();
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

  daNap = hangDoi.nap().then(() => undefined);
  void daNap.then(() => {
    if (nguoiHienTai()) void chay();
    xoaNeuKhach();
  });

  return () => {
    da_dong = true;
    huyHen();
    goHuyPhien();
    goHuyAppState.remove();
    goHuyHang();
  };
}
