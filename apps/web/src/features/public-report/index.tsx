'use client';

/**
 * Trang công khai để khách đồng ý hoặc yêu cầu chỉnh sửa báo cáo (không đăng nhập). Link dùng một lần: gửi
 * xong API thu hồi, nên hiện kết quả từ phản hồi chứ không tải lại.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CacTruong, Form, LoiHop, O, OVan, Tai, The, Truong } from '../../components/ui';
import { api, lay, LoiApi } from '../../lib/api';
import { ngay } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

type QuyetDinh = S['PublicReportDecision']['quyet_dinh'];

export function BaoCaoCongKhai({ token }: { token: string }) {
  // Không tự tải lại: khách trả lời đúng bản đang nhìn thấy (gửi kèm `version`).
  const q = useQuery({
    queryKey: ['public-report', token],
    queryFn: () => lay(api.GET('/v1/public/reports/{token}', { params: { path: { token } } })),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [chon, setChon] = useState<QuyetDinh>('dong_y');
  const [ten, setTen] = useState('');
  const [yKien, setYKien] = useState('');
  const m = useMutation<S['PublicReport'], LoiApi, S['PublicReportDecision']>({
    mutationFn: (body) =>
      lay(api.POST('/v1/public/reports/{token}:decide', { params: { path: { token } }, body })),
    onError: async (e) => {
      // Phiếu vừa đổi hoặc link vừa bị thu hồi: lấy trạng thái mới nhất.
      if (e.status === 409 || e.status === 404 || e.status === 410) await q.refetch();
    },
  });
  const sua = chon === 'yeu_cau_sua';
  // Link hết hiệu lực giữa chừng: bỏ bản đã tải để khách không bấm tiếp.
  const hetLink = q.error instanceof LoiApi && [404, 410].includes(q.error.status);

  return (
    <main className="cong-khai">
      <Tai q={hetLink ? { ...q, data: undefined } : q}>
        {(b) => (
          <>
            <header>
              <p>
                <strong>{b.cong_ty}</strong>
              </p>
              <h1>Duyệt báo cáo {b.code}</h1>
            </header>
            <The ten="Thông tin báo cáo">
              <CacTruong anThieu>
                <Truong ten="Khách hàng">{b.ten_khach}</Truong>
                <Truong ten="Loại báo cáo">{b.loai_bc}</Truong>
                <Truong ten="Kỳ">{b.ky}</Truong>
                <Truong ten="Hạn nộp">{ngay(b.han_nop)}</Truong>
                <Truong ten="Số file hồ sơ">{b.so_file}</Truong>
                <Truong ten="Người phụ trách">{b.nguoi_phu_trach}</Truong>
              </CacTruong>
              <p>
                Trang này không mở file báo cáo. Quý khách xem file do người phụ trách gửi; chưa
                nhận được thì liên hệ người phụ trách trước khi trả lời.
              </p>
              <p className="mo">Link có hiệu lực đến {ngay(b.han_link)}.</p>
            </The>
            {m.data ? (
              <div role="status" className="bao tot">
                {m.variables?.quyet_dinh === 'dong_y'
                  ? 'Đã ghi nhận Quý khách đồng ý báo cáo. Xin cảm ơn.'
                  : 'Đã ghi nhận yêu cầu chỉnh sửa. Người phụ trách sẽ liên hệ Quý khách.'}
              </div>
            ) : b.cho_phep_quyet ? (
              <The ten="Trả lời của quý khách">
                <LoiHop loi={m.error} />
                <Form
                  nut="Gửi trả lời"
                  dangGui={m.isPending || q.isFetching}
                  voHieu={!ten.trim() || (sua && !yKien.trim())}
                  onGui={() =>
                    m.mutate({
                      version: b.version,
                      quyet_dinh: chon,
                      ten: ten.trim(),
                      ...(yKien.trim() ? { y_kien: yKien.trim() } : {}),
                    })
                  }
                >
                  <fieldset className="rong">
                    <legend>Quyết định</legend>
                    <label style={{ display: 'block' }}>
                      <input
                        type="radio"
                        name="quyet_dinh"
                        checked={!sua}
                        onChange={() => setChon('dong_y')}
                      />{' '}
                      Đồng ý
                    </label>
                    <label style={{ display: 'block' }}>
                      <input
                        type="radio"
                        name="quyet_dinh"
                        checked={sua}
                        onChange={() => setChon('yeu_cau_sua')}
                      />{' '}
                      Yêu cầu chỉnh sửa
                    </label>
                  </fieldset>
                  <O
                    ten="Họ tên người trả lời"
                    required
                    autoComplete="name"
                    maxLength={200}
                    value={ten}
                    onChange={(e) => setTen(e.target.value)}
                  />
                  <OVan
                    ten={sua ? 'Nội dung cần chỉnh sửa' : 'Ý kiến thêm'}
                    required={sua}
                    maxLength={4000}
                    value={yKien}
                    onChange={(e) => setYKien(e.target.value)}
                  />
                </Form>
              </The>
            ) : (
              <div role="status" className="bao tot">
                Báo cáo này hiện không chờ Quý khách trả lời.
              </div>
            )}
          </>
        )}
      </Tai>
    </main>
  );
}
