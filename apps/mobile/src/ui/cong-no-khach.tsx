import { Text, View } from 'react-native';
import { api } from '../lib/he-thong';
import { chuHienThi, mauTuoiNo, nhanTuoiNo } from '../lib/cong-no';
import { hoacGach, ngay, nhan, tien } from '../lib/dinh-dang';
import { useDanhSachCursor } from '../lib/hooks';
import { lay } from '../lib/loi-api';
import { Dong, Muc, Nhan, NutChu, The, TieuDeThe } from './khung';
import { useTheme } from './theme';

/**
 * Công nợ còn phải thu của một khách (chỉ đọc). Chỉ gắn khi người dùng có `CN_XEM`.
 * Nhóm `cong-no` nằm trong cache offline nên mở lại được khi mất mạng. Lỗi (kể cả 403) thì ẩn phần này,
 * không làm hỏng màn khách.
 */
export function CongNoKhach({ khachHangId }: { khachHangId: string }) {
  const { c, f } = useTheme();
  const { q, rows } = useDanhSachCursor(['cong-no', 'khach', khachHangId], (cursor) =>
    lay(
      api.GET('/v1/receivables', {
        params: { query: { khach_hang_id: khachHangId, con_no: 'true', limit: 50, cursor } },
      }),
    ),
  );
  const rong = (chu: string) => (
    <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>{chu}</Text>
  );
  const tong = q.data?.pages[0]?.tong;
  if (q.isError && !q.data) return null;
  return (
    <Muc tieu_de="Công nợ">
      {q.isPending ? (
        rong('Đang tải công nợ…')
      ) : tong ? (
        <>
          <The>
            <Dong nhan="Tổng còn nợ" gia_tri={tien(tong.con_lai)} />
            <Dong nhan="Số dòng" gia_tri={String(tong.so_dong)} />
          </The>
          {rows.length === 0 ? (
            rong('Không có công nợ còn phải thu.')
          ) : (
            <>
              {rows.map((r) => (
                <The key={r.id} testID="the-cong-no">
                  <TieuDeThe chu={r.code} />
                  <Nhan chu={nhanTuoiNo(r.tuoi_no)} mau={mauTuoiNo(r.tuoi_no)} />
                  <Dong nhan="Dịch vụ" gia_tri={hoacGach(r.ma_dv)} />
                  <Dong nhan="Kỳ" gia_tri={hoacGach(r.ky)} />
                  <Dong nhan="Còn lại" gia_tri={tien(r.con_lai)} />
                  <Dong nhan="Hạn thanh toán" gia_tri={ngay(r.han_tt)} />
                  {r.so_ngay_qua_han > 0 ? (
                    <Dong nhan="Quá hạn" gia_tri={`${r.so_ngay_qua_han} ngày`} />
                  ) : null}
                  <Dong nhan="Trạng thái" gia_tri={nhan('TT_CN', r.trang_thai)} />
                </The>
              ))}
              <View style={{ gap: 8 }}>
                <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.sm }}>
                  {chuHienThi(rows.length, tong.so_dong)}
                </Text>
                {q.hasNextPage ? (
                  <NutChu
                    nhan="Tải thêm"
                    phu
                    dangLam={q.isFetchingNextPage}
                    onPress={() => void q.fetchNextPage()}
                  />
                ) : null}
              </View>
            </>
          )}
        </>
      ) : null}
    </Muc>
  );
}
