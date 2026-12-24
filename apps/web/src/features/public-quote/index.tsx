'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  O,
  OVan,
  Tai,
  The,
  Truong,
} from '../../components/ui';
import { api, API_URL, lay, type LoiApi } from '../../lib/api';
import { ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

type QuyetDinh = S['QuoteDecision']['quyet_dinh'];

const LUA_CHON: { ma: QuyetDinh; nhan: string }[] = [
  { ma: 'dong_y', nhan: 'Đồng ý báo giá' },
  { ma: 'yeu_cau_sua', nhan: 'Yêu cầu điều chỉnh' },
  { ma: 'tu_choi', nhan: 'Từ chối' },
];

export function BaoGiaCongKhai({ token }: { token: string }) {
  // Không tự tải lại: `:decide` gửi `version` của đúng nội dung khách đang nhìn thấy.
  const q = useQuery({
    queryKey: ['public-quote', token],
    queryFn: () => lay(api.GET('/v1/public/quotes/{token}', { params: { path: { token } } })),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [chon, setChon] = useState<QuyetDinh>('dong_y');
  const [ten, setTen] = useState('');
  const [yKien, setYKien] = useState('');
  const [daDoi, setDaDoi] = useState(false);

  const m = useMutation<unknown, LoiApi, S['QuoteDecision']>({
    mutationFn: (body) =>
      lay(api.POST('/v1/public/quotes/{token}:decide', { params: { path: { token } }, body })),
    onMutate: () => setDaDoi(false),
    onSuccess: () => q.refetch(),
    onError: async (e) => {
      if (e.status !== 409) return;
      if (e.code === 'bao_gia_da_thay_doi') setDaDoi(true);
      await q.refetch();
    },
  });

  return (
    <main className="cong-khai">
      <Tai q={q}>
        {(b) => (
          <>
            <header>
              <p>
                <strong>{b.cong_ty}</strong>
              </p>
              <h1>Báo giá {b.code}</h1>
            </header>
            {daDoi ? (
              <p role="alert" className="bao loi">
                Báo giá vừa được cập nhật. Nội dung dưới đây là bản mới nhất, vui lòng xem lại rồi
                phản hồi.
              </p>
            ) : (
              <LoiHop loi={m.error} />
            )}
            <The>
              {b.loi_mo_dau ? <p>{b.loi_mo_dau}</p> : null}
              <CacTruong anThieu>
                <Truong ten="Khách hàng">{b.ten_khach}</Truong>
                <Truong ten="Mã số thuế">{b.mst}</Truong>
                <Truong ten="Ngày lập">{ngay(b.ngay_lap)}</Truong>
                <Truong ten="Hiệu lực đến">{ngay(b.hieu_luc_den)}</Truong>
              </CacTruong>
              <Bang
                moTa="Dịch vụ trong báo giá"
                rows={b.dong.map((d) => ({ ...d, id: String(d.stt) }))}
                cot={[
                  {
                    ten: 'Dịch vụ',
                    o: (d) => (
                      <>
                        {d.ten_dv} {d.tuy_chon ? <Nhan>Tùy chọn</Nhan> : null}
                        {d.ncc_thu ? <Nhan>Thanh toán cho nhà cung cấp</Nhan> : null}
                        {d.ghi_chu ? <div className="mo">{d.ghi_chu}</div> : null}
                      </>
                    ),
                  },
                  { ten: 'Số lượng', so: true, o: (d) => d.so_luong ?? 1 },
                  { ten: 'Đơn giá', so: true, o: (d) => tien(d.don_gia) },
                  { ten: 'VAT', o: (d) => nhan('VAT', d.thue_vat) },
                  { ten: 'Thành tiền', so: true, o: (d) => tien(d.thanh_tien) },
                ]}
              />
              <p>
                Trước thuế {tien(b.tong_truoc_thue)} · VAT {tien(b.tien_vat)} ·{' '}
                <strong>Tổng cộng {tien(b.tong_tien)}</strong>
              </p>
              {b.gia_tri_gt ? <p>Trả trực tiếp cho nhà cung cấp: {tien(b.gia_tri_gt)}</p> : null}
              <p>
                <a
                  href={`${API_URL}/v1/public/quotes/${encodeURIComponent(token)}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Xem bản PDF
                </a>
              </p>
            </The>
            {b.cho_phep_phan_hoi ? (
              <The ten="Phản hồi của quý khách">
                <Form
                  nut="Gửi phản hồi"
                  dangGui={m.isPending || q.isFetching}
                  onGui={() =>
                    m.mutate({ version: b.version, quyet_dinh: chon, ten, y_kien: yKien })
                  }
                >
                  <fieldset className="rong">
                    <legend>Quyết định</legend>
                    {LUA_CHON.map((l) => (
                      <label key={l.ma} style={{ display: 'block' }}>
                        <input
                          type="radio"
                          name="quyet_dinh"
                          checked={chon === l.ma}
                          onChange={() => setChon(l.ma)}
                        />
                        {l.nhan}
                      </label>
                    ))}
                  </fieldset>
                  <O
                    ten="Họ tên người phản hồi"
                    autoComplete="name"
                    required={chon === 'dong_y'}
                    maxLength={120}
                    value={ten}
                    onChange={(e) => setTen(e.target.value)}
                  />
                  <OVan
                    ten={chon === 'dong_y' ? 'Ý kiến thêm' : 'Nội dung cần điều chỉnh hoặc lý do'}
                    required={chon !== 'dong_y'}
                    maxLength={2000}
                    value={yKien}
                    onChange={(e) => setYKien(e.target.value)}
                  />
                </Form>
              </The>
            ) : (
              <p role="status" className="bao tot">
                {b.kh_luc
                  ? `Đã ghi nhận phản hồi lúc ${thoiDiem(b.kh_luc)}: ${nhan('TT_BG', b.trang_thai)}.`
                  : `Báo giá đang ở trạng thái ${nhan('TT_BG', b.trang_thai)}, không nhận phản hồi.`}
              </p>
            )}
          </>
        )}
      </Tai>
    </main>
  );
}
