'use client';

/** Trang công khai để khách xem biên bản đối chiếu và xác nhận (không đăng nhập). */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CacTruong, Form, LoiHop, O, OVan, Tai, The, Truong } from '../../components/ui';
import { api, API_URL, lay, type LoiApi } from '../../lib/api';
import { ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { BangSo } from '../cong-no/bang-so';
import { soDuKhach } from '../cong-no/quy-tac-van-hanh';

type QuyetDinh = S['ReconciliationRespond']['quyet_dinh'];

export function DoiChieuCongKhai({ token }: { token: string }) {
  // Không tự tải lại: khách xác nhận đúng nội dung đang nhìn thấy (số liệu đã chụp trong biên bản).
  const q = useQuery({
    queryKey: ['public-reconciliation', token],
    queryFn: () =>
      lay(api.GET('/v1/public/reconciliations/{token}', { params: { path: { token } } })),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [chon, setChon] = useState<QuyetDinh>('dong_y');
  const [ten, setTen] = useState('');
  const [yKien, setYKien] = useState('');
  const [soTien, setSoTien] = useState('');

  const m = useMutation<unknown, LoiApi, S['ReconciliationRespond']>({
    mutationFn: (body) =>
      lay(
        api.POST('/v1/public/reconciliations/{token}:respond', {
          params: { path: { token } },
          body,
        }),
      ),
    onSuccess: () => q.refetch(),
    onError: async (e) => {
      // Đã được phản hồi hoặc link vừa đổi: hiện trạng thái mới nhất.
      if (e.status === 409 || e.status === 404 || e.status === 410) await q.refetch();
    },
  });
  const so = soDuKhach(soTien);
  const lech = chon === 'chenh_lech';

  return (
    <main className="cong-khai">
      <Tai q={q}>
        {(b) => (
          <>
            <header>
              <p>
                <strong>{b.cong_ty}</strong>
              </p>
              <h1>Biên bản đối chiếu công nợ {b.code}</h1>
            </header>
            <LoiHop loi={m.error} />
            <The ten="Số liệu đối chiếu">
              <CacTruong anThieu>
                <Truong ten="Khách hàng">{b.ten_khach}</Truong>
                <Truong ten="Mã số thuế">{b.mst}</Truong>
                <Truong ten="Từ ngày">{b.tu_ngay ? ngay(b.tu_ngay) : 'Từ đầu'}</Truong>
                <Truong ten="Đến ngày">{ngay(b.den_ngay)}</Truong>
              </CacTruong>
              <BangSo so={b} />
              <p>
                Số dư cuối kỳ bằng chữ: <em>{b.bang_chu}</em>.
              </p>
              <p>
                <a
                  href={`${API_URL}/v1/public/reconciliations/${encodeURIComponent(token)}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Xem bản PDF
                </a>
              </p>
              <p className="mo">Link có hiệu lực đến {ngay(b.han_link)}.</p>
            </The>
            {b.cho_phep_phan_hoi ? (
              <The ten="Xác nhận của quý khách">
                <Form
                  nut="Gửi xác nhận"
                  dangGui={m.isPending || q.isFetching}
                  voHieu={lech && (so === null || (!yKien.trim() && so === undefined))}
                  onGui={() =>
                    m.mutate({
                      quyet_dinh: chon,
                      ...(ten.trim() ? { ten: ten.trim() } : {}),
                      ...(yKien.trim() ? { y_kien: yKien.trim() } : {}),
                      ...(lech && typeof so === 'number' ? { so_tien: so } : {}),
                    })
                  }
                >
                  <fieldset className="rong">
                    <legend>Quyết định</legend>
                    <label style={{ display: 'block' }}>
                      <input
                        type="radio"
                        name="quyet_dinh"
                        checked={!lech}
                        onChange={() => setChon('dong_y')}
                      />{' '}
                      Đồng ý số liệu
                    </label>
                    <label style={{ display: 'block' }}>
                      <input
                        type="radio"
                        name="quyet_dinh"
                        checked={lech}
                        onChange={() => setChon('chenh_lech')}
                      />{' '}
                      Có chênh lệch
                    </label>
                  </fieldset>
                  <O
                    ten="Họ tên người xác nhận"
                    autoComplete="name"
                    maxLength={200}
                    value={ten}
                    onChange={(e) => setTen(e.target.value)}
                  />
                  {lech ? (
                    <O
                      ten="Số dư theo sổ của quý khách (₫)"
                      goiY={
                        so === null
                          ? 'Số tiền không hợp lệ.'
                          : 'Ghi số dư hoặc nội dung chênh lệch bên dưới.'
                      }
                      value={soTien}
                      onChange={(e) => setSoTien(e.target.value)}
                    />
                  ) : null}
                  <OVan
                    ten={lech ? 'Nội dung chênh lệch' : 'Ý kiến thêm'}
                    maxLength={4000}
                    value={yKien}
                    onChange={(e) => setYKien(e.target.value)}
                  />
                </Form>
              </The>
            ) : (
              <div role="status" className="bao tot">
                {b.kh_luc ? (
                  <>
                    Đã ghi nhận xác nhận lúc {thoiDiem(b.kh_luc)}: {nhan('TT_DC', b.trang_thai)}.
                    {b.kh_so_tien !== null && b.kh_so_tien !== undefined
                      ? ` Số dư quý khách ghi: ${tien(b.kh_so_tien)}.`
                      : ''}
                    {b.kh_y_kien ? ` Ý kiến: ${b.kh_y_kien}` : ''}
                  </>
                ) : (
                  `Biên bản đang ở trạng thái ${nhan('TT_DC', b.trang_thai)}, không nhận xác nhận.`
                )}
              </div>
            )}
          </>
        )}
      </Tai>
    </main>
  );
}
