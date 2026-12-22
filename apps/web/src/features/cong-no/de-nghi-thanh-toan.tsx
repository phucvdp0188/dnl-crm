'use client';

/** Đề nghị thanh toán kèm mã QR VietQR cho các khoản còn nợ của một khách (`CN_XEM`, chỉ đọc). */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Form, LoiHop, O } from '../../components/ui';
import { api, API_URL, lay, phien, type LoiApi } from '../../lib/api';
import { phanTichTien, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { docPdf, moPdf } from '../../lib/tai-tep';
import { NoiDungMau } from './chung';
import { tongConLai } from './quy-tac';

export function FormDeNghiTT({
  khachId,
  dong,
}: {
  khachId: string;
  dong: Pick<S['Receivable'], 'id' | 'code' | 'ky' | 'ma_dv' | 'con_lai'>[];
}) {
  const [chon, setChon] = useState(() => new Set(dong.map((d) => d.id)));
  const [soTien, setSoTien] = useState('');
  const [noiDung, setNoiDung] = useState('');
  const [loiPdf, setLoiPdf] = useState<Error | null>(null);
  const tien_ = phanTichTien(soTien);
  const than = (): S['PaymentRequestInput'] => ({
    khach_hang_id: khachId,
    cong_no_ids: [...chon],
    ...(!tien_.loi && tien_.gia_tri ? { so_tien: tien_.gia_tri } : {}),
    ...(noiDung.trim() ? { noi_dung: noiDung.trim() } : {}),
  });
  const m = useMutation<S['PaymentRequest'], LoiApi, void>({
    mutationFn: () => lay(api.POST('/v1/receivables:payment-request', { body: than() })),
  });
  const kq = m.data;
  const pdf = () => {
    setLoiPdf(null);
    const body = JSON.stringify(than());
    void moPdf(
      () =>
        docPdf(() =>
          phien.fetch(
            new Request(`${API_URL}/v1/receivables:payment-request-pdf`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body,
            }),
          ),
        ),
      'de-nghi-thanh-toan.pdf',
    ).catch((e: Error) => setLoiPdf(e));
  };
  return (
    <>
      <Form
        nut="Tạo mã QR"
        dangGui={m.isPending}
        voHieu={chon.size === 0 || chon.size > 100 || tien_.loi || tien_.gia_tri === 0}
        loi={m.error}
        onGui={() => m.mutate()}
      >
        <fieldset className="rong">
          <legend>Khoản đề nghị</legend>
          {dong.map((d) => (
            <label key={d.id} style={{ display: 'block' }}>
              <input
                type="checkbox"
                checked={chon.has(d.id)}
                onChange={() => {
                  m.reset();
                  setChon((x) => {
                    const y = new Set(x);
                    if (!y.delete(d.id)) y.add(d.id);
                    return y;
                  });
                }}
              />{' '}
              {d.code} · {d.ky} · {d.ma_dv ?? '—'} · {tien(d.con_lai)}
            </label>
          ))}
          <p className="mo">
            Đã chọn {tien(tongConLai(dong, chon))}
            {chon.size > 100 ? '; tối đa 100 khoản một lần.' : ''}
          </p>
        </fieldset>
        <O
          ten="Số tiền đề nghị (₫)"
          inputMode="numeric"
          value={soTien}
          goiY={
            tien_.loi ? 'Số tiền không hợp lệ.' : 'Trống là tổng còn lại của các khoản đã chọn.'
          }
          onChange={(e) => {
            setSoTien(e.target.value);
            m.reset();
          }}
        />
        <O
          ten="Nội dung chuyển khoản"
          maxLength={120}
          value={noiDung}
          goiY="Trống là MST (hoặc mã khách) kèm “TT cong no”."
          onChange={(e) => {
            setNoiDung(e.target.value);
            m.reset();
          }}
        />
      </Form>
      {kq ? (
        <section aria-label="Đề nghị thanh toán">
          {/* Ảnh SVG qua data URL: không chèn HTML của máy chủ vào trang; next/image không tối ưu được. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(kq.qr.svg)}`}
            alt="Mã QR chuyển khoản"
            width={220}
            height={220}
          />
          <p role="status">
            Số tiền <strong>{tien(kq.so_tien)}</strong> · Nội dung <strong>{kq.noi_dung}</strong>
          </p>
          <p>
            {kq.qr.ngan_hang.ten ?? kq.qr.ngan_hang.bin} · {kq.qr.so_tai_khoan} ·{' '}
            {kq.qr.chu_tai_khoan || '—'}
          </p>
          <NoiDungMau
            noiDung={`Kính gửi ${kq.khach_hang.ten ?? kq.khach_hang.code},
Đề nghị thanh toán ${tien(kq.so_tien)} phí dịch vụ còn lại.
Ngân hàng: ${kq.qr.ngan_hang.ten ?? kq.qr.ngan_hang.bin}
Số tài khoản: ${kq.qr.so_tai_khoan}${kq.qr.chu_tai_khoan ? `\nChủ tài khoản: ${kq.qr.chu_tai_khoan}` : ''}
Nội dung chuyển khoản: ${kq.noi_dung}`}
          />
          <div className="nhom-nut">
            <button type="button" onClick={pdf}>
              Xem PDF đề nghị
            </button>
          </div>
          <LoiHop loi={loiPdf} />
        </section>
      ) : null}
    </>
  );
}
