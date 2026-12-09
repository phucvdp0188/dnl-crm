'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, Form, LoiHop, Nhan, O } from '../../components/ui';
import { api, lay, type LoiApi } from '../../lib/api';
import { homNay, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KY_THANG, kyHopLe, LY_DO_BO_QUA, thangTruoc, tomTatTinhLai } from './quy-tac';

/**
 * Lập phí tháng: xem trước (không ghi, không cần Idempotency-Key) rồi mới lập thật.
 * Không chọn khách = mọi khách trong phạm vi của người dùng.
 */
export function FormLapPhi({ xong, khachId }: { xong: () => void; khachId?: string }) {
  const [ky, setKy] = useState(() => thangTruoc(homNay()));
  const kyDung = KY_THANG.test(ky);
  const xem = useMutation<S['ReceivableGenerateResult'], LoiApi, void>({
    mutationFn: () =>
      lay(
        api.POST('/v1/receivables:generate', {
          body: { ky, khach_hang_id: khachId, xem_truoc: true },
        }),
      ),
  });
  const lap = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/receivables:generate', {
          params: { header: { 'Idempotency-Key': khoa } },
          body: { ky, khach_hang_id: khachId, xem_truoc: false },
        }),
      ),
    undefined,
  );
  const kq = lap.data ?? xem.data;
  return (
    <>
      <Form
        nut="Xem trước"
        dangGui={xem.isPending}
        voHieu={!kyDung}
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
              disabled={lap.isPending || xem.data.so_dong === 0}
              onClick={() => lap.mutate()}
            >
              {lap.isPending ? 'Đang lập…' : `Lập thật ${xem.data.so_dong} dòng`}
            </button>
          ) : null
        }
      >
        <O
          ten="Tháng lập phí"
          type="month"
          required
          value={ky}
          onChange={(e) => {
            setKy(e.target.value);
            xem.reset();
            lap.reset();
          }}
          goiY="Dịch vụ thu theo quý hoặc năm lập kỳ tương ứng khi tới kỳ."
        />
      </Form>
      <LoiHop loi={lap.error} />
      {kq ? (
        <section aria-label="Kết quả lập phí">
          <p role="status">
            {kq.xem_truoc ? 'Xem trước: ' : 'Đã lập: '}
            <strong>{kq.so_dong}</strong> dòng, tổng <strong>{tien(kq.tong_tien)}</strong>
            {kq.xem_truoc ? <Nhan> chưa ghi gì</Nhan> : null}
          </p>
          <Bang
            moTa="Các dòng sẽ lập"
            rows={kq.dong.map((d, i) => ({ ...d, id: d.id ?? `${d.kh_dich_vu_id}-${i}` }))}
            rong="Không có dòng nào cần lập."
            cot={[
              { ten: 'Khách', o: (d) => d.ten_khach_hang ?? d.ma_khach_hang ?? '—' },
              { ten: 'Dịch vụ', o: (d) => d.ma_dv },
              { ten: 'Kỳ', o: (d) => d.ky },
              { ten: 'Số HĐ', so: true, o: (d) => d.so_luong_hd ?? '—' },
              { ten: 'Tổng tiền', so: true, o: (d) => tien(d.tong_tien) },
              {
                ten: 'Trạng thái',
                o: (d) => (d.trang_thai === 'cho_so_lieu' ? 'Chờ số liệu' : 'Chưa thu'),
              },
            ]}
          />
          {kq.bo_qua.length ? (
            <>
              <h3>Bỏ qua ({kq.bo_qua.length})</h3>
              <Bang
                moTa="Dịch vụ không lập"
                rows={kq.bo_qua.map((b, i) => ({ ...b, id: `${b.kh_dich_vu_id}-${i}` }))}
                cot={[
                  { ten: 'Dịch vụ', o: (b) => b.ma_dv },
                  { ten: 'Lý do', o: (b) => LY_DO_BO_QUA[b.ly_do] ?? b.ly_do },
                ]}
              />
            </>
          ) : null}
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

/**
 * Tính lại một khách, một kỳ: xem trước cũ/mới rồi áp dụng.
 * (Sửa bậc thang không tự tính lại công nợ đã lập: dùng chức năng này.)
 */
export function FormTinhLai({
  khachId,
  kyBanDau,
  xong,
}: {
  khachId: string;
  kyBanDau?: string;
  xong: () => void;
}) {
  const [ky, setKy] = useState(kyBanDau ?? thangTruoc(homNay()));
  const xem = useMutation<S['RecalculateResult'], LoiApi, void>({
    mutationFn: () =>
      lay(
        api.POST('/v1/receivables:recalculate', {
          body: { khach_hang_id: khachId, ky, xem_truoc: true },
        }),
      ),
  });
  const ap = useGhi((_: void, khoa) =>
    lay(
      api.POST('/v1/receivables:recalculate', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: { khach_hang_id: khachId, ky, xem_truoc: false },
      }),
    ),
  );
  const kq = ap.data ?? xem.data;
  const tt = tomTatTinhLai(kq);
  return (
    <>
      <Form
        nut="Xem trước"
        dangGui={xem.isPending}
        voHieu={!kyHopLe(ky)}
        loi={xem.error ?? ap.error}
        onGui={() => {
          ap.reset();
          xem.mutate();
        }}
        phu={
          xem.data && !ap.data ? (
            <button
              type="button"
              className="chinh"
              disabled={ap.isPending || xem.data.so_dong_doi === 0}
              onClick={() => ap.mutate()}
            >
              {ap.isPending ? 'Đang áp dụng…' : 'Áp dụng'}
            </button>
          ) : null
        }
      >
        <O
          ten="Kỳ tính lại"
          required
          value={ky}
          goiY="Dạng YYYY-MM, YYYY-Qn hoặc YYYY."
          onChange={(e) => {
            setKy(e.target.value);
            xem.reset();
            ap.reset();
          }}
        />
      </Form>
      {kq && tt ? (
        <section aria-label="Kết quả tính lại">
          <p role="status">
            {ap.data ? 'Đã áp dụng: ' : 'Xem trước: '}
            <strong>{tt.so_dong_doi}</strong> dòng đổi, chênh lệch tổng tiền{' '}
            <strong>{tien(tt.chenh_tong_tien)}</strong>
          </p>
          <Bang
            moTa="So sánh cũ và mới"
            rows={kq.dong.map((d) => ({ ...d, id: d.id }))}
            rong="Không có dòng nào."
            cot={[
              { ten: 'Mã', o: (d) => d.code },
              { ten: 'Kỳ', o: (d) => d.ky },
              { ten: 'Dịch vụ', o: (d) => d.ma_dv ?? '—' },
              {
                ten: 'Số HĐ cũ → mới',
                o: (d) => `${d.cu.so_luong_hd ?? '—'} → ${d.moi.so_luong_hd ?? '—'}`,
              },
              { ten: 'Tổng cũ', so: true, o: (d) => tien(d.cu.tong_tien) },
              { ten: 'Tổng mới', so: true, o: (d) => tien(d.moi.tong_tien) },
              { ten: 'Còn lại mới', so: true, o: (d) => tien(d.moi.con_lai) },
              { ten: 'Đổi', o: (d) => (d.thay_doi ? <Nhan mau="canh">Có</Nhan> : 'Không') },
            ]}
          />
          {ap.data ? (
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
