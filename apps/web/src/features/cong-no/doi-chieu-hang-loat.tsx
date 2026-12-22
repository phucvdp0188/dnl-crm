'use client';

/**
 * Lập biên bản đối chiếu Nháp cho nhiều khách (`/v1/reconciliations:bulk`, `CN_LAP`, ≤ 200). Không gửi gì.
 */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Bang, Form, LoiHop, Nhan, O } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { layHetTrang } from '../../lib/xuat';
import { khachConNo } from './quy-tac';

const TOI_DA = 200;
const TRANG_THAI = {
  da_tao: { nhan: 'Đã lập', mau: 'tot' },
  bo_qua: { nhan: 'Bỏ qua', mau: 'canh' },
  loi: { nhan: 'Lỗi', mau: 'xau' },
} as const;
const LY_DO: Record<string, string> = {
  khong_con_no: 'Không còn nợ',
  khong_tim_thay: 'Không tìm thấy khách',
};

export function FormDoiChieuHangLoat({ xong }: { xong: () => void }) {
  const no = useQuery({
    queryKey: ['receivables', 'khach-con-no'],
    queryFn: () =>
      layHetTrang((cursor) =>
        lay(
          api.GET('/v1/receivables', {
            params: { query: { con_no: 'true', limit: 200, cursor } },
          }),
        ),
      ),
  });
  const [tim, setTim] = useState('');
  const [chon, setChon] = useState<Set<string>>(new Set());
  const [den, setDen] = useState('');
  const m = useGhi((body: S['ReconciliationBulkInput'], khoa) =>
    lay(
      api.POST('/v1/reconciliations:bulk', {
        params: { header: { 'Idempotency-Key': khoa } },
        body,
      }),
    ),
  );
  const khach = khachConNo(no.data ?? []);
  const t = tim.trim().toLowerCase();
  const hien = t ? khach.filter((k) => k.ten.toLowerCase().includes(t)) : khach;
  const tenKhach = new Map(khach.map((k) => [k.id, k.ten]));

  if (m.data) {
    return (
      <div>
        <p role="status">
          Đã lập <strong>{m.data.tong.da_tao}</strong> biên bản nháp, bỏ qua {m.data.tong.bo_qua},
          lỗi {m.data.tong.loi}. Chưa gửi cho khách: mở từng biên bản để gửi.
        </p>
        <Bang
          moTa="Kết quả đối chiếu hàng loạt"
          rows={m.data.ket_qua.map((k) => ({ ...k, id: k.khach_hang_id }))}
          cot={[
            { ten: 'Khách', o: (k) => tenKhach.get(k.khach_hang_id) ?? '—' },
            {
              ten: 'Kết quả',
              o: (k) => (
                <>
                  <Nhan mau={TRANG_THAI[k.trang_thai].mau}>{TRANG_THAI[k.trang_thai].nhan}</Nhan>
                  {k.ly_do ? ` ${LY_DO[k.ly_do] ?? k.ly_do}` : ''}
                </>
              ),
            },
            {
              ten: 'Biên bản',
              o: (k) =>
                k.doi_chieu_id ? (
                  <Link href={`/reconciliations/${k.doi_chieu_id}`}>{k.code}</Link>
                ) : (
                  '—'
                ),
            },
            { ten: 'Số dư cuối kỳ', so: true, o: (k) => tien(k.cuoi_ky) },
          ]}
        />
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={xong}>
            Xong
          </button>
        </div>
      </div>
    );
  }
  return (
    <Form
      nut={`Lập ${chon.size} biên bản nháp`}
      dangGui={m.isPending}
      voHieu={chon.size === 0 || chon.size > TOI_DA}
      loi={m.error}
      onGui={() =>
        m.mutate({ khach_hang_ids: [...chon], chi_con_no: true, ...(den ? { den } : {}) })
      }
    >
      <O
        ten="Đến ngày"
        type="date"
        value={den}
        goiY="Trống là hôm nay."
        onChange={(e) => setDen(e.target.value)}
      />
      <O ten="Tìm trong danh sách" value={tim} onChange={(e) => setTim(e.target.value)} />
      <fieldset className="rong">
        <legend>Khách còn nợ</legend>
        <LoiHop loi={no.error} />
        {no.isPending ? <p role="status">Đang tải…</p> : null}
        {no.data && !khach.length ? <p className="mo">Không có khách nào còn nợ.</p> : null}
        {khach.length ? (
          <div className="nhom-nut">
            <button
              type="button"
              onClick={() => setChon(new Set(hien.slice(0, TOI_DA).map((k) => k.id)))}
            >
              Chọn tất cả
            </button>
            <button type="button" onClick={() => setChon(new Set())}>
              Bỏ chọn
            </button>
          </div>
        ) : null}
        <div style={{ maxHeight: '40vh', overflow: 'auto' }}>
          {hien.map((k) => (
            <label key={k.id} style={{ display: 'block' }}>
              <input
                type="checkbox"
                checked={chon.has(k.id)}
                onChange={() =>
                  setChon((x) => {
                    const y = new Set(x);
                    if (!y.delete(k.id)) y.add(k.id);
                    return y;
                  })
                }
              />{' '}
              {k.ten} · {tien(k.con_lai)}
            </label>
          ))}
        </div>
        <p className="mo">Tối đa {TOI_DA} khách một lần.</p>
      </fieldset>
    </Form>
  );
}
