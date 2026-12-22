'use client';

/** Lập phí nhiều tháng (`/v1/receivables:generate-range`, tối đa 36): xem trước rồi lập thật. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, Form, LoiHop, Nhan, O } from '../../components/ui';
import { api, lay, type LoiApi } from '../../lib/api';
import { homNay, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KY_THANG, thangTruoc } from './quy-tac';

export function FormLapNhieuThang({ xong }: { xong: () => void }) {
  const [v, setV] = useState(() => ({
    tu: thangTruoc(homNay()),
    den: thangTruoc(homNay()),
    tinh_lai: false,
  }));
  const dung = KY_THANG.test(v.tu) && KY_THANG.test(v.den);
  const xem = useMutation<S['ReceivableGenerateRangeResult'], LoiApi, void>({
    mutationFn: () =>
      lay(api.POST('/v1/receivables:generate-range', { body: { ...v, xem_truoc: true } })),
  });
  const lap = useGhi((_: void, khoa) =>
    lay(
      api.POST('/v1/receivables:generate-range', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: { ...v, xem_truoc: false },
      }),
    ),
  );
  const doi = (moi: Partial<typeof v>) => {
    setV((x) => ({ ...x, ...moi }));
    xem.reset();
    lap.reset();
  };
  const kq = lap.data ?? xem.data;
  return (
    <>
      <Form
        nut="Xem trước"
        dangGui={xem.isPending}
        voHieu={!dung}
        loi={xem.error}
        onGui={() => {
          lap.reset();
          xem.mutate();
        }}
        phu={
          xem.data && !lap.data ? (
            <button
              type="button"
              className="chinh"
              disabled={
                lap.isPending || (xem.data.so_dong === 0 && xem.data.tinh_lai.so_dong_doi === 0)
              }
              onClick={() => lap.mutate()}
            >
              {lap.isPending ? 'Đang lập…' : `Lập thật ${xem.data.so_dong} dòng`}
            </button>
          ) : null
        }
      >
        <O
          ten="Từ tháng lập phí"
          type="month"
          required
          value={v.tu}
          onChange={(e) => doi({ tu: e.target.value })}
        />
        <O
          ten="Đến tháng lập phí"
          type="month"
          required
          value={v.den}
          goiY="Không quá tháng hiện tại, tối đa 36 tháng."
          onChange={(e) => doi({ den: e.target.value })}
        />
        <label className="rong">
          <input
            type="checkbox"
            checked={v.tinh_lai}
            onChange={(e) => doi({ tinh_lai: e.target.checked })}
          />{' '}
          Tính lại cả dòng phí chưa thu đủ của các tháng này
        </label>
      </Form>
      <LoiHop loi={lap.error} />
      {kq ? (
        <section aria-label="Kết quả lập nhiều tháng">
          <p role="status">
            {kq.xem_truoc ? 'Xem trước: ' : 'Đã lập: '}
            <strong>{kq.so_dong}</strong> dòng, tổng <strong>{tien(kq.tong_tien)}</strong>
            {kq.tinh_lai.so_dong_doi ? `, tính lại ${kq.tinh_lai.so_dong_doi} dòng` : ''}
            {kq.xem_truoc ? <Nhan> chưa ghi gì</Nhan> : null}
          </p>
          <Bang
            moTa="Số dòng theo tháng"
            rows={kq.thang.map((t) => ({ ...t, id: t.ky }))}
            cot={[
              { ten: 'Tháng', o: (t) => t.ky },
              { ten: 'Số dòng', so: true, o: (t) => t.so_dong },
              { ten: 'Tổng tiền', so: true, o: (t) => tien(t.tong_tien) },
            ]}
          />
          {lap.data ? (
            <div className="nhom-nut">
              <button type="button" className="chinh" onClick={xong}>
                Xong
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
