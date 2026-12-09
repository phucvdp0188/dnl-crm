'use client';

import { useState } from 'react';
import { Form, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { hoacNull, homNay, luaChon, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { tienThu, tongConLai } from './quy-tac';

/**
 * Thu nhanh: nhiều dòng công nợ của MỘT khách, một phiếu thu.
 * Số tiền trống = thu hết phần còn lại của các dòng đã chọn.
 */
export function FormThu({
  khachId,
  dong,
  xong,
}: {
  khachId: string;
  dong: Pick<S['Receivable'], 'id' | 'code' | 'ky' | 'ma_dv' | 'con_lai'>[];
  xong: () => void;
}) {
  const [chon, setChon] = useState(() => new Set(dong.map((d) => d.id)));
  const [v, setV] = useState({
    so_tien: '',
    ngay: homNay(),
    hinh_thuc: 'chuyen_khoan',
    ghi_chu: '',
    link_chung_tu: '',
  });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['ReceivablePaymentCreate'], khoa) =>
      lay(
        api.POST('/v1/receivable-payments', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  const tong = tongConLai(dong, chon);
  const so = tienThu(v.so_tien);
  return (
    <Form
      nut="Ghi phiếu thu"
      dangGui={m.isPending}
      voHieu={chon.size === 0 || so === null}
      loi={m.error}
      onGui={() => {
        if (so === null || chon.size === 0) return;
        m.mutate({
          khach_hang_id: khachId,
          cong_no_ids: [...chon],
          ...(so === undefined ? {} : { so_tien: so }),
          ngay: v.ngay,
          hinh_thuc: v.hinh_thuc as S['ReceivablePaymentCreate']['hinh_thuc'],
          ghi_chu: hoacNull(v.ghi_chu),
          link_chung_tu: hoacNull(v.link_chung_tu),
        });
      }}
    >
      <fieldset className="rong">
        <legend>Dòng công nợ cần thu</legend>
        {dong.map((d) => (
          <label key={d.id} style={{ display: 'block' }}>
            <input
              type="checkbox"
              checked={chon.has(d.id)}
              onChange={(e) =>
                setChon((c) => {
                  const n = new Set(c);
                  if (e.target.checked) n.add(d.id);
                  else n.delete(d.id);
                  return n;
                })
              }
            />{' '}
            {d.code} · {d.ma_dv ?? '—'} · kỳ {d.ky} · còn {tien(d.con_lai)}
          </label>
        ))}
      </fieldset>
      <O
        ten="Số tiền (₫)"
        inputMode="numeric"
        goiY={`Để trống để thu hết ${tien(tong)} của các dòng đã chọn.${so === null ? ' Số tiền không hợp lệ.' : ''}`}
        value={v.so_tien}
        onChange={dat('so_tien')}
      />
      <O ten="Ngày thu" type="date" required max={homNay()} value={v.ngay} onChange={dat('ngay')} />
      <OChon
        ten="Hình thức"
        luaChon={luaChon('HINH_THUC_TT')}
        value={v.hinh_thuc}
        onChange={dat('hinh_thuc')}
      />
      <O ten="Link chứng từ" type="url" value={v.link_chung_tu} onChange={dat('link_chung_tu')} />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}
