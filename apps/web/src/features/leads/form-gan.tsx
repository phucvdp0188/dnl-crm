'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Form, OChon } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { hauQuaGan, kiemGan, thanhBodyGan } from './gan';

/** Chọn trong đơn, dự án của chính khách của cơ hội (cần DH_XEM, DA_XEM để thấy danh sách). */
export function FormGanCoHoi({ c, xong }: { c: S['Lead']; xong: () => void }) {
  const coQuyen = useQuyen();
  const [v, setV] = useState({ don: '', duAn: '' });
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const khach = c.khach_hang_id ?? undefined;
  const don = useQuery({
    queryKey: ['orders', 'cho-gan', khach],
    queryFn: () =>
      lay(api.GET('/v1/orders', { params: { query: { khach_hang_id: khach, limit: 100 } } })),
    enabled: !!khach && coQuyen('DH_XEM'),
  });
  const duAn = useQuery({
    queryKey: ['projects', 'cho-gan', khach],
    queryFn: () =>
      lay(api.GET('/v1/projects', { params: { query: { khach_hang_id: khach, limit: 100 } } })),
    enabled: !!khach && coQuyen('DA_XEM'),
  });
  const m = useGhi(
    (body: S['LeadLink'], khoa) =>
      lay(
        api.POST('/v1/leads/{id}:link', {
          params: { path: { id: c.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Gắn vào cơ hội"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error ?? don.error ?? duAn.error}
      onGui={() => {
        const l = kiemGan(v);
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate(thanhBodyGan(v));
      }}
    >
      <p className="rong bao loi" role="note">
        {hauQuaGan(c.giai_doan)}
      </p>
      {khach ? null : (
        <p className="rong mo">Cơ hội chưa có khách: tạo hồ sơ khách trước khi gắn đơn, dự án.</p>
      )}
      {coQuyen('DH_XEM') ? (
        <OChon
          ten="Đơn hàng"
          trong="— Không gắn —"
          luaChon={(don.data?.rows ?? []).map((d) => ({
            ma: d.id,
            nhan: `${d.code}${d.ten_khach_hang ? ` · ${d.ten_khach_hang}` : ''}`,
          }))}
          value={v.don}
          onChange={(e) => setV((x) => ({ ...x, don: e.target.value }))}
        />
      ) : null}
      {coQuyen('DA_XEM') ? (
        <OChon
          ten="Dự án"
          trong="— Không gắn —"
          luaChon={(duAn.data?.rows ?? []).map((d) => ({
            ma: d.id,
            nhan: `${d.code}${d.ten_da ? ` · ${d.ten_da}` : ''}`,
          }))}
          value={v.duAn}
          onChange={(e) => setV((x) => ({ ...x, duAn: e.target.value }))}
        />
      ) : null}
    </Form>
  );
}
